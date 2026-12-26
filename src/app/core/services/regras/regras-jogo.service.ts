import { HttpClient, HttpContext, HttpErrorResponse, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AsyncSubject, EMPTY, Observable, Subscription, catchError, defer, finalize, map, of, shareReplay, startWith, switchMap, tap, throwError } from 'rxjs';

import { ModoCusto, RegrasCalculo } from '@core/calculo/calculo-ficha';
import { ClassePontosConfig } from '@core/models/classe-pontos-config.model';
import { ClasseVantagemPreDefinida } from '@core/models/classe-vantagem-predefinida.model';
import { RacaPontosConfig, RacaVantagemPreDefinida } from '@core/models/config.models';
import { ConfigStore, RegrasDoJogo } from '@core/stores/config.store';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { emSilencio, leituraCalada } from '@core/services/tempo-real/leitura-calada';
import { AuthService, ehContaPendente } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { environment } from '@env/environment';

/** Do pacote, mas fora do ConfigStore. Ausentes no servidor antigo. */
const FORA_DO_STORE = [
  'habilidades', 'modoCustoVantagem', 'itens', 'raridadesItem', 'tiposItem', 'moedas', 'condicoes', 'npcDificuldades', 'badalares',
  'classeEquipamentos', 'racaEquipamentos', 'classeDinheiro', 'racaDinheiro', 'regras', 'faixasCarga',
  'racaVantagens', 'classeVantagens', 'racaPontos', 'classePontos',
] as const;

interface ComTipo {
  habilidades: unknown[];
  modoCustoVantagem?: ModoCusto;
  racaVantagens?: RacaVantagemPreDefinida[];
  classeVantagens?: ClasseVantagemPreDefinida[];
  racaPontos?: RacaPontosConfig[];
  classePontos?: ClassePontosConfig[];
}

export type DadosRegras = RegrasDoJogo & ComTipo
  & { [nome in Exclude<(typeof FORA_DO_STORE)[number], keyof ComTipo>]?: unknown };

interface PacoteRegras extends DadosRegras {
  versao: number;
  papel: 'MESTRE' | 'JOGADOR';
}

interface Guardado {
  esquema: number;
  versao: number;
  papel: string;
  /** Só o servidor novo manda. */
  selo?: string;
  dados: DadosRegras;
}

interface Resposta {
  pacote: PacoteRegras | null;
  selo?: string;
  naoGuardar: boolean;
}

/** Mudou o formato do pacote: suba, e o guardado antigo é descartado. */
const ESQUEMA = 3;

/** `regras:{pessoa}:{jogo}`; `regras:{jogo}` é das partes ligadas, de outro serviço. */
const CHAVE_DE_PACOTE = /^regras:\d+:\d+$/;

/** Regras do jogo num pacote só, guardadas no aparelho; alimenta o ConfigStore. */
@Injectable({ providedIn: 'root' })
export class RegrasJogoService {
  private readonly http = inject(HttpClient);
  private readonly store = inject(ConfigStore);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly memoria = new Map<string, Guardado>();
  /** O pedido mais novo de cada pessoa e jogo: só a resposta dele vale. */
  private readonly pedidos = new Map<string, Observable<void>>();
  private dono?: number;
  /** Jogos cuja última leitura não chegou (rede ou servidor). */
  private readonly falhas = new Set<string>();
  /** Jogos cuja última conferência terminou em qualquer erro. */
  private readonly erradas = new Set<string>();
  /** Conferências pedidas por `lista`: o erro que a pessoa vê é o da rota. */
  private readonly caladas = new Set<string>();
  /** Gravações feitas neste aparelho; o que foi pedido antes da última não serve mais. */
  private gravacoes = 0;
  /** Quantas gravações havia quando saiu o pedido no ar e o último que deu certo. */
  private readonly pedidoApos = new Map<string, number>();
  private readonly conferidoApos = new Map<string, number>();
  /** A última resposta veio sem `X-Selo`: as listas vão pela rota de sempre. */
  private servidorAntigo = false;
  /** Busca feita antes de saber se a tela vai usar: não toca no store nem no guardado. */
  private adiantado: {
    chave: string;
    selo?: string;
    resposta: Observable<Resposta>;
    busca: Subscription;
  } | null = null;

