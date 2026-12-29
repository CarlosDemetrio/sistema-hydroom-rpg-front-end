// Aparência na conta: o mesmo tema, claro ou escuro e cor dos dados em qualquer aparelho.
import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, signal, untracked } from '@angular/core';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';
import { AuthService, UserInfo } from '@services/auth.service';
import { aparenciaGuardada, Aparencia, ThemeService } from '@services/theme.service';
import { AparenciaDoDado, deDado } from '@shared/components/dado/aparencia-do-dado';
import { temaPorId, TemaId } from '../../theme/temas';

export interface PreferenciasDaConta {
  tema?: string | null;
  aparencia?: Aparencia | null;
  dado?: { modelo: string; corDado: string; corNumero: string } | null;
}
export type CampoDaConta = keyof PreferenciasDaConta;

const CAMPOS: CampoDaConta[] = ['tema', 'aparencia', 'dado'];
const APARENCIAS: unknown[] = ['claro', 'escuro', 'aparelho'];
const ESPERA_MS = 500;
/** De quem são o tema e o claro/escuro guardados no aparelho (os dados já levam o id na chave) */
const DONO_DO_TEMA = 'app-tema-dono';

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function lerJson(chave: string): unknown {
  try {
    return JSON.parse(ler(chave) ?? 'null');
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // bloqueado: vale até sair da página
  }
}

