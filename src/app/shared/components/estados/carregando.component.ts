import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';

/** Carregando, com a forma do que vem: linhas de uma lista ou os cartões da ficha. */
@Component({
  selector: 'app-carregando',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonModule],
  host: { class: 'block', 'aria-busy': 'true', '[attr.aria-label]': 'rotulo()' },
  template: `
    @if (forma() === 'lista') {
      @for (linha of [1, 2, 3, 4]; track linha) {
        <div class="flex align-items-center gap-3 py-3 border-bottom-1 surface-border">
          <p-skeleton shape="circle" size="3rem" />
          <div class="flex-1 flex flex-column gap-2">
            <p-skeleton width="55%" height="1.25rem" />
            <p-skeleton width="80%" height="1rem" />
          </div>
        </div>
      }
    } @else {
      <div class="flex flex-column gap-3">
        @for (cartao of [1, 2]; track cartao) {
          <div class="flex flex-column gap-3">
            <p-skeleton width="30%" height="1.75rem" />
            <p-skeleton height="2.5rem" />
            <div class="flex gap-2">
              @for (numero of [1, 2, 3, 4]; track numero) {
                <p-skeleton class="flex-1" height="3rem" />
              }
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class CarregandoComponent {
  readonly forma = input<'lista' | 'ficha'>('lista');
  readonly rotulo = input('Carregando');
}
