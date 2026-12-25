import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ProgressSpinnerModule } from '@openng/optimus-ui/progressspinner';
import { ServidorService } from '@core/services/servidor.service';

/**
 * Antes da primeira tela é o conteúdo da página. Depois vira uma pílula solta acima das barras de
 * baixo: não empurra nada, e o toque passa por ela.
 */
@Component({
  selector: 'app-aviso-acordando',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, ProgressSpinnerModule],
  template: `
    <div role="status">
      @if (servidor.acordando()) {
        @if (navegou()) {
          <div
            class="fixed flex align-items-center gap-2 px-3 py-2 surface-card text-color border-1 surface-border shadow-4"
            style="left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 16px);
              bottom: calc(var(--barra-abas-altura, 0px) + var(--barra-acoes-altura, 0px) + env(safe-area-inset-bottom) + 8px);
              border-radius: 999px; z-index: 10000; pointer-events: none"
          >
            <p-progressSpinner [style]="{ width: '20px', height: '20px' }" ariaLabel="Carregando" />
            <p class="m-0 text-sm">O servidor está demorando para responder.</p>
          </div>
        } @else {
          <div
            class="flex flex-column align-items-center justify-content-center gap-3 p-3 min-h-screen surface-ground text-color text-center"
            style="pointer-events: none; padding-top: max(1rem, env(safe-area-inset-top))"
          >
            <p-progressSpinner [style]="{ width: '48px', height: '48px' }" ariaLabel="Carregando" />
            <p class="m-0">O servidor está demorando para responder.</p>
            @if (demorou()) {
              <div style="pointer-events: auto">
                <p-button label="Tentar novamente" [style]="{ minHeight: '44px' }" (onClick)="recarregar()" />
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class AvisoAcordandoComponent {
  private readonly documento = inject(DOCUMENT);
  /** 15 s desde o pedido: o aviso só aparece depois dos 2 primeiros. */
  protected readonly demorou = signal(false);

  constructor() {
    effect((aoSair) => {
      if (!this.servidor.acordando()) return this.demorou.set(false);
      const espera = setTimeout(() => this.demorou.set(true), 13_000);
      aoSair(() => clearTimeout(espera));
    });
  }

  protected recarregar(): void {
    this.documento.location.reload();
  }

  protected readonly servidor = inject(ServidorService);
  private readonly router = inject(Router);

  protected readonly navegou = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => true)),
    { initialValue: this.router.navigated },
  );
}
