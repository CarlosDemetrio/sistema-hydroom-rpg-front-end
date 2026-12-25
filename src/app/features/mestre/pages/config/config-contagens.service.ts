import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { EMPTY, Observable, catchError, filter, map, merge, switchMap } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { TELAS_CONFIG, type ItemConfig } from './config-telas';

/**
 * Quantidade por tela do jogo atual. O layout das configurações fornece a sua: as buscas
 * acontecem uma vez por entrada, e não a cada vez que o menu nasce.
 */
@Injectable({ providedIn: 'root' })
export class ContagensConfig {
  private readonly api = inject(ConfigApiService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);

  private readonly valores = signal<Partial<Record<string, number>>>({});
  /** Sem valor enquanto não chegou ou se a busca falhou. */
  readonly porTela = this.valores.asReadonly();

  constructor() {
    toObservable(this.currentGameService.currentGameId).pipe(
      switchMap(jogoId => {
        this.valores.set({});
        return jogoId === null ? EMPTY : merge(...TELAS_CONFIG.map(item => this.contar(item, jogoId)));
      }),
      takeUntilDestroyed(),
    ).subscribe();

    // As telas avisam "salvo" ou "excluído" por toast de sucesso: é a hora de recontar a aberta.
    inject(MessageService).messageObserver.pipe(
      filter(m => [m].flat().some(aviso => aviso.severity === 'success')),
      switchMap(() => {
        const aberta = this.router.url.split(/[?#]/)[0].split('/').pop();
        const item = TELAS_CONFIG.find(i => i.rota === aberta);
        const jogoId = this.currentGameService.currentGameId();
        return item && jogoId !== null ? this.contar(item, jogoId) : EMPTY;
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }

  /** Falha em uma contagem só deixa aquele item sem número. */
  private contar(item: ItemConfig, jogoId: number): Observable<unknown> {
    if (!item.contar) return EMPTY;
    return item.contar(this.api, jogoId).pipe(
      map(total => this.valores.update(c => ({ ...c, [item.rota]: total }))),
      catchError(() => EMPTY),
    );
  }
}
