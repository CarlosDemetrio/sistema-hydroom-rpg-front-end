import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ContextService } from '@core/services/context.service';
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { HeaderComponent } from '@shared/layout/header.component';

/**
 * AdminLayoutComponent — Layout para área administrativa.
 *
 * Exibe o header padrão da aplicação mais a faixa verde de identificação
 * que deixa claro ao usuário que está no painel de administração.
 */
@Component({
  selector: 'app-admin-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VoltarDaTelaDirective, RouterOutlet, ButtonModule, HeaderComponent],
  template: `
    <div class="surface-ground" style="min-height: 100dvh">
      <!-- A administração tem uma tela só: não há menu para abrir. -->
      <app-header [mostrarMenu]="false"></app-header>

      <div
        class="faixa-admin w-full px-4 py-2 flex align-items-center gap-2"
        role="banner"
        aria-label="Área de administração"
      >
        <i class="pi pi-shield text-sm" aria-hidden="true"></i>
        <span class="text-sm font-semibold">Painel de Administração</span>
        <!-- Única saída no celular, onde não há menu nem botão de início -->
        <p-button
          class="ml-auto flex-shrink-0"
          appVoltarDaTela
          icon="pi pi-arrow-left"
          [label]="contexto.temJogoParaVoltar() ? 'Voltar ao jogo' : 'Ver jogos'"
          [text]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="contexto.voltarAoJogo()"
        ></p-button>
      </div>

      <main class="p-4">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    /* Faixa verde, como a do topo: tokens do botão de texto, sem repintar o PrimeNG */
    .faixa-admin {
      background: var(--app-faixa);
      color: var(--app-faixa-texto);
      --p-button-text-primary-color: var(--app-faixa-texto);
      --p-button-text-primary-hover-background: rgb(255 255 255 / .1);
      --p-button-text-primary-active-background: rgb(255 255 255 / .16);
      --p-button-primary-focus-ring-color: var(--app-traco);
    }
  `],
})
export class AdminLayoutComponent {
  protected readonly contexto = inject(ContextService);
}