  constructor() {
    effect(() => {
      this.auth.currentUser();
      this.auth.saiu?.();
      untracked(() => this.conferirDono());
    });
    const tempo = inject(TempoRealService);
    // Conceder ou revogar um Insólitus muda o pacote de um jogador sem mudar a versão
    tempo.segredosMudaram?.().subscribe((evento) => {
      const jogoId = this.store.jogoId();
      this.descartarAdiantado();
      if (jogoId === null || evento.jogoId !== jogoId || !this.auth.currentUser()) return;
      const chave = this.chave(jogoId);
      // Com pedido no ar, a resposta pode ter sido montada antes da mudança.
      // Sem ele e sem selo (servidor antigo), seria o pacote inteiro a cada aviso.
      if (this.pedidos.has(chave) || this.ler(jogoId)?.selo) this.conferir(jogoId, this.caladas.has(chave)).subscribe();
    });
    tempo.versoesDasRegras().subscribe((evento) => {
      const jogoId = this.store.jogoId();
      // O que foi adiantado pode ter saído antes da mudança
      this.descartarAdiantado();
      if (jogoId === null || !this.auth.currentUser()) return;
      if (evento !== 'tudo' && (evento.jogoId !== jogoId || evento.v === this.ler(jogoId)?.versao)) return;
      this.conferir(jogoId).subscribe();
    });
  }

  /** Usa o guardado na hora e confere depois; sem guardado, ou depois de salvar, espera. */
  carregar(jogoId: number): Observable<void> {
    return defer(() => {
      this.conferirDono();
      const chave = this.chave(jogoId);
      const guardado = this.ler(jogoId);
      // Papel mudou com as regras do outro já na tela: saem antes de pedir de novo
      if (!guardado && this.doAparelho(jogoId) && this.store.jogoId() === jogoId) this.store.descartarRegras();
      const noAr = this.pedidos.get(chave);
      if (noAr) this.caladas.delete(chave);
      if (!guardado) return noAr ?? this.conferir(jogoId);
      if (this.sujo(chave)) {
        const pedido = noAr && this.pedidoApos.get(chave) === this.gravacoes ? noAr : this.conferir(jogoId);
        // Conferência falhou: melhor o guardado do que a tela vazia. 403 e 404 já o apagaram.
        return pedido.pipe(
          tap(() => {
            if (this.erradas.has(chave) && this.ler(jogoId) && this.store.jogoId() === jogoId) {
              this.entregar(jogoId, guardado.dados);
            }
          }),
        );
      }
      if (this.store.jogoId() !== jogoId) this.entregar(jogoId, guardado.dados);
      if (!noAr) this.conferir(jogoId).subscribe();
      return of(undefined);
    });
  }

  /**
   * Nas configurações: deixa o pacote à mão para as listas. Sem guardado e sem rede não avisa,
   * porque o erro que a pessoa vê é o da lista.
   */
  preparar(jogoId: number): Observable<void> {
    return defer(() => {
      this.conferirDono();
      return this.ler(jogoId) ? this.carregar(jogoId) : this.conferir(jogoId, true);
    });
  }

  pedirDeNovo(jogoId: number): void {
    this.pedidoApos.delete(this.chave(jogoId));
    this.descartarAdiantado();
  }

  /** Depois de qualquer gravação de configuração. */
  sujar(): void {
    this.gravacoes++;
    this.descartarAdiantado();
  }

