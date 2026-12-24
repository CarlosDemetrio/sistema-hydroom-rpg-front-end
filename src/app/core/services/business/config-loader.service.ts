import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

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

  /**
   * Nunca termina em erro: a lista que falhar fica como estava, e `store.error` avisa.
   */
  carregar(jogoId: number): Observable<void> {
    return defer(() => {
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

      return forkJoin({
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
          // Trocaram de jogo enquanto a resposta vinha: ela não vale mais.
          if (this.store.jogoId() !== jogoId) return;

          const erro = falhou ? 'Não foi possível carregar todas as regras do jogo.' : null;
          this.store.aplicarRegras(regras, erro);
          if (erro) this.toast.error(erro);
        }),
      );
    });
  }
}
