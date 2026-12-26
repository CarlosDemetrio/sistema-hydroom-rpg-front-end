import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';

import { CurrentGameService } from '@core/services/current-game.service';

/** A ficha para preencher à caneta: o modelo, igual para todos, e a do jogo atual, com os nomes dele. */
@Component({
  selector: 'app-baixar-ficha-vazia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <div class="flex flex-wrap gap-2">
      <p-button label="Baixar ficha vazia" icon="pi pi-file" severity="secondary" [outlined]="true" (onClick)="baixar(['/fichas/vazia'])" />
      @if (jogo.currentGameId(); as id) {
        <p-button label="Ficha vazia do jogo" icon="pi pi-file-edit" severity="secondary" [outlined]="true"
          (onClick)="baixar(['/jogos', id, 'ficha-vazia'])" />
      }
    </div>
  `,
})
export class BaixarFichaVaziaComponent {
  private readonly router = inject(Router);
  protected readonly jogo = inject(CurrentGameService);

  /** A folha abre já pedindo a impressão, que é onde se salva em PDF */
  protected baixar(caminho: (string | number)[]): void {
    this.router.navigate(caminho, { state: { imprimir: true } });
  }
}