  /**
   * Uma lista do pacote, sempre conferida antes, emitida uma vez. Vai pela `rota` se o jogo não
   * é o do ConfigStore, se a conferência falhou, se o servidor é o antigo ou se não veio a lista.
   * Com `soNoAr`, não abre pedido do pacote: sem um no ar, confere pela `rota`.
   */
  lista<T>(
    jogoId: number,
    nome: keyof DadosRegras,
    rota: () => Observable<T>,
    escolher: (dados: DadosRegras) => unknown = (dados) => dados[nome],
    soNoAr = false,
  ): Observable<T> {
    return defer(() => {
      this.conferirDono();
      // A rota pode sair só depois da conferência: quem pediu calado continua calado
      const calada = leituraCalada();
      const pelaRota = () => rota().pipe(emSilencio(calada));
      if (this.store.jogoId() !== jogoId || !this.auth.currentUser() || this.servidorAntigo) return rota();
      const chave = this.chave(jogoId);
      const noAr = this.pedidos.get(chave);
      const serve = noAr && this.pedidoApos.get(chave) === this.gravacoes;
      if (serve) this.caladas.add(chave);
      else if (soNoAr) return rota();
      return (serve ? noAr : this.conferir(jogoId, true)).pipe(
        switchMap(() => {
          // Trocou de conta no meio: nada para entregar
          if (chave !== this.chave(jogoId)) return EMPTY;
          if (this.erradas.has(chave)) return pelaRota();
          const guardado = this.ler(jogoId);
          const valor = guardado?.selo ? escolher(guardado.dados) : null;
          // Cópia: quem recebe pode ordenar ou mexer
          return valor == null ? pelaRota() : of(structuredClone(valor) as T);
        }),
      );
    });
  }

  /**
   * O que já dá para mostrar antes de conferir. Nulo se não há, se gravaram depois, se o jogo
   * não é o do ConfigStore ou se o servidor é o antigo.
   */
  guardada<T>(jogoId: number, nome: keyof DadosRegras): T | null {
    this.conferirDono();
    if (this.store.jogoId() !== jogoId || !this.auth.currentUser() || this.servidorAntigo) return null;
    if (this.sujo(this.chave(jogoId))) return null;
    const guardado = this.ler(jogoId);
    const valor = guardado?.selo ? guardado.dados[nome] : null;
    return valor == null ? null : (structuredClone(valor) as T);
  }

  /** Pede o pacote desde já; `carregar` usa a resposta se o jogo se confirmar. */
  adiantar(jogoId: number): void {
    this.conferirDono();
    this.descartarAdiantado();
    const chave = this.chave(jogoId);
    if (this.pedidos.has(chave)) return;
    const selo = this.seloConhecido(jogoId);
    const resposta = new AsyncSubject<Resposta>();
    const busca = this.buscar(jogoId, selo).subscribe(resposta);
    this.adiantado = { chave, selo, resposta, busca };
  }

  descartarAdiantado(): void {
    this.adiantado?.busca.unsubscribe();
    this.adiantado = null;
  }

  /** Depois do aviso de regra nova: o pedido que o aviso já disparou vale para a tela. */
  aposMudanca(jogoId: number): Observable<void> {
    return defer(() => {
      if (this.store.jogoId() !== jogoId) return this.conferir(jogoId);
      const chave = this.chave(jogoId);
      // Falhou a leitura do aviso: a tela tenta mais uma vez
      return (this.pedidos.get(chave) ?? of(undefined)).pipe(
        switchMap(() => (this.falhas.has(chave) ? this.conferir(jogoId) : of(undefined))),
      );
    });
  }

