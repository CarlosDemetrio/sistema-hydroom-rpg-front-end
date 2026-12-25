import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';

/** Mostrada pelo authGuard quando o servidor falha ao dizer quem está conectado. */
@Component({
  selector: 'app-indisponivel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <main
      class="flex flex-column align-items-center justify-content-center text-center gap-3 p-4 surface-ground"
      style="min-height: 100dvh"
    >
      <i class="pi pi-exclamation-circle text-6xl text-primary" aria-hidden="true"></i>
      <h1 class="text-2xl font-bold m-0 text-color">Não foi possível carregar seus dados</h1>
      <p class="text-color-secondary m-0 max-w-30rem">
        O servidor não respondeu como esperado. Você continua conectado: tente de novo em instantes.
      </p>
      <p-button
        label="Tentar de novo"
        icon="pi pi-refresh"
        [loading]="tentando()"
        [style]="{ minHeight: '44px' }"
        (onClick)="tentar()"
      />
    </main>
  `,
})
export class IndisponivelComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly tentando = signal(false);

  protected async tentar(): Promise<void> {
    this.tentando.set(true);
    await this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('destino') ?? '/dashboard');
    this.tentando.set(false);
  }
}
