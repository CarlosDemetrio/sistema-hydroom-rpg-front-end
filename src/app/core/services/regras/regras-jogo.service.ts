import { HttpClient, HttpContext, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AsyncSubject, Observable, Subscription, catchError, defer, finalize, map, of, shareReplay, switchMap } from 'rxjs';

import { ModoCusto, RegrasCalculo } from '@core/calculo/calculo-ficha';
import { ClassePontosConfig } from '@core/models/classe-pontos-config.model';
import { ClasseVantagemPreDefinida } from '@core/models/classe-vantagem-predefinida.model';
import { RacaPontosConfig, RacaVantagemPreDefinida } from '@core/models/config.models';
import { ConfigStore, RegrasDoJogo } from '@core/stores/config.store';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService, ehContaPendente } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { environment } from '@env/environment';

export type DadosRegras = RegrasDoJogo & {
  habilidades: unknown[];
  modoCustoVantagem?: ModoCusto;
  racaVantagens?: RacaVantagemPreDefinida[];
  classeVantagens?: ClasseVantagemPreDefinida[];
  racaPontos?: RacaPontosConfig[];
  classePontos?: ClassePontosConfig[];
};

interface PacoteRegras extends DadosRegras {
  versao: number;
  papel: 'MESTRE' | 'JOGADOR';
}

interface Guardado {
  esquema: number;
  versao: number;
  papel: string;
  dados: DadosRegras;
}

/** Mudou o formato do pacote: suba, e o guardado antigo é descartado. */
const ESQUEMA = 2;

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
  /** Busca feita antes de saber se a tela vai usar: não toca no store nem no guardado. */
  private adiantado: {
    chave: string;
    conhecida: number | null;
    resposta: Observable<PacoteRegras | null>;
    busca: Subscription;
  } | null = null;

  constructor() {
    effect(() => {
      this.auth.currentUser();
      this.auth.saiu?.();
      untracked(() => this.conferirDono());
    });
    inject(TempoRealService).versoesDasRegras().subscribe((evento) => {
      const jogoId = this.store.jogoId();
      // O que foi adiantado pode ter saído antes da mudança
      this.descartarAdiantado();
      if (jogoId === null || !this.auth.currentUser()) return;
      if (evento !== 'tudo' && (evento.jogoId !== jogoId || evento.v === this.ler(jogoId)?.versao)) return;
      this.conferir(jogoId).subscribe();
    });
  }

  /** Usa o guardado na hora e confere depois; sem guardado, espera a primeira carga. */
  carregar(jogoId: number): Observable<void> {
    return defer(() => {
      this.conferirDono();
      const guardado = this.ler(jogoId);
      const noAr = this.pedidos.get(this.chave(jogoId));
      if (!guardado) return noAr ?? this.conferir(jogoId);
      if (this.store.jogoId() !== jogoId) this.entregar(jogoId, guardado.dados);
      if (!noAr) this.conferir(jogoId).subscribe();
      return of(undefined);
    });
  }

  /** Pede o pacote desde já; `carregar` usa a resposta se o jogo se confirmar. */
  adiantar(jogoId: number): void {
    this.conferirDono();
    this.descartarAdiantado();
    const chave = this.chave(jogoId);
    if (this.pedidos.has(chave)) return;
    const conhecida = this.versaoConhecida(jogoId);
    const resposta = new AsyncSubject<PacoteRegras | null>();
    const busca = this.buscar(jogoId, conhecida).subscribe(resposta);
    this.adiantado = { chave, conhecida, resposta, busca };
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
  conferir(jogoId: number): Observable<void> {
    return defer(() => {
      this.conferirDono();
      const chave = this.chave(jogoId);
      const guardado = this.ler(jogoId);
      const conhecida = this.versaoConhecida(jogoId);
      this.falhas.delete(chave);
      if (this.store.jogoId() !== jogoId) this.store.iniciarRegras(jogoId);
      if (!guardado) this.store.setLoading(true);

      const vale = () => this.pedidos.get(chave) === meu && chave === this.chave(jogoId);
      const meu: Observable<void> = this.usarAdiantado(chave, jogoId, conhecida)
        .pipe(
          map((pacote) => {
            // Passado por um pedido mais novo, ou de outra conta
            if (!vale()) return;
            if (pacote) {
              const { versao, papel, ...dados } = pacote;
              this.guardar(jogoId, { esquema: ESQUEMA, versao, papel, dados });
              this.entregar(jogoId, dados);
            } else if (guardado) {
              this.entregar(jogoId, guardado.dados);
            }
          }),
          catchError((erro: HttpErrorResponse) => {
            if (vale()) {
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

  /** Sem guardado, ou com o papel trocado, pede o pacote inteiro. */
  private versaoConhecida(jogoId: number): number | null {
    const guardado = this.ler(jogoId);
    return guardado && this.mesmoPapel(jogoId, guardado.papel) ? guardado.versao : null;
  }

  private buscar(jogoId: number, conhecida: number | null): Observable<PacoteRegras | null> {
    return this.http.get<PacoteRegras | null>(`${environment.apiUrl}/jogos/${jogoId}/pacote-regras`, {
      params: conhecida === null ? new HttpParams() : new HttpParams().set('conhecida', conhecida),
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  private usarAdiantado(chave: string, jogoId: number, conhecida: number | null): Observable<PacoteRegras | null> {
    const adiantado = this.adiantado;
    if (adiantado?.chave !== chave || adiantado.conhecida !== conhecida) return this.buscar(jogoId, conhecida);
    this.adiantado = null;
    // Falha do adiantado não vale como resposta
    return adiantado.resposta.pipe(catchError(() => this.buscar(jogoId, conhecida)));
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
    const fora = [
      'habilidades', 'modoCustoVantagem', 'racaVantagens', 'classeVantagens', 'racaPontos', 'classePontos',
    ];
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
    this.toast.error(mensagem);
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

  private ler(jogoId: number): Guardado | null {
    const chave = this.chave(jogoId);
    try {
      const texto = localStorage.getItem(chave);
      if (texto) {
        const guardado = JSON.parse(texto) as Guardado;
        return guardado.esquema === ESQUEMA ? guardado : null;
      }
    } catch {
      // Bloqueado ou ilegível: vale a memória
    }
    return this.memoria.get(chave) ?? null;
  }

  private guardar(jogoId: number, guardado: Guardado): void {
    const chave = this.chave(jogoId);
    this.memoria.delete(chave);
    try {
      localStorage.setItem(chave, JSON.stringify(guardado));
    } catch {
      // Cota cheia: fica só na memória, sem a versão antiga por cima
      this.memoria.set(chave, guardado);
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