  /**
   * Pergunta ao servidor se o que está aqui ainda vale. Sempre pede de novo: a busca que
   * já estava no ar pode ter saído antes da mudança. Nunca termina em erro.
   */
  conferir(jogoId: number, calada = false): Observable<void> {
    return defer(() => {
      this.conferirDono();
      const chave = this.chave(jogoId);
      const guardado = this.ler(jogoId);
      const selo = this.seloConhecido(jogoId);
      const gravacoes = this.gravacoes;
      this.falhas.delete(chave);
      this.erradas.delete(chave);
      if (calada) this.caladas.add(chave);
      else this.caladas.delete(chave);
      this.pedidoApos.set(chave, gravacoes);
      if (this.store.jogoId() !== jogoId) this.store.iniciarRegras(jogoId);
      if (!guardado) this.store.setLoading(true);

      const vale = () => this.pedidos.get(chave) === meu && chave === this.chave(jogoId);
      const meu: Observable<void> = this.usarAdiantado(chave, jogoId, selo)
        .pipe(
          map((resposta) => {
            // Passado por um pedido mais novo, ou de outra conta
            if (!vale()) return;
            // Gravaram depois que este pedido saiu: não se aplica, confere de novo
            if (gravacoes !== this.gravacoes) {
              this.conferir(jogoId, this.caladas.has(chave)).subscribe();
              return;
            }
            this.servidorAntigo = !resposta.selo;
            this.conferidoApos.set(chave, gravacoes);
            this.aceitar(jogoId, resposta, guardado);
          }),
          catchError((erro: HttpErrorResponse) => {
            if (vale()) {
              this.erradas.add(chave);
              if (erro.status === 0 || erro.status >= 500) this.falhas.add(chave);
              this.falhou(jogoId, erro, guardado);
            }
            return of(undefined);
          }),
          // Quem esperava o antigo espera o mais novo
          switchMap(() => {
            const novo = this.pedidos.get(chave);
            return novo && novo !== meu ? novo : of(undefined);
          }),
          finalize(() => {
            if (this.pedidos.get(chave) !== meu) return;
            this.pedidos.delete(chave);
            if (this.store.jogoId() === jogoId && this.store.loading()) this.store.setLoading(false);
          }),
          // Quem pediu pode sair: a resposta ainda vale para quem vier depois
          shareReplay({ bufferSize: 1, refCount: false }),
        );
      this.pedidos.set(chave, meu);
      return meu;
    });
  }

  private aceitar(jogoId: number, { pacote, selo, naoGuardar }: Resposta, guardado: Guardado | null): void {
    if (pacote) {
      const { versao, papel, ...novos } = pacote;
      // Igual ao que já estava: mantém as referências, a tela não se refaz
      const igual = guardado?.versao === versao && JSON.stringify(guardado.dados) === JSON.stringify(novos);
      const dados = igual ? guardado.dados : novos;
      this.guardar(jogoId, { esquema: ESQUEMA, versao, papel, selo, dados }, naoGuardar);
      this.entregar(jogoId, dados);
    } else if (guardado) {
      if (naoGuardar) this.guardar(jogoId, guardado, true);
      this.entregar(jogoId, guardado.dados);
    }
  }

  private sujo(chave: string): boolean {
    return (this.conferidoApos.get(chave) ?? 0) < this.gravacoes;
  }

  /** Sem selo guardado (ou com o papel trocado), pede o pacote inteiro. */
  private seloConhecido(jogoId: number): string | undefined {
    return this.ler(jogoId)?.selo;
  }

  private buscar(jogoId: number, selo?: string): Observable<Resposta> {
    return this.http
      .get<PacoteRegras | null>(`${environment.apiUrl}/jogos/${jogoId}/pacote-regras`, {
        params: selo ? new HttpParams().set('selo', selo) : new HttpParams(),
        context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
        observe: 'response',
      })
      .pipe(
        map((r: HttpResponse<PacoteRegras | null>) => ({
          pacote: r.body,
          selo: r.headers.get('X-Selo') ?? undefined,
          naoGuardar: r.headers.get('X-Aparelho') === 'nao-guardar',
        })),
      );
  }

