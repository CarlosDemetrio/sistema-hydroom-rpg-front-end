import { Injectable } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import {
  ItemConfigResumo,
  ItemConfigResponse,
  CreateItemConfigDto,
  UpdateItemConfigDto,
} from '@core/models/item-config.model';
import { BaseConfigService } from './base-config.service';
import { peloPacote } from '@core/services/regras/regras-jogo.service';

/**
 * Business Service para Itens de Configuração.
 * Gerencia o catálogo de itens disponíveis no jogo.
 * Endpoint: /api/v1/configuracoes/itens
 *
 * loadItems traz o catálogo inteiro (filtros são locais): do pacote de regras ou, sem ele,
 * página por página.
 * Para paginação server-side, usar configApi.listItens() diretamente.
 */
@Injectable({ providedIn: 'root' })
export class ItemConfigService extends BaseConfigService<ItemConfigResumo> {
  protected override readonly noPacote = 'itens';

  protected getEndpointName(): string {
    return 'Itens';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<ItemConfigResumo[]> {
    const pagina = (jogoId: number, numero: number) => this.configApi.listItens(jogoId, numero, 200);
    const todas = (jogoId: number) =>
      pagina(jogoId, 0).pipe(
        switchMap((primeira) => {
          const restantes = Array.from({ length: Math.max(0, primeira.totalPages - 1) }, (_, i) =>
            pagina(jogoId, i + 1),
          );
          return restantes.length ? forkJoin(restantes).pipe(map((r) => [primeira, ...r])) : of([primeira]);
        }),
        map((paginas) => paginas.flatMap((p) => p.content)),
      );
    return (jogoId) => peloPacote(this.injetor, jogoId, 'itens', () => todas(jogoId));
  }

  protected getApiCreateMethod(): (data: CreateItemConfigDto) => Observable<ItemConfigResumo> {
    return (data) => this.configApi.createItem(data) as Observable<ItemConfigResumo>;
  }

  protected getApiUpdateMethod(): (id: number, data: UpdateItemConfigDto) => Observable<ItemConfigResumo> {
    return (id, data) => this.configApi.updateItem(id, data) as Observable<ItemConfigResumo>;
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteItem(id);
  }

  /** A lista não traz tudo o que o formulário grava */
  protected override buscarAtual(id: number): Observable<ItemConfigResponse> {
    return this.getItem(id);
  }

  /** Busca item completo (com efeitos e requisitos) */
  getItem(id: number): Observable<ItemConfigResponse> {
    return this.configApi.getItem(id);
  }
}
