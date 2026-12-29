import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';

import { CurrentGameService } from '@core/services/current-game.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** A ficha para preencher à caneta: o modelo, igual para todos, e a do jogo atual, com os nomes dele. */
@Component({
  selector: 'app-baixar-ficha-vazia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonModule, MenuModule],
  template: `
    <p-button label="Ficha vazia para imprimir" icon="pi pi-file" severity="secondary" [outlined]="true"
      (onClick)="jogo.currentGameId() ? menu.toggle($event) : modelo()" />
    <p-menu #menu [popup]="true" appendTo="body" [model]="opcoes()" />
  `,
})
export class BaixarFichaVaziaComponent {
  private readonly router = inject(Router);
  protected readonly jogo = inject(CurrentGameService);

  protected readonly opcoes = computed<MenuItem[]>(() => [
    { label: 'Deste jogo, com os nomes dele', icon: 'pi pi-file-edit', command: () => this.baixar(['/jogos', this.jogo.currentGameId()!, 'ficha-vazia']) },
    { label: 'Modelo em branco, para qualquer jogo', icon: 'pi pi-file', command: () => this.modelo() },
  ]);

  protected modelo(): void {
    this.baixar(['/fichas/vazia']);
  }

  /** A folha abre já pedindo a impressão, que é onde se salva em PDF */
  protected baixar(caminho: (string | number)[]): void {
    this.router.navigate(caminho, { state: { imprimir: true } });
  }
}
