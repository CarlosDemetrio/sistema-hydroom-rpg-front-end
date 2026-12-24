import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { DESENHOS } from './desenhos';

/** Vida ou essência em dez escamas, sempre com o número escrito. */
@Component({
  selector: 'app-medidor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'meter',
    'aria-valuemin': '0',
    '[attr.aria-valuemax]': 'maximo()',
    '[attr.aria-valuenow]': 'valor()',
    '[attr.aria-label]': 'rotulo()',
    '[style.--medidor-cor]': '"var(--app-" + (tipo() === "vida" ? "vida" : "essencia") + ")"',
  },
  template: `
    <div class="flex justify-content-between gap-2">
      <span>{{ rotulo() }}</span>
      <strong>{{ valor() }} / {{ maximo() }}</strong>
    </div>
    <svg viewBox="0 0 200 22" width="100%" aria-hidden="true">
      @for (marca of marcas(); track $index) {
        <path [attr.d]="marca.d" [class.cheia]="marca.cheia" />
      }
    </svg>
  `,
  styles: [`
    :host { display: block; }
    svg { display: block; }
    path { fill: var(--p-content-border-color); }
    path.cheia { fill: var(--medidor-cor); }
  `],
})
export class MedidorComponent {
  readonly tipo = input<'vida' | 'essencia'>('vida');
  readonly rotulo = input('Vida');
  readonly valor = input(0);
  readonly maximo = input(0);

  protected readonly marcas = computed(() => {
    const cheias = this.maximo() > 0 ? Math.round((this.valor() / this.maximo()) * 10) : 0;
    return Array.from({ length: 10 }, (_, i) => ({ d: DESENHOS.marca(i), cheia: i < cheias }));
  });
}
