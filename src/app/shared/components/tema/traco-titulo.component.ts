import { ChangeDetectionStrategy, Component } from '@angular/core';

import { DESENHOS } from './desenhos';

/** Traço sob o título de seção. Não usar em tabela, diálogo nem configuração. */
@Component({
  selector: 'app-traco-titulo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 400 14" preserveAspectRatio="xMinYMid slice" width="100%" height="14">
      <path [attr.d]="desenho" />
    </svg>
  `,
  styles: [`
    :host { display: block; height: 14px; }
    svg { display: block; }
    path { fill: none; stroke: var(--app-ornamento); stroke-width: 1.5px; }
  `],
})
export class TracoTituloComponent {
  protected readonly desenho = DESENHOS.traco;
}
