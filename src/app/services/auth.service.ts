import type { PreferenciasDaConta } from '@core/services/preferencias-da-conta.service';
import { apagarRascunhos } from '@core/services/rascunho-criacao';
import { DestroyRef, Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { catchError, tap } from 'rxjs/operators';
import { environment } from '@env/environment';
import { esquecerUltimaTela } from '@core/services/ultima-tela';
import { CONTA_TROCADA, RecargaDeConta } from '@core/services/dono-da-aba';

export interface JogoMembro {
  jogoId: number;
  jogoNome: string;
  roles: string[];
  statusParticipacao: string;
}

/** Mesmo formato do UsuarioResponse do back (GET /usuarios/me). */
export interface UserInfo {
  id?: number;
  nome: string;
  email: string;
  imagemUrl?: string | null;
  role?: 'MESTRE' | 'JOGADOR';
  tipoUsuario?: 'USUARIO' | 'ADMIN' | null;
  status?: 'ATIVO' | 'BANIDO' | 'PENDENTE';
  jogos?: JogoMembro[];
  /** Ausente: servidor antigo. Nulo: nunca escolheu. Só o GET /usuarios/me traz. */
  preferencias?: PreferenciasDaConta | null;
}

/** Tela a retomar depois do login e o id de quem estava nela, quando se sabe. */
interface DestinoGuardado {
  destino: string;
  usuario?: number;
}

const CHAVE_DESTINO = 'REDIRECT_URL';
/** De quem são as regras e a fila guardadas no aparelho. */
const CHAVE_DONO = 'usuarioId';
/** A conta pendente vem sem id: este valor não é de ninguém e só avisa as outras abas. */
const DONO_NENHUM = '0';

function chavesDoAparelho(): string[] {
  try {
    return Object.keys(localStorage).filter((c) => ['regras:', 'sessao:', 'ficha-completa:'].some((p) => c.startsWith(p)));
  } catch {
    return [];
  }
}

/** O que é só desta aba: jogo, papel, modo administrador e a volta das configurações. */
function apagarDaAba(): void {
  ['currentGameId', 'papelPreferido', 'modoAdmin'].forEach((c) => sessionStorage.removeItem(c));
  esquecerUltimaTela();
}

/** Regras guardadas, fichas anotadas e o jogo escolhido. A fila de cada conta fica: a chave dela leva o id. */
function apagarDoAparelho(): void {
  try {
    chavesDoAparelho().filter((c) => !c.startsWith('sessao:')).forEach((c) => localStorage.removeItem(c));
    localStorage.removeItem('currentGameId');
    apagarDaAba();
  } catch {
    // bloqueado
  }
}

/**
 * Antes de qualquer leitura: o que é de outra pessoa não aparece para quem entrou.
 * A aba guarda o próprio dono: outra aba pode já ter gravado a conta nova no aparelho.
 * Devolve `true` quando esta aba era de outra conta.
 */
function conferirDono(id: number): boolean {
  let trocou = false;
  try {
    const daAba = sessionStorage.getItem(CHAVE_DONO);
    trocou = daAba !== null && daAba !== String(id);
    if (trocou) apagarDaAba();
    sessionStorage.setItem(CHAVE_DONO, String(id));
    const dono = localStorage.getItem(CHAVE_DONO);
    if (dono !== null && dono !== String(id)) apagarDoAparelho();
    localStorage.setItem(CHAVE_DONO, String(id));
  } catch {
    // bloqueado
  }
  return trocou;
}

/** 403 que o servidor dá a tudo enquanto o administrador não libera a conta. */
export function ehContaPendente(erro: unknown): boolean {
  return erro instanceof HttpErrorResponse && erro.status === 403
    && erro.error?.codigo === 'CONTA_PENDENTE';
}

/** 401 que o servidor dá, uma vez, a quem o administrador bloqueou com a sessão aberta. */
export function ehContaBanida(erro: unknown): boolean {
  return erro instanceof HttpErrorResponse && erro.status === 401
    && erro.error?.codigo === 'CONTA_BANIDA';
}

/** A fila da aba Sessão (`sessao:<usuario>:...`) de quem saiu ou foi bloqueado não é reenviada. */
function apagarFilaDe(usuarioId: number | string | undefined | null): void {
  try {
    const dono = usuarioId ?? localStorage.getItem(CHAVE_DONO);
    if (dono === null) return;
    const chaves = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!);
    chaves.filter((c) => c.startsWith(`sessao:${dono}:`)).forEach((c) => localStorage.removeItem(c));
  } catch {
    // bloqueado
  }
}

