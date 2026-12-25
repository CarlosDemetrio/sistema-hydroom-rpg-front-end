import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { desenhos } from './desenhos';

/** Beira desenhada do tema, sob a faixa. Sem texto por cima. */
@Component({
  selector: 'app-beira',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.height.px]': 'altura()' },
  template: `<svg width="100%" [attr.height]="altura()" [innerHTML]="miolo()"></svg>`,
  styles: [`
    :host { display: block; overflow: hidden; }
    svg { display: block; }
  `],
})
export class BeiraComponent {
  private static proximo = 0;
  private readonly sanitizer = inject(DomSanitizer);
  private readonly id = `beira-${BeiraComponent.proximo++}`;

  protected readonly altura = computed(() => desenhos().beira.altura);
  // texto fixo do pacote, nunca vem de fora
  protected readonly miolo = computed(() => this.sanitizer.bypassSecurityTrustHtml(desenhos().beira.svg(this.id)));
}