  private usarAdiantado(chave: string, jogoId: number, selo?: string): Observable<Resposta> {
    const adiantado = this.adiantado;
    if (adiantado?.chave !== chave || adiantado.selo !== selo) return this.buscar(jogoId, selo);
    this.adiantado = null;
    // Falha do adiantado não vale como resposta
    return adiantado.resposta.pipe(catchError(() => this.buscar(jogoId, selo)));
  }

  /** Saiu ou trocou de conta: nada da anterior fica na memória nem no ConfigStore. */
  private conferirDono(): void {
    const id = this.auth.currentUser()?.id;
    const trocou = id !== undefined && this.dono !== undefined && id !== this.dono;
    if (trocou || this.auth.saiu?.()) {
      this.store.descartarRegras();
      this.memoria.clear();
      this.pedidos.clear();
      this.falhas.clear();
      this.erradas.clear();
      this.caladas.clear();
      this.pedidoApos.clear();
      this.conferidoApos.clear();
      this.descartarAdiantado();
      this.dono = undefined;
    }
    if (id !== undefined) this.dono = id;
  }

  /** Listas guardadas do jogo, para contar sem chamada própria. */
  dados(jogoId: number): DadosRegras | null {
    return this.ler(jogoId)?.dados ?? null;
  }

  /** O que os cálculos da ficha precisam, por id de configuração. */
  regrasDeCalculo(jogoId: number): RegrasCalculo | null {
    const d = this.dados(jogoId);
    if (!d) return null;
    return {
      atributoVidaId: d.atributoVidaId ?? null,
      atributoEssenciaId: d.atributoEssenciaId ?? null,
      formulasImpeto: Object.fromEntries(d.atributos.map((a) => [a.id, a.formulaImpeto ?? null])),
      formulasBonus: Object.fromEntries(d.bonus.map((b) => [b.id, b.formulaBase ?? null])),
      porcentagensMembros: Object.fromEntries(d.membrosCorpo.map((m) => [m.id, m.porcentagemVida])),
    };
  }

  private entregar(jogoId: number, dados: DadosRegras): void {
    // Resposta de um jogo que já não é o da tela
    if (this.store.jogoId() !== jogoId) this.store.iniciarRegras(jogoId);
    // O store só tem as listas de configuração
    const fora: readonly string[] = FORA_DO_STORE;
    const listas = Object.fromEntries(Object.entries(dados).filter(([nome]) => !fora.includes(nome)));
    this.store.aplicarRegras(listas as Partial<DadosRegras>, null);
  }

  private falhou(jogoId: number, erro: HttpErrorResponse, guardado: Guardado | null): void {
    // Conta em espera: o interceptor já leva à tela certa e o guardado fica
    if (ehContaPendente(erro)) return;
    if (erro.status === 401) {
      if (this.auth.bloqueada?.()) return;
      this.auth.expirarSessao(this.router.url);
      this.router.navigate(['/login']);
      return;
    }
    if (erro.status === 403 || erro.status === 404) {
      this.apagar(jogoId);
      if (this.store.jogoId() === jogoId) {
        this.store.descartarRegras();
        this.store.iniciarRegras(jogoId);
      }
    } else if (guardado) {
      return; // Sem rede: fica o guardado, calado
    }
    const mensagem = 'Não foi possível carregar as regras do jogo.';
    if (this.store.jogoId() === jogoId) this.store.setError(mensagem);
    if (!this.caladas.has(this.chave(jogoId))) this.toast.error(mensagem);
  }

  private mesmoPapel(jogoId: number, papel: string): boolean {
    const usuario = this.auth.currentUser();
    const jogo = usuario?.jogos?.find((j) => j.jogoId === jogoId);
    if (!jogo || usuario?.tipoUsuario === 'ADMIN') return true;
    return (jogo.roles.includes('MESTRE') ? 'MESTRE' : 'JOGADOR') === papel;
  }

  private chave(jogoId: number): string {
    return `regras:${this.auth.currentUser()?.id ?? 0}:${jogoId}`;
  }