function lerDestino(): DestinoGuardado | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE_DESTINO) ?? 'null');
  } catch {
    return null;
  }
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = environment.apiUrl;
  private backendUrl = environment.backendUrl; // ✅ URL absoluta para OAuth2

  // ✅ SEGURO - Usar Signals ao invés de BehaviorSubject
  private currentUserSignal = signal<UserInfo | null>(null);
  public currentUser = this.currentUserSignal.asReadonly();

  // Computed signals para roles
  public isAuthenticated = computed(() => this.currentUser() !== null);

  // isMestre: ADMIN sempre tem acesso de Mestre; ou role === 'MESTRE' explícita
  public isMestre = computed(() =>
    this.currentUser()?.tipoUsuario === 'ADMIN'
    || this.currentUser()?.role === 'MESTRE'
  );

  // isJogador: role JOGADOR sem ser ADMIN
  public isJogador = computed(() =>
    this.currentUser()?.role === 'JOGADOR'
    && this.currentUser()?.tipoUsuario !== 'ADMIN'
  );

  private _saiu = signal(false);
  /** A pessoa saiu de propósito. Sessão expirada não conta: ela volta para o mesmo jogo. */
  public saiu = this._saiu.asReadonly();

  private http = inject(HttpClient);
  private readonly contaTrocada = inject(CONTA_TROCADA);
  private readonly recarga = inject(RecargaDeConta);
  /** Conta que esta página já carregou, só na memória; sessão expirada não a esquece. */
  private contaDaPagina?: { id?: number; email: string };

  constructor() {
    // Outra aba entrou: relê na hora, para não seguir mostrando a tela de quem não está mais
    const outraAba = (e: StorageEvent) => {
      if (e.key !== CHAVE_DONO || !e.newValue || this.contaDaPagina === undefined
        || e.newValue === String(this.contaDaPagina.id)) return;
      // Outro id já diz tudo, mesmo sem rede
      if (e.newValue !== DONO_NENHUM && this.contaDaPagina.id !== undefined) this.recarga.recarregar();
      else this.getUserInfo().subscribe({ error: () => {} });
    };
    window.addEventListener('storage', outraAba);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', outraAba));
  }

  setCurrentUser(user: UserInfo | null) {
    if (user?.id !== undefined && conferirDono(user.id)) this.contaTrocada.update((n) => n + 1);
    if (user) {
      const antes = this.contaDaPagina;
      // Conta pendente vem sem id: aí quem diz se é outra pessoa é o e-mail
      const outra = antes !== undefined && (antes.id !== undefined && user.id !== undefined
        ? antes.id !== user.id
        : antes.email !== user.email);
      // A memória ainda é da conta anterior: só recomeçando nada dela sobra
      if (outra) this.recarga.recarregar();
      this.contaDaPagina = { id: user.id ?? (outra ? undefined : antes?.id), email: user.email };
    }
    this.currentUserSignal.set(user);
    if (user) this._saiu.set(false);
    if (user) this._bloqueada.set(false);
    // ✅ NÃO salvar em localStorage - estado vem do backend via session cookie
  }

  getCurrentUser(): UserInfo | null {
    return this.currentUser();
  }

  getUserInfo(): Observable<UserInfo> {
    return this.http.get<UserInfo>(`${this.apiUrl}/usuarios/me`, {
      withCredentials: true,
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true)
    }).pipe(
      tap(user => {
        this.avisarContaPendente(user);
        this.setCurrentUser(user);
      })
    );
  }

  /** Só no que vem do servidor: `marcarPendente` é a própria pessoa, que volta sem recarregar. */
  private avisarContaPendente(user: UserInfo): void {
    if (user.id !== undefined || user.status !== 'PENDENTE' || this.contaDaPagina?.email === user.email) return;
    try {
      localStorage.setItem(CHAVE_DONO, DONO_NENHUM);
    } catch {
      // bloqueado
    }
  }

  login() {
    // Guarda a tela atual para voltar a ela depois do login, sem apagar o destino
    // que o authGuard já salvou nem gravar a própria tela de login.
    const { pathname, search } = window.location;
    if (pathname !== '/login' && !lerDestino()) {
      this.guardarDestino(pathname + search);
    }

    // ✅ FIX: Usar URL absoluta do backend para OAuth2
    // Navegador acessa diretamente localhost:8080, não passa pelo proxy Docker
    // Isso garante que o Host header seja "localhost:8080" e não "backend:8080"
    window.location.href = `${this.backendUrl}/oauth2/authorization/google`;
  }

  /**
   * Tela guardada antes do login. `null` quando não há, quando não é um caminho deste app
   * ou quando só levaria à própria entrada.
   */
  destinoGuardado(): string | null {
    const destino = lerDestino()?.destino;
    if (!destino || !/^\/[^/\\]/.test(destino)) return null;
    return /^\/(login|dashboard|oauth2|aguardando)(?![\w-])/.test(destino) ? null : destino;
  }

  /** O destino guardado, uma vez só, e nunca o de outra pessoa que usou a mesma aba. */
  consumirDestino(quemEntrou: number | undefined): string | null {
    const destino = this.destinoGuardado();
    const dono = lerDestino()?.usuario;
    sessionStorage.removeItem(CHAVE_DESTINO);
    return dono === undefined || dono === quemEntrou ? destino : null;
  }

  private guardarDestino(destino: string) {
    // Um segundo 401 chega já sem usuário: o dono continua sendo o de antes
    const usuario = this.currentUser()?.id ?? lerDestino()?.usuario;
    sessionStorage.setItem(CHAVE_DESTINO, JSON.stringify({ destino, usuario } satisfies DestinoGuardado));
  }

  /** Sessão perdida: guarda para onde voltar depois do login. Quem chama leva ao /login. */
  expirarSessao(destino: string) {
    this.guardarParaDepois(destino);
    this.setCurrentUser(null);
  }

  private _bloqueada = signal(false);
  /** O administrador bloqueou a conta com a pessoa usando. */
  readonly bloqueada = this._bloqueada.asReadonly();

  /** Encerra a sessão local e joga fora o que estava por enviar. Quem chama leva ao /login. */
  bloquear() {
    apagarFilaDe(this.currentUser()?.id);
    sessionStorage.removeItem(CHAVE_DESTINO);
    this.setCurrentUser(null);
    this._bloqueada.set(true);
  }

  /** Guarda a tela pedida para retomar quando a pessoa puder abri-la. */
  guardarParaDepois(destino: string) {
    // Vindo da raiz não há tela a guardar: apagaria a que já estava esperando
    if (destino && !/^\/(login|dashboard|aguardando)?$/.test(destino.split(/[?#]/)[0])) {
      this.guardarDestino(destino);
    }
  }

  /**
   * A conta não está liberada. Sem o `id`, nada que seja da pessoa sai daqui: a fila da
   * Sessão fica guardada no aparelho até ela voltar.
   */
  marcarPendente(destino: string) {
    this.guardarParaDepois(destino);
    const usuario = this.currentUser();
    if (usuario) {
      this.setCurrentUser({ nome: usuario.nome, email: usuario.email, status: 'PENDENTE' });
    }
  }

  /** Mudanças da Sessão que o servidor ainda não recebeu. */
  mudancasPorEnviar(): number {
    const meu = `sessao:${this.currentUser()?.id ?? 0}:`;
    return chavesDoAparelho().filter((c) => c.startsWith(meu) && c.includes(':acao:')).length;
  }

  /** `apagar: false` para a saída automática: é a mesma pessoa voltando. */
  logout({ apagar = true } = {}): Observable<any> {
    const url = `${this.apiUrl}/auth/logout`;

    return this.http.post(url, {}, { withCredentials: true }).pipe(
      // 401: a sessão já tinha acabado, e a pessoa quer sair do mesmo jeito.
      catchError((erro: HttpErrorResponse) => erro.status === 401 ? of(null) : throwError(() => erro)),
      tap(() => {
        sessionStorage.removeItem(CHAVE_DESTINO);
        apagarRascunhos();
        // Sair apaga a fila de quem saiu, e só a dela
        if (apagar) {
          apagarFilaDe(this.currentUser()?.id);
          apagarDoAparelho();
        }
        this.setCurrentUser(null);
        this._saiu.set(true);
      })
    );
  }
}