/** O valor como estas telas o entendem; null para o que não conhecem */
function conhecido(campo: CampoDaConta, valor: unknown): PreferenciasDaConta[CampoDaConta] | null {
  if (campo === 'tema') return typeof valor === 'string' && temaPorId(valor).id === valor ? valor : null;
  if (campo === 'aparencia') return APARENCIAS.includes(valor) ? (valor as Aparencia) : null;
  return deDado(valor);
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

@Injectable({ providedIn: 'root' })
export class PreferenciasDaContaService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly tema = inject(ThemeService);
  private readonly dado = inject(AparenciaDoDado);

  /** O que a conta tem e este aparelho ainda não aplicou: é o que a tela oferece */
  private readonly _diferencas = signal<PreferenciasDaConta>({});
  readonly diferencas = this._diferencas.asReadonly();

  /** A conta já recebida nesta página; `guarda` é falso no servidor antigo */
  private conta?: { id: number; guarda: boolean };
  private espera?: ReturnType<typeof setTimeout>;

  constructor() {
    this.tema.escolhida.subscribe((escolha) => this.aoEscolher(escolha));
    this.dado.escolhida.subscribe((escolha) => this.aoEscolher(escolha));
    effect(() => {
      const usuario = this.auth.currentUser();
      untracked(() => this.receber(usuario));
    });
  }

  usarDaConta(campos: CampoDaConta[]): void {
    const conta = this.conta;
    if (!conta) return;
    const diferencas = this._diferencas();
    for (const campo of campos) {
      if (diferencas[campo]) void this.aplicar(conta.id, campo, diferencas[campo]).then((ok) => ok && this.resolver([campo]));
    }
  }

  private receber(usuario: UserInfo | null): void {
    const id = usuario?.id;
    if (id === undefined || this.conta?.id === id) return;
    clearTimeout(this.espera);
    this._diferencas.set({});
    const daConta = usuario!.preferencias;
    this.conta = { id, guarda: daConta !== undefined };
    if (!this.conta.guarda) return;

    const dono = ler(DONO_DO_TEMA);
    const temaMeu = dono === null || dono === String(id);
    if (dono === null) gravar(DONO_DO_TEMA, String(id));

    const pendentes = this.pendentes(id);
    const ligadas = this.ligadas(id);
    for (const campo of CAMPOS) {
      if (pendentes[campo]) {
        // Não chegou ao servidor: vale mais que a da conta
        void this.aplicar(id, campo, pendentes[campo]);
        continue;
      }
      const meu = this.doAparelho(id, campo, temaMeu);
      const cru = daConta?.[campo];
      if (cru === null || cru === undefined) {
        if (meu) this.marcarPendente(id, { [campo]: meu });
        continue;
      }
      const valor = conhecido(campo, cru);
      if (!valor) continue;
      if (!meu || ligadas.includes(campo)) void this.aplicar(id, campo, valor);
      else if (igual(meu, valor)) this.ligar(id, campo);
      else this._diferencas.update((d) => ({ ...d, [campo]: valor }));
    }
    if (Object.keys(this.pendentes(id)).length) this.agendar();
  }

  private aoEscolher(escolha: PreferenciasDaConta): void {
    const usuario = this.auth.currentUser();
    this.receber(usuario);
    const conta = this.conta;
    if (!conta?.guarda || usuario?.id !== conta.id) return;
    if (escolha.tema || escolha.aparencia) gravar(DONO_DO_TEMA, String(conta.id));
    this.resolver(Object.keys(escolha) as CampoDaConta[]);
    this.marcarPendente(conta.id, escolha);
    this.agendar();
  }

  /** `false` quando o tema não baixou */
  private async aplicar(id: number, campo: CampoDaConta, valor: unknown): Promise<boolean> {
    if (campo === 'tema') {
      if (!(await this.tema.escolherTema(valor as TemaId, true))) return false;
    } else if (campo === 'aparencia') {
      this.tema.escolherAparencia(valor as Aparencia, true);
    } else {
      this.dado.escolher(deDado(valor)!, true);
    }
    this.ligar(id, campo);
    return true;
  }

  /** Só o que está gravado: o padrão sem chave não é escolha */
  private doAparelho(id: number, campo: CampoDaConta, temaMeu: boolean): unknown {
    if (campo === 'dado') return deDado(lerJson(`dados-aparencia:${id}`));
    if (!temaMeu) return null;
    if (campo === 'tema') return conhecido('tema', ler('app-tema'));
    return ler('app-theme') === null ? null : aparenciaGuardada();
  }

  private resolver(campos: CampoDaConta[]): void {
    this._diferencas.update((d) => {
      const resto = { ...d };
      for (const campo of campos) delete resto[campo];
      return resto;
    });
  }

  private ligadas(id: number): CampoDaConta[] {
    const guardado = lerJson(`preferencias-ligadas:${id}`);
    return Array.isArray(guardado) ? (guardado as CampoDaConta[]) : [];
  }

  private ligar(id: number, campo: CampoDaConta): void {
    const ligadas = this.ligadas(id);
    if (!ligadas.includes(campo)) gravar(`preferencias-ligadas:${id}`, JSON.stringify([...ligadas, campo]));
  }

  private pendentes(id: number): PreferenciasDaConta {
    const guardado = (lerJson(`preferencias-pendentes:${id}`) ?? {}) as Record<string, unknown>;
    return Object.fromEntries(CAMPOS.flatMap((campo) => {
      const valor = conhecido(campo, guardado[campo]);
      return valor ? [[campo, valor]] : [];
    }));
  }

  private guardarPendentes(id: number, pendentes: PreferenciasDaConta): void {
    gravar(`preferencias-pendentes:${id}`, Object.keys(pendentes).length ? JSON.stringify(pendentes) : null);
  }

  private marcarPendente(id: number, escolha: PreferenciasDaConta): void {
    this.guardarPendentes(id, { ...this.pendentes(id), ...escolha });
    for (const campo of Object.keys(escolha) as CampoDaConta[]) this.ligar(id, campo);
  }

  private agendar(): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.enviar(), ESPERA_MS);
  }

  private enviar(): void {
    const id = this.conta?.id;
    if (id === undefined || this.auth.currentUser()?.id !== id) return;
    const corpo = this.pendentes(id);
    if (!Object.keys(corpo).length) return;
    this.http
      .put(`${environment.apiUrl}/usuarios/me/preferencias`, corpo, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
      })
      .subscribe({
        next: () => {
          const agora = this.pendentes(id);
          // O que mudou enquanto ia continua pendente
          for (const campo of Object.keys(corpo) as CampoDaConta[]) {
            if (igual(agora[campo], corpo[campo])) delete agora[campo];
          }
          this.guardarPendentes(id, agora);
        },
        // Sem aviso: vai de novo na próxima escolha ou abertura
        error: () => {},
      });
  }
}
