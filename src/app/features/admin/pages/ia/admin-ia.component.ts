import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { CardModule } from 'primeng/card';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { EstadoIa } from '@core/models/ia.model';
import { IaApiService } from '@core/services/api/ia-api.service';
import { CopiavelComponent } from '@features/ia/copiavel.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';

/** Interruptor geral das conexões de IA. */
@Component({
  selector: 'app-admin-ia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CardModule, SkeletonModule, ToggleSwitchModule, CopiavelComponent, EmptyStateComponent],
  template: `
    <div class="p-3 md:p-4">
      <h1 class="text-2xl md:text-3xl font-bold mt-0 mb-3">Conexões de IA</h1>

      @if (carregando()) {
        <p-skeleton height="8rem" />
      } @else if (estado(); as atual) {
        <div class="grid">
          <div class="col-12 lg:col-6">
            <p-card>
              <label for="ia-ligada" class="flex align-items-center gap-3 cursor-pointer" style="min-height: 44px">
                <span class="flex-1 text-2xl font-semibold">{{ atual.ligada ? 'Ligadas' : 'Desligadas' }}</span>
                <p-toggleswitch inputId="ia-ligada" ariaLabel="Conexões de IA" [ngModel]="marcado()" (ngModelChange)="mudar($event)"
                  [disabled]="gravando()" />
              </label>
              <p class="mb-0">Desligar bloqueia todas as IAs na hora.</p>
              <p class="mt-2 mb-0 text-sm text-color-secondary">Nenhuma conexão é apagada: ao ligar de novo, as que ainda valem voltam.</p>
            </p-card>
          </div>
          <div class="col-12 lg:col-6">
            <p-card>
              <h2 class="text-2xl font-semibold mt-0 mb-3">Endereço para as IAs</h2>
              <app-copiavel [texto]="atual.enderecoMcp" rotulo="endereço" />
              <p class="mt-2 mb-0 text-sm text-color-secondary">Cada Mestre conecta a IA dele em “IAs conectadas”, no menu da conta.</p>
            </p-card>
          </div>
        </div>
      } @else {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar o interruptor"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      }
    </div>
  `,
})
export class AdminIaComponent {
  private readonly api = inject(IaApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly carregando = signal(true);
  protected readonly gravando = signal(false);
  protected readonly estado = signal<EstadoIa | null>(null);
  /** Acompanha o toque; volta ao que vale no servidor se ele recusar. */
  protected readonly marcado = signal(false);

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.api.verInterruptor().pipe(
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({ next: (e) => this.recebeu(e), error: () => this.estado.set(null) });
  }

  protected mudar(ligada: boolean): void {
    if (this.gravando()) return;
    this.marcado.set(ligada);
    this.gravando.set(true);
    this.api.ligar(ligada).pipe(
      finalize(() => this.gravando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (e) => this.recebeu(e),
      error: () => this.marcado.set(!!this.estado()?.ligada), // o aviso já saiu pelo interceptor
    });
  }

  private recebeu(estado: EstadoIa): void {
    this.estado.set(estado);
    this.marcado.set(estado.ligada);
  }
}
