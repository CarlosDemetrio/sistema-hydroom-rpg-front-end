import { Injectable, Injector, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { DadosRegras, comGuardado } from '@core/services/regras/regras-jogo.service';

/**
 * Classe abstrata base para todos os Business Services de configuração.
 *
 * Cada service específico estende esta classe e:
 * - Define o tipo genérico T
 * - Implementa os métodos abstratos que delegam para ConfigApiService
 */
@Injectable()
export abstract class BaseConfigService<T extends { id?: number; jogoId?: number }> {
  protected currentGameService = inject(CurrentGameService);
  protected configApi = inject(ConfigApiService);
  protected injetor = inject(Injector);

  /** Nome da lista no pacote de regras; sem ele, só a rota. */
  protected readonly noPacote?: keyof DadosRegras;

  currentGameId = this.currentGameService.currentGameId;
  hasCurrentGame = this.currentGameService.hasCurrentGame;
  currentGame = this.currentGameService.currentGame;

  protected abstract getEndpointName(): string;
  protected abstract getApiListMethod(): (jogoId: number) => Observable<T[]>;
  protected abstract getApiCreateMethod(): (data: any) => Observable<T>;
  protected abstract getApiUpdateMethod(): (id: number, data: any) => Observable<T>;
  protected abstract getApiDeleteMethod(): (id: number) => Observable<void>;

  protected ensureGameSelected(): number {
    const jogoId = this.currentGameId();
    if (!jogoId) {
      throw new Error(
        `Nenhum jogo selecionado. Selecione um jogo no cabeçalho para gerenciar ${this.getEndpointName()}.`
      );
    }
    return jogoId;
  }

  /** Com o pacote guardado, emite duas vezes: o do aparelho e o conferido com o servidor. */
  loadItems(): Observable<T[]> {
    const jogoId = this.ensureGameSelected();
    const conferido = this.getApiListMethod()(jogoId);
    return this.noPacote ? comGuardado(this.injetor, jogoId, this.noPacote, conferido) : conferido;
  }

  createItem(data: Record<string, unknown>): Observable<T> {
    const jogoId = this.ensureGameSelected();
    const dataWithJogoId = { ...data, jogoId };
    return this.getApiCreateMethod()(dataWithJogoId);
  }

  updateItem(id: number, data: Record<string, unknown>): Observable<T> {
    return this.getApiUpdateMethod()(id, data);
  }

  deleteItem(id: number): Observable<void> {
    return this.getApiDeleteMethod()(id);
  }
}
