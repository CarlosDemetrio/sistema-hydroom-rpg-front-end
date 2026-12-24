/**
 * Fila da aba Sessão: cada toque é uma ação com todos os seus efeitos, vale na tela
 * na hora e fica em `sessao:<usuarioId>:<fichaId>` até o servidor confirmar.
 *
 * Para gravar, lê o servidor, soma as variações pendentes, limita a 0..total e manda
 * o valor final. Antes do PUT guarda { base, alvo }: se a resposta se perder, a
 * próxima leitura diz se já gravou, sem aplicar duas vezes.
 */
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';

import { AtualizarVidaDto, Ficha, FichaEstadoCombate, MembroEstado } from '@core/models/ficha.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';

export interface RegrasSessao {
  usaDanoPorMembro: boolean;
  danoMembroAfetaVidaTotal: boolean;
}

export const REGRAS_PADRAO: RegrasSessao = { usaDanoPorMembro: true, danoMembroAfetaVidaTotal: true };

/** Ficha que o resto da aba precisa saber mesmo sem rede */
export interface DadosFicha {
  jogoId: number;
  somenteLeitura: boolean;
}

export interface Toque {
  vida?: number;
  essencia?: number;
  /** dano positivo fere; negativo cura */
  membro?: { id: number; dano: number };
}

export interface Acao {
  id: string;
  vida: number;
  essencia: number;
  membro?: { id: number; dano: number; nome: string };
}

interface Valores {
  vidaAtual?: number;
  essenciaAtual?: number;
  membros?: { membroCorpoConfigId: number; danoRecebido: number }[];
}

interface Envio {
  ids: string[];
  base: Valores;
  alvo: Valores;
}

export type Situacao = 'parada' | 'salvando' | 'sem-conexao' | 'falhou' | 'recusada' | 'conflito';

interface Guardado {
  pendentes: Acao[];
  envio: Envio | null;
  desfazer: Acao[];
  visto: FichaEstadoCombate | null;
  lidoEm: number | null;
  salvoEm: number | null;
  regras: RegrasSessao;
  ficha: DadosFicha | null;
}

const ESPERA_DO_TOQUE = 800;
const ESPERAS = [2000, 5000, 15000, 30000];
const PILHA = 20;

const limitar = (valor: number, maximo: number) => Math.max(0, Math.min(valor, maximo));
const silencioso = () => ({ context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) });
const soma = (acoes: Acao[], campo: 'vida' | 'essencia') => acoes.reduce((t, a) => t + a[campo], 0);
const comSinal = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

function somaMembro(acoes: Acao[], id: number): number {
  return acoes.reduce((t, a) => t + (a.membro?.id === id ? a.membro.dano : 0), 0);
}

function membroCom(m: MembroEstado, dano: number): MembroEstado {
  return { ...m, danoRecebido: dano, vidaRestante: Math.max(0, m.vida - dano), perdido: m.vida > 0 && dano >= m.vida };
}

/** O estado do servidor com as ações por cima */
function somar(base: FichaEstadoCombate, acoes: Acao[]): FichaEstadoCombate {
  return {
    ...base,
    vidaAtual: limitar(base.vidaAtual + soma(acoes, 'vida'), base.vidaTotal),
    essenciaAtual: limitar(base.essenciaAtual + soma(acoes, 'essencia'), base.essenciaTotal),
    membros: base.membros.map((m) => membroCom(m, Math.max(0, m.danoRecebido + somaMembro(acoes, m.membroCorpoConfigId)))),
  };
}

/** O estado do servidor tem os valores que foram (ou iam ser) gravados? */
function confere(estado: FichaEstadoCombate, v: Valores): boolean {
  return (v.vidaAtual === undefined || estado.vidaAtual === v.vidaAtual)
    && (v.essenciaAtual === undefined || estado.essenciaAtual === v.essenciaAtual)
    && (v.membros ?? []).every((m) =>
      estado.membros.find((e) => e.membroCorpoConfigId === m.membroCorpoConfigId)?.danoRecebido === m.danoRecebido);
}

