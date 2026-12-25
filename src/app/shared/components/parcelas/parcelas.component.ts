import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Parcela } from './parcelas';
import { menos } from '@shared/sinal-de-menos';

export const comSinal = (n: number) => (n > 0 ? `+${n}` : menos(n));

/** A soma de um total, parcela por parcela. */
@Component({
  selector: 'app-parcelas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (parcelas(); as lista) {
      <dl class="m-0">
        @for (p of lista; track $index) {
          <div class="flex justify-content-between gap-3 py-2 border-bottom-1 surface-border">
            <dt class="min-w-0">
              {{ p.rotulo }}
              @if (p.conta) {
                <small class="block text-color-secondary">{{ p.conta }}</small>
              }
            </dt>
            <dd class="m-0 font-semibold white-space-nowrap" [style.color]="p.valor < 0 ? 'var(--app-perda)' : null">
              {{ sinal(p.valor) }}
            </dd>
          </div>
        }
        <div class="flex justify-content-between gap-3 py-2 text-xl font-semibold">
          <dt>Total</dt>
          <dd class="m-0">{{ total() }}</dd>
        </div>
      </dl>
    } @else {
      <p class="m-0">Sem detalhes desta conta. Total: {{ total() }}.</p>
    }
  `,
})
export class ParcelasComponent {
  readonly parcelas = input.required<Parcela[] | null>();
  readonly total = input.required<number>();
  protected readonly sinal = comSinal;
}
