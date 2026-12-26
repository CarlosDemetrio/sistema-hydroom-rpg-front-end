import { ChangeDetectionStrategy, Component, Input, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';

import { InfluenciaApiService, PainelInfluencia } from '@core/services/api/influencia-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Na tela da mesa: um toque mostra o nível de cada um. Lê só quando aberto. */
@Component({
  selector: 'app-influencia-na-mesa',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, RouterLink, ButtonModule, DialogModule, SkeletonModule],
  template: `
    @if (partes.ligada('INFLUENCIA', jogoId)) {
      <p-button label="Influência" icon="pi pi-globe" severity="secondary" [text]="true"
        [style]="{ 'min-height': '44px' }" (onClick)="abrir()" />
      <p-dialog [visible]="aberto()" (visibleChange)="aberto.set($event)" [modal]="true" [draggable]="false"
        [resizable]="false" [style]="{ width: '28rem' }" header="Influência">
        @if (erro()) {
          <p role="alert" class="mt-0">Não foi possível carregar.</p>
          <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="abrir()" />
        } @else if (painel(); as p) {
          <ul class="list-none p-0 m-0">
            @for (x of p.personagens; track x.fichaId) {
              <li class="flex align-items-center gap-3 py-2 border-bottom-1 surface-border">
                <span class="flex-1 min-w-0">
                  <span class="block font-semibold" style="overflow-wrap: anywhere">{{ x.nome }}</span>
                  <span class="block text-sm text-color-secondary">{{ x.faixa }}: {{ x.significado }}</span>
                </span>
                <span class="text-3xl font-bold" [attr.aria-label]="'Nível ' + x.nivel">{{ x.nivel }}</span>
              </li>
            } @empty {
              <li>Nenhum personagem em jogo.</li>
            }
          </ul>
        } @else {
          <p-skeleton height="4rem" />
        }
        <ng-template #footer>
          <a pButton severity="secondary" [text]="true" routerLink="/mestre/influencia">Abrir Influência</a>
        </ng-template>
      </p-dialog>
    }
  `,
})
export class InfluenciaNaMesaComponent {
  @Input({ required: true }) jogoId!: number;

  private readonly api = inject(InfluenciaApiService);
  protected readonly partes = inject(PartesJogoService);
  protected readonly aberto = signal(false);
  protected readonly painel = signal<PainelInfluencia | null>(null);
  protected readonly erro = signal(false);

  protected abrir(): void {
    const jogoId = this.jogoId;
    this.aberto.set(true);
    this.erro.set(false);
    this.painel.set(null);
    this.api.painel(jogoId).subscribe({
      next: (painel) => jogoId === this.jogoId && this.painel.set(painel),
      error: () => jogoId === this.jogoId && this.erro.set(true),
    });
  }
}