/** Só o que muda; com membros, a vida vai junto para o back não descontar de novo */
function alvoEBase(estado: FichaEstadoCombate, acoes: Acao[], regras: RegrasSessao): { alvo: Valores; base: Valores } {
  const depois = somar(estado, acoes);
  const alvo: Valores = {};
  const base: Valores = {};

  const membros = regras.usaDanoPorMembro
    ? depois.membros.filter((m, i) => m.danoRecebido !== estado.membros[i].danoRecebido)
    : [];
  if (membros.length) {
    alvo.membros = membros.map((m) => ({ membroCorpoConfigId: m.membroCorpoConfigId, danoRecebido: m.danoRecebido }));
    base.membros = estado.membros
      .filter((m) => membros.some((n) => n.membroCorpoConfigId === m.membroCorpoConfigId))
      .map((m) => ({ membroCorpoConfigId: m.membroCorpoConfigId, danoRecebido: m.danoRecebido }));
  }
  if (membros.length || depois.vidaAtual !== estado.vidaAtual) {
    alvo.vidaAtual = depois.vidaAtual;
    base.vidaAtual = estado.vidaAtual;
  }
  if (depois.essenciaAtual !== estado.essenciaAtual) {
    alvo.essenciaAtual = depois.essenciaAtual;
    base.essenciaAtual = estado.essenciaAtual;
  }
  return { alvo, base };
}

export class FilaFicha {
  private readonly _visto = signal<FichaEstadoCombate | null>(null);
  private readonly _pendentes = signal<Acao[]>([]);
  private readonly _envio = signal<Envio | null>(null);
  private readonly _desfazer = signal<Acao[]>([]);
  private readonly _situacao = signal<Situacao>('parada');
  private readonly _regras = signal<RegrasSessao>(REGRAS_PADRAO);

  readonly situacao = this._situacao.asReadonly();
  readonly regras = this._regras.asReadonly();
  readonly ficha = signal<DadosFicha | null>(null);
  readonly lidoEm = signal<number | null>(null);
  readonly salvoEm = signal<number | null>(null);
  readonly erroLeitura = signal(false);
  /** Mensagem do servidor quando recusa a gravação */
  readonly mensagem = signal('');
  readonly restaurando = signal(false);
  /** Vida mudada por outra pessoa, sem nada pendente aqui */
  readonly mudancaExterna = signal<{ de: number; para: number } | null>(null);
  /** Sobe a cada valor novo no servidor (gravado aqui ou lido) */
  readonly versao = signal(0);

  readonly pendentes = computed(() => this._pendentes().length);
  readonly proximoDesfazer = computed(() => this._desfazer().at(-1) ?? null);

  /** O que a tela mostra */
  readonly estado = computed(() => {
    const visto = this._visto();
    if (!visto) return null;
    // Em conflito não se sabe se o envio entrou, e recusado não entrou: mostra o servidor sem ele
    const parado = this._situacao() === 'conflito' || this._situacao() === 'recusada';
    const fora = parado ? this.doEnvio() : new Set<string>();
    return somar(visto, this._pendentes().filter((a) => !fora.has(a.id)));
  });

  readonly conflito = computed(() => {
    const envio = this._envio();
    const visto = this._visto();
    if (this._situacao() !== 'conflito' || !envio || !visto) return '';
    const acoes = this._pendentes().filter((a) => envio.ids.includes(a.id));
    const [vida, essencia] = [soma(acoes, 'vida'), soma(acoes, 'essencia')];
    const oQue = envio.alvo.vidaAtual !== undefined ? 'A vida' : 'A essência';
    const agora = envio.alvo.vidaAtual !== undefined ? visto.vidaAtual : visto.essenciaAtual;
    const mudanca = comSinal(envio.alvo.vidaAtual !== undefined ? vida : essencia);
    return `${oQue} mudou no servidor: agora é ${agora}. Sua mudança de ${mudanca} ainda não foi confirmada.`;
  });

  readonly mudancaEmConflito = computed(() => {
    const acoes = this._pendentes().filter((a) => this._envio()?.ids.includes(a.id));
    return comSinal(soma(acoes, 'vida') || soma(acoes, 'essencia'));
  });

  private ocupada = false;
  private tentativas = 0;
  private relogio?: ReturnType<typeof setTimeout>;
  private encerrada = false;

  constructor(
    private readonly fichaId: number,
    private readonly usuarioId: number,
    private readonly http: HttpClient,
    private readonly usuarioAtual: () => number,
    private readonly aoExpirar: () => void,
  ) {
    this.carregar();
    if (this._pendentes().length) this.agendar(0);
  }

