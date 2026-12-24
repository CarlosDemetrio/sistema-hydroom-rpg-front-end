import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, shareReplay } from 'rxjs/operators';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { ToastService } from '@services/toast.service';

/**
 * Único ponto que carrega as regras de um jogo para o ConfigStore.
 * Quem precisa de níveis, membros do corpo, aptidões etc. chama `carregar` e lê o store.
 */
@Injectable({ providedIn: 'root' })
export class ConfigLoaderService {
  private api = inject(ConfigApiService);
  private store = inject(ConfigStore);
  private toast = inject(ToastService);

  /** Número da carga mais recente: só a resposta dela vai para o store. */
  private ultima = 0;
  private emAndamento: { jogoId: number; pedido: Observable<void> } | null = null;

  /**
   * Carrega as regras do jogo. Enquanto há um pedido do mesmo jogo em andamento, ele é dividido.
   * Nunca termina em erro: a lista que falhar fica como estava, e `store.error` avisa.
   */
  carregar(jogoId: number): Observable<void> {
    return defer(() =>
      this.emAndamento?.jogoId === jogoId ? this.emAndamento.pedido : this.buscar(jogoId),
    );
  }

  /** Para depois de uma mudança de regra: busca de novo, mesmo com um pedido em andamento. */
  recarregar(jogoId: number): Observable<void> {
    return defer(() => this.buscar(jogoId));
  }

  private buscar(jogoId: number): Observable<void> {
    const carga = ++this.ultima;
    this.store.iniciarRegras(jogoId);

    // Um aviso só para o conjunto, em vez de um por lista.
    const ctx = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    let falhou = false;
    const lista = <T>(pedido: Observable<T>) =>
      pedido.pipe(
        catchError(() => {
          falhou = true;
          return of(undefined);
        }),
      );

    const pedido = forkJoin({
      atributos: lista(this.api.listAtributos(jogoId, undefined, ctx)),
      aptidoes: lista(this.api.listAptidoes(jogoId, undefined, ctx)),
      tiposAptidao: lista(this.api.listTiposAptidao(jogoId, ctx)),
      niveis: lista(this.api.listNiveis(jogoId, ctx)),
      classes: lista(this.api.listClasses(jogoId, undefined, ctx)),
      vantagens: lista(this.api.listVantagens(jogoId, undefined, ctx)),
      categoriasVantagem: lista(this.api.listCategoriasVantagem(jogoId, ctx)),
      pontosVantagem: lista(this.api.listPontosVantagem(jogoId, ctx)),
      racas: lista(this.api.listRacas(jogoId, undefined, ctx)),
      dadosProspeccao: lista(this.api.listDadosProspeccao(jogoId, ctx)),
      presencas: lista(this.api.listPresencas(jogoId, undefined, ctx)),
      generos: lista(this.api.listGeneros(jogoId, undefined, ctx)),
      indoles: lista(this.api.listIndoles(jogoId, undefined, ctx)),
      membrosCorpo: lista(this.api.listMembrosCorpo(jogoId, undefined, ctx)),
      bonus: lista(this.api.listBonus(jogoId, undefined, ctx)),
    }).pipe(
      map((regras) => {
        // Outra carga começou enquanto esta vinha: ela não vale mais.
        if (carga !== this.ultima) return;

        const erro = falhou ? 'Não foi possível carregar todas as regras do jogo.' : null;
        this.store.aplicarRegras(regras, erro);
        if (erro) this.toast.error(erro);
      }),
      finalize(() => {
        if (carga !== this.ultima) return;
        this.emAndamento = null;
        // Quem pediu saiu antes da resposta.
        if (this.store.loading()) this.store.setLoading(false);
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    this.emAndamento = { jogoId, pedido };
    return pedido;
  }
}
