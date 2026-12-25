import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { EMPTY, fromEvent } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { voltarAoJogo } from './voltar-ao-jogo';

/**
 * Página inicial das configurações no celular: a volta, o jogo e a lista das telas.
 * No computador o menu já está ao lado, e a entrada é Regras do jogo.
 */
@Component({
  selector: 'app-config-inicio',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, VoltarDaTelaDirective, ConfigSidebarComponent],
  template: `
    @if (!telaLarga()) {
      <p-button appVoltarDaTela label="Voltar ao jogo" icon="pi pi-arrow-left" severity="secondary"
        [text]="true" [style]="{ minHeight: '44px' }" (onClick)="voltar()" />
      <h1 class="text-3xl md:text-4xl font-semibold m-0 px-2 pt-2">Configurações</h1>
      <p class="font-semibold m-0 px-2 pb-2">{{ nomeDoJogo() }}</p>
      <app-config-sidebar />
    }
  `,
})
export class ConfigInicioComponent {
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);

  private readonly consulta = globalThis.matchMedia?.('(min-width: 992px)');
  protected readonly telaLarga = signal(this.consulta?.matches ?? true);
  protected readonly nomeDoJogo = computed(() => this.currentGameService.currentGame()?.nome ?? '');

  constructor() {
    if (this.telaLarga()) this.irParaRegras();
    (this.consulta ? fromEvent<MediaQueryListEvent>(this.consulta, 'change') : EMPTY)
      .pipe(takeUntilDestroyed())
      .subscribe(e => {
        this.telaLarga.set(e.matches);
        if (e.matches) this.irParaRegras();
      });
  }

  protected voltar(): void {
    voltarAoJogo(this.router, this.currentGameService.currentGameId());
  }

  private irParaRegras(): void {
    this.router.navigate(['/mestre/config/regras'], { replaceUrl: true });
  }
}