  /** Ações do envio em aberto e o que as desfaz */
  private doEnvio(): Set<string> {
    return new Set(this._envio()?.ids.flatMap((id) => [id, `${id}-volta`]));
  }

  private get url(): string {
    return `${environment.apiUrl}/fichas/${this.fichaId}`;
  }

  /** Aplica o toque e devolve o nome do membro que acabou de ficar perdido */
  aplicar(toque: Toque): string | null {
    const antes = this.estado();
    if (!antes) return null;
    const acao: Acao = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, vida: 0, essencia: 0 };
    let perdido: string | null = null;

    if (toque.vida) acao.vida = limitar(antes.vidaAtual + toque.vida, antes.vidaTotal) - antes.vidaAtual;
    if (toque.essencia) {
      acao.essencia = limitar(antes.essenciaAtual + toque.essencia, antes.essenciaTotal) - antes.essenciaAtual;
    }
    const membro = toque.membro && antes.membros.find((m) => m.membroCorpoConfigId === toque.membro!.id);
    if (toque.membro && membro) {
      const dano = Math.max(-membro.danoRecebido, toque.membro.dano);
      if (dano) {
        acao.membro = { id: membro.membroCorpoConfigId, dano, nome: membro.nome };
        if (this._regras().danoMembroAfetaVidaTotal) {
          // `|| 0` para não guardar -0
          acao.vida = limitar(antes.vidaAtual - dano, antes.vidaTotal) - antes.vidaAtual || 0;
        }
        const depois = membroCom(membro, membro.danoRecebido + dano);
        if (depois.perdido && !membro.perdido) perdido = membro.nome;
      }
    }
    if (!acao.vida && !acao.essencia && !acao.membro) return null;

