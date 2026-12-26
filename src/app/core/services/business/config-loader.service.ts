import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';

/**
 * Único ponto que carrega as regras de um jogo para o ConfigStore.
 * Quem precisa de níveis, membros do corpo, aptidões etc. chama `carregar` e lê o store.
 */
@Injectable({ providedIn: 'root' })
export class ConfigLoaderService {
  private regras = inject(RegrasJogoService);

  /** Com as regras guardadas no aparelho responde na hora e confere depois. Nunca termina em erro. */
  carregar(jogoId: number): Observable<void> {
    return this.regras.carregar(jogoId);
  }

  /** Telas de configuração: o pacote guardado entra já e é conferido. */
  preparar(jogoId: number): Observable<void> {
    return this.regras.preparar(jogoId);
  }

  /** Começa a buscar antes de confirmar o jogo; `carregar` aproveita. */
  adiantar(jogoId: number): void {
    this.regras.adiantar(jogoId);
  }

  descartarAdiantado(): void {
    this.regras.descartarAdiantado();
  }

  /** Para depois de uma mudança de regra: só termina com a resposta do servidor. */
  recarregar(jogoId: number): Observable<void> {
    return this.regras.aposMudanca(jogoId);
  }
}
