import { ChangeDetectionStrategy, Component } from '@angular/core';

import { DESENHOS } from './desenhos';

/** Beira de escamas, sob a faixa do personagem. Sem texto por cima. */
@Component({
  selector: 'app-beira',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg height="18" width="100%">
      <pattern [attr.id]="id" width="26" height="18" patternUnits="userSpaceOnUse">
        <path [attr.d]="desenho" />
      </pattern>
      <rect width="100%" height="18" [attr.fill]="'url(#' + id + ')'" />
    </svg>
  `,
  styles: [`
    :host { display: block; height: 18px; }
    svg { display: block; }
    path { fill: var(--app-faixa); stroke: var(--app-traco); stroke-width: 1.5px; }
  `],
})
export class BeiraComponent {
  private static proximo = 0;
  protected readonly desenho = DESENHOS.beira;
  protected readonly id = `beira-${BeiraComponent.proximo++}`;
}
