import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { menos } from '@shared/sinal-de-menos';

/** O total para cada número do dado. As casas só mostram. */
@Component({
  selector: 'app-tabela-do-dado',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="mt-0 mb-2 text-sm text-color-secondary">Ache o número do d{{ faces() }}. O total está embaixo.</p>
    <ul class="list-none p-0 m-0">
      @for (casa of casas(); track casa.dado) {
        <li class="text-center border-round overflow-hidden">
          <span class="dado block text-sm" aria-hidden="true">{{ casa.dado }}</span>
          <span class="block text-3xl font-semibold" aria-hidden="true">{{ casa.total }}</span>
          <span class="p-hidden-accessible">Dado {{ casa.dado }}, total {{ casa.total }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    ul { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
    li { border: 1px solid var(--p-content-border-color); }
    .dado { background: var(--app-apoio); }
  `,
})
export class TabelaDoDadoComponent {
  readonly bonus = input.required<number>();
  readonly faces = input.required<number>();

  protected readonly casas = computed(() =>
    Array.from({ length: this.faces() }, (_, i) => ({ dado: i + 1, total: menos(i + 1 + this.bonus()) })));
}
