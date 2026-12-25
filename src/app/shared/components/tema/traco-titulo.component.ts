import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { desenhos } from './desenhos';

/** Traço sob o título de seção. Não usar em tabela, diálogo nem configuração. */
@Component({
  selector: 'app-traco-titulo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg [attr.viewBox]="caixa()" preserveAspectRatio="xMinYMid slice" width="100%" height="14" [innerHTML]="miolo()"></svg>
  `,
  styles: [`
    :host { display: block; height: 14px; }
    svg { display: block; }
  `],
})
export class TracoTituloComponent {
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly caixa = computed(() => `0 0 ${desenhos().traco.largura} 14`);
  // texto fixo do pacote, nunca vem de fora
  protected readonly miolo = computed(() => this.sanitizer.bypassSecurityTrustHtml(desenhos().traco.svg));
}
