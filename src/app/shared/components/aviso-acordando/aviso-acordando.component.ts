import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ServidorService } from '@core/services/servidor.service';

/**
 * Fica no fluxo da página, acima de tudo, e empurra o resto para baixo: assim não tampa o
 * cabeçalho, o X dos diálogos nem as barras fixas. Antes da primeira tela é o conteúdo dela.
 */
@Component({
  selector: 'app-aviso-acordando',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProgressSpinnerModule],
  template: `
    <div role="status">
      @if (servidor.acordando()) {
        <div
          class="flex align-items-center justify-content-center gap-3 p-3 surface-ground text-color"
          [class]="navegou() ? 'flex-row' : 'flex-column text-center min-h-screen'"
          style="pointer-events: none; padding-top: max(1rem, env(safe-area-inset-top))"
        >
          <p-progressSpinner
            [style]="navegou() ? { width: '24px', height: '24px' } : { width: '48px', height: '48px' }"
            ariaLabel="Carregando"
          />
          <p class="m-0">Acordando o servidor. Pode levar até um minuto.</p>
        </div>
      }
    </div>
  `,
})
export class AvisoAcordandoComponent {
  protected readonly servidor = inject(ServidorService);
  private readonly router = inject(Router);

  protected readonly navegou = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => true)),
    { initialValue: this.router.navigated },
  );
}
