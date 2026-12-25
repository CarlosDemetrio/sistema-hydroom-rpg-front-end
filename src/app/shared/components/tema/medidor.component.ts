import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { desenhos } from './desenhos';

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
    <svg [attr.viewBox]="caixa()" width="100%" aria-hidden="true">
      @if (marcas().length) {
        @for (marca of marcas(); track $index) {
          <path [attr.d]="marca.d" [class.cheia]="marca.cheia" />
        }
      } @else {
        <path class="trilho" d="M8 8h184" />
        @if (fracao() > 0) {
          <path class="barra" [attr.d]="'M8 8h' + 184 * fracao()" />
        }
      }
    </svg>
  `,
  styles: [`
    :host { display: block; }
    svg { display: block; }
    path { fill: var(--p-content-border-color); }
    path.cheia { fill: var(--medidor-cor); }
    .trilho, .barra { fill: none; stroke-width: 12px; stroke-linecap: round; }
    .trilho { stroke: var(--p-content-border-color); }
    .barra { stroke: var(--medidor-cor); }
  `],
})
export class MedidorComponent {
  readonly tipo = input<'vida' | 'essencia'>('vida');
  readonly rotulo = input('Vida');
  readonly valor = input(0);
  readonly maximo = input(0);

  protected readonly caixa = computed(() => `0 0 200 ${desenhos().medidor.altura}`);
  protected readonly fracao = computed(() =>
    this.maximo() > 0 ? Math.min(Math.max(this.valor() / this.maximo(), 0), 1) : 0);
  protected readonly marcas = computed(() => {
    const { marca } = desenhos().medidor;
    const cheias = Math.round(this.fracao() * 10);
    return marca ? Array.from({ length: 10 }, (_, i) => ({ d: marca(i), cheia: i < cheias })) : [];
  });
}