    this._pendentes.update((p) => [...p, acao]);
    this._desfazer.update((p) => [...p, acao].slice(-PILHA));
    this.mudouAqui();
    return perdido;
  }

  desfazer(): void {
    const acao = this.proximoDesfazer();
    if (!acao) return;
    this._desfazer.update((p) => p.slice(0, -1));

    const aindaAqui = this._pendentes().some((a) => a.id === acao.id) && !this._envio()?.ids.includes(acao.id);
    if (aindaAqui) {
      this._pendentes.update((p) => p.filter((a) => a.id !== acao.id));
    } else {
      this._pendentes.update((p) => [...p, {
        id: `${acao.id}-volta`,
        vida: -acao.vida || 0,
        essencia: -acao.essencia || 0,
        membro: acao.membro && { ...acao.membro, dano: -acao.membro.dano },
      }]);
    }
    this.mudouAqui();
  }

  definirRegras(regras: RegrasSessao): void {
    const atual = this._regras();
    if (atual.usaDanoPorMembro === regras.usaDanoPorMembro
      && atual.danoMembroAfetaVidaTotal === regras.danoMembroAfetaVidaTotal) return;
    this._regras.set(regras);
    this.salvar();
  }

  /** Sem o endpoint ou com erro, as duas ligadas; sem rede, vale a última lida */
  lerRegras(jogoId: number): void {
    const url = `${environment.apiUrl}/jogos/${jogoId}/regras`;
    this.http.get<Partial<RegrasSessao> | null>(url, silencioso()).subscribe({
      next: (r) => this.definirRegras({
        usaDanoPorMembro: r?.usaDanoPorMembro !== false,
        danoMembroAfetaVidaTotal: r?.danoMembroAfetaVidaTotal !== false,
      }),
      error: (erro: HttpErrorResponse) => {
        if (erro.status !== 0) this.definirRegras(REGRAS_PADRAO);
      },
    });
  }

  lerFicha(): Observable<Ficha> {
    return this.http.get<Ficha>(this.url, silencioso());
  }

  definirFicha(ficha: DadosFicha): void {
    this.ficha.set(ficha);
    this.salvar();
  }

  /** Lê o servidor e, havendo fila, grava. Um de cada vez. */
  ler(): void {
    if (this.ocupada || this.encerrada || this.usuarioAtual() !== this.usuarioId) return;
    clearTimeout(this.relogio);
    this.ocupada = true;
    if (this._pendentes().length && this._situacao() !== 'recusada' && this._situacao() !== 'conflito') {
      this._situacao.set('salvando');
    }
    this.http.get<FichaEstadoCombate>(`${this.url}/estado-combate`, silencioso()).subscribe({
      next: (estado) => this.reconciliar(estado),
      error: (erro: HttpErrorResponse) => this.falhar(erro, false),
    });
  }

  /** Grava agora, a pedido: volta da rede, app de volta à tela ou "Tentar agora" */
  tentarAgora(): void {
    if (this._pendentes().length && this._situacao() !== 'recusada') this.ler();
  }

  aplicarConflito(): void {
    this._envio.set(null);
    this._situacao.set('parada');
    this.salvar();
    this.ler();
  }

  /** Joga fora o que o servidor recusou ou o que ficou em dúvida */
  descartar(): void {
    const fora = this._envio() ? this.doEnvio() : new Set(this._pendentes().map((a) => a.id));
    this._pendentes.update((p) => p.filter((a) => !fora.has(a.id)));
    this._desfazer.update((p) => p.filter((a) => !fora.has(a.id)));
    this._envio.set(null);
    this._situacao.set('parada');
    this.mensagem.set('');
    this.salvar();
    if (this._pendentes().length) this.agendar(0);
  }

  /** Só o Mestre: o servidor enche tudo e a fila deste aparelho deixa de valer */
  restaurar(aoFalhar?: () => void): void {
    if (this.ocupada) return;
    clearTimeout(this.relogio);
    this.ocupada = true;
    this.restaurando.set(true);
    this.http.post(`${this.url}/resetar-estado`, {}, silencioso()).subscribe({
      next: () => {
        this._pendentes.set([]);
        this._desfazer.set([]);
        this._envio.set(null);
        this._visto.set(null);
        this._situacao.set('parada');
        this.salvoEm.set(Date.now());
        this.restaurando.set(false);
        this.ocupada = false;
        this.salvar();
        this.ler();
      },
      error: () => {
        this.restaurando.set(false);
        this.ocupada = false;
        aoFalhar?.();
        this.ler();
      },
    });
  }

  private reconciliar(estado: FichaEstadoCombate): void {
    const antes = this._visto();
    const envio = this._envio();
    this._visto.set(estado);
    this.lidoEm.set(Date.now());
    this.erroLeitura.set(false);
    const novo = !!antes && JSON.stringify(antes) !== JSON.stringify(estado);

    if (this._situacao() === 'recusada') return this.liberar(novo);
    if (envio) {
      if (confere(estado, envio.alvo)) {
        this.confirmar(envio);
      } else if (!confere(estado, envio.base)) {
        this._situacao.set('conflito');
        return this.liberar(novo);
      } else {
        this._envio.set(null);
      }
    } else if (antes && !this._pendentes().length && antes.vidaAtual !== estado.vidaAtual) {
      this.mudancaExterna.set({ de: antes.vidaAtual, para: estado.vidaAtual });
    }

    this.tentativas = 0;
    const pendentes = this._pendentes();
    const { alvo, base } = alvoEBase(estado, pendentes, this._regras());
    if (!pendentes.length || confere(estado, alvo)) {
      this._pendentes.set([]);
      this._situacao.set('parada');
      return this.liberar(novo);
    }
    this.enviar({ ids: pendentes.map((a) => a.id), base, alvo });
  }

  private enviar(envio: Envio): void {
    this._envio.set(envio);
    this._situacao.set('salvando');
    this.salvar();
    this.http.put(`${this.url}/vida`, envio.alvo as AtualizarVidaDto, silencioso()).subscribe({
      next: () => {
        this.tentativas = 0;
        const visto = this._visto()!;
        this._visto.set({
          ...visto,
          vidaAtual: envio.alvo.vidaAtual ?? visto.vidaAtual,
          essenciaAtual: envio.alvo.essenciaAtual ?? visto.essenciaAtual,
          membros: visto.membros.map((m) => {
            const gravado = envio.alvo.membros?.find((g) => g.membroCorpoConfigId === m.membroCorpoConfigId);
            return gravado ? membroCom(m, gravado.danoRecebido) : m;
          }),
        });
        this.confirmar(envio);
        this._situacao.set('parada');
        this.liberar(true);
      },
      error: (erro: HttpErrorResponse) => this.falhar(erro, true),
    });
  }

  private confirmar(envio: Envio): void {
    this._pendentes.update((p) => p.filter((a) => !envio.ids.includes(a.id)));
    this._envio.set(null);
    this.salvoEm.set(Date.now());
    this.versao.update((v) => v + 1);
  }

  private liberar(novoValor: boolean): void {
    this.ocupada = false;
    if (novoValor) this.versao.update((v) => v + 1);
    this.salvar();
    const parada = this._situacao() === 'parada';
    // Toque que chegou durante o envio
    if (parada && this._pendentes().length) this.agendar(ESPERA_DO_TOQUE);
  }

  private falhar(erro: HttpErrorResponse, gravando: boolean): void {
    this.ocupada = false;
    const passageiro = erro.status === 0 || erro.status >= 500 || erro.status === 408 || erro.status === 429;
    if (!this._visto()) this.erroLeitura.set(true);
    if (erro.status === 401) this.aoExpirar();

    if (!this._pendentes().length) {
      this._situacao.set(erro.status === 0 ? 'sem-conexao' : 'parada');
      return;
    }
    if (passageiro || erro.status === 401) {
      this._situacao.set(erro.status === 0 ? 'sem-conexao' : 'falhou');
      if (erro.status !== 401) this.agendar(ESPERAS[Math.min(this.tentativas++, ESPERAS.length - 1)]);
    } else {
      // O servidor disse não: o envio não entrou
      if (gravando) this.versao.update((v) => v + 1);
      this.mensagem.set(erro.error?.message ?? `O servidor recusou a mudança (erro ${erro.status}).`);
      this._situacao.set('recusada');
    }
    this.salvar();
  }

  private mudouAqui(): void {
    this.salvar();
    const situacao = this._situacao();
    if (situacao === 'recusada' || situacao === 'conflito') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) this._situacao.set('sem-conexao');
    if (!this.ocupada) this.agendar(ESPERA_DO_TOQUE);
  }

  private agendar(ms: number): void {
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => this.ler(), ms);
  }

  encerrar(): void {
    this.encerrada = true;
    clearTimeout(this.relogio);
  }

  private get chave(): string {
    return `sessao:${this.usuarioId}:${this.fichaId}`;
  }

  private salvar(): void {
    const dados: Guardado = {
      pendentes: this._pendentes(),
      envio: this._envio(),
      desfazer: this._desfazer(),
      visto: this._visto(),
      lidoEm: this.lidoEm(),
      salvoEm: this.salvoEm(),
      regras: this._regras(),
      ficha: this.ficha(),
    };
    try {
      localStorage.setItem(this.chave, JSON.stringify(dados));
    } catch {
      // Sem espaço ou bloqueado: a fila segue só na memória
    }
  }

  private carregar(): void {
    try {
      const dados = JSON.parse(localStorage.getItem(this.chave) ?? 'null') as Guardado | null;
      if (!dados) return;
      this._pendentes.set(dados.pendentes ?? []);
      this._envio.set(dados.envio ?? null);
      this._desfazer.set(dados.desfazer ?? []);
      this._visto.set(dados.visto ?? null);
      this.lidoEm.set(dados.lidoEm ?? null);
      this.salvoEm.set(dados.salvoEm ?? null);
      this._regras.set(dados.regras ?? REGRAS_PADRAO);
      this.ficha.set(dados.ficha ?? null);
    } catch {
      // Guardado ilegível: começa do zero
    }
  }
}

@Injectable({ providedIn: 'root' })
export class FilaSessaoService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly filas = new Map<string, FilaFicha>();

  constructor() {
    const retomar = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        this.filas.forEach((fila) => fila.tentarAgora());
      }
    };
    window.addEventListener('online', retomar);
    document.addEventListener('visibilitychange', retomar);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', retomar);
      document.removeEventListener('visibilitychange', retomar);
      this.filas.forEach((fila) => fila.encerrar());
    });
  }

  abrir(fichaId: number): FilaFicha {
    const usuarioAtual = () => Number(this.auth.currentUser()?.id ?? 0);
    const usuarioId = usuarioAtual();
    const chave = `${usuarioId}:${fichaId}`;
    let fila = this.filas.get(chave);
    if (!fila) {
      fila = new FilaFicha(fichaId, usuarioId, this.http, usuarioAtual, () => this.sessaoExpirada());
      this.filas.set(chave, fila);
    }
    return fila;
  }

  /** As chamadas daqui não passam pelo interceptor: o 401 é tratado como lá */
  private sessaoExpirada(): void {
    this.auth.expirarSessao(this.router.url);
    this.toast.info('Sua sessão expirou. Faça login novamente.');
    this.router.navigate(['/login']);
  }
}