  /** O guardado, só se for do papel que a pessoa tem agora: o de outro papel não existe. */
  private ler(jogoId: number): Guardado | null {
    const guardado = this.doAparelho(jogoId);
    return guardado && this.mesmoPapel(jogoId, guardado.papel) ? guardado : null;
  }

  /** Memória primeiro: converter o texto inteiro a cada leitura custa. */
  private doAparelho(jogoId: number): Guardado | null {
    const chave = this.chave(jogoId);
    const naMemoria = this.memoria.get(chave);
    if (naMemoria) return naMemoria;
    try {
      const texto = localStorage.getItem(chave);
      if (!texto) return null;
      const guardado = JSON.parse(texto) as Guardado;
      if (guardado.esquema !== ESQUEMA) return null;
      this.memoria.set(chave, guardado);
      return guardado;
    } catch {
      // Bloqueado ou ilegível
      return null;
    }
  }

  private guardar(jogoId: number, guardado: Guardado, soNaMemoria: boolean): void {
    const chave = this.chave(jogoId);
    this.memoria.set(chave, guardado);
    try {
      if (soNaMemoria) {
        localStorage.removeItem(chave);
        return;
      }
      const texto = JSON.stringify(guardado);
      try {
        localStorage.setItem(chave, texto);
      } catch {
        // Cota cheia: solta os pacotes dos outros jogos e tenta de novo
        Object.keys(localStorage)
          .filter((c) => c !== chave && CHAVE_DE_PACOTE.test(c))
          .forEach((c) => localStorage.removeItem(c));
        localStorage.setItem(chave, texto);
      }
    } catch {
      // Fica só na memória, sem a versão antiga por cima no aparelho
      try {
        localStorage.removeItem(chave);
      } catch {
        // bloqueado
      }
    }
  }

  private apagar(jogoId: number): void {
    const chave = this.chave(jogoId);
    this.memoria.delete(chave);
    try {
      localStorage.removeItem(chave);
    } catch {
      // bloqueado
    }
  }
}

const semServidor = ({ status }: { status?: number }) => ![401, 403, 404].includes(status ?? 0);

/** O serviço de regras, só quando há jogo carregado e é o pedido. */
function regrasDoJogo(injetor: Injector, jogoId: number): RegrasJogoService | null {
  return injetor.get(ConfigStore).jogoId() === jogoId ? injetor.get(RegrasJogoService) : null;
}

/** Sai do pacote conferido; sem jogo carregado, da rota. */
export function peloPacote<T>(
  injetor: Injector, jogoId: number, nome: keyof DadosRegras, rota: () => Observable<T>, soNoAr = false,
): Observable<T> {
  return defer(() => regrasDoJogo(injetor, jogoId)?.lista(jogoId, nome, rota, undefined, soNoAr) ?? rota());
}

/** A próxima lista pede de novo, mesmo com uma conferência no ar (saiu antes do clique). */
export function pedirDeNovo(injetor: Injector, jogoId: number): void {
  regrasDoJogo(injetor, jogoId)?.pedirDeNovo(jogoId);
}

/**
 * Para a tela que abre com o que tem: emite o guardado e depois o `conferido`. Se o segundo
 * falhar depois do primeiro, fica o que está na tela.
 */
export function comGuardado<T>(injetor: Injector, jogoId: number, nome: keyof DadosRegras, conferido: Observable<T>): Observable<T> {
  return defer(() => {
    const guardado = regrasDoJogo(injetor, jogoId)?.guardada<T>(jogoId, nome) ?? null;
    return guardado === null ? conferido : conferido.pipe(
      startWith(guardado),
      // Só rede e servidor: sem acesso, ou excluído, a tela não fica com o guardado
      catchError((erro: { status?: number }) => (semServidor(erro) ? EMPTY : throwError(() => erro))),
    );
  });
}
