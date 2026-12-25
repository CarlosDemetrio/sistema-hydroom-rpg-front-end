import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { desenhos } from './desenhos';
import { ICONES } from './icones';

/**
 * Emblema de atributo, raça, classe ou personagem: ícone achado pela sigla ou pelo nome,
 * foto quando houver, ou a primeira letra. Funciona com qualquer jogo, sem cadastro.
 */
@Component({
  selector: 'app-emblema',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.width.px]': 'tamanho()', '[style.height.px]': 'tamanho()' },
  template: `
    <svg viewBox="0 0 64 64" width="100%" height="100%">
      <path class="forma" [attr.d]="forma()" />
      @if (foto() && !falhou()) {
        <clipPath [attr.id]="recorte"><path [attr.d]="forma()" /></clipPath>
        <image [attr.href]="foto()" width="64" height="64" preserveAspectRatio="xMidYMid slice"
          [attr.clip-path]="'url(#' + recorte + ')'" (error)="falhou.set(true)" />
      } @else if (letra(); as sinal) {
        <text x="32" y="33" text-anchor="middle" dominant-baseline="middle">{{ sinal }}</text>
      } @else if (icone(); as desenho) {
        <svg class="icone" x="14" y="12" width="36" height="36" viewBox="0 0 512 512" [innerHTML]="desenho"></svg>
      } @else {
        <text x="32" y="33" text-anchor="middle" dominant-baseline="middle">{{ inicial() }}</text>
      }
    </svg>
  `,
  styles: [`
    :host { display: inline-block; flex: 0 0 auto; color: var(--app-faixa-texto); }
    .forma { fill: var(--emblema-fundo, var(--app-emblema)); }
    text { fill: currentColor; font: var(--app-peso-titulo, 700) 30px var(--app-fonte-titulo, serif); }
  `],
})
export class EmblemaComponent {
  private static proximo = 0;
  private readonly sanitizer = inject(DomSanitizer);

  /** Sigla (FOR) ou chave do pacote (raca, classe, vida, ess). */
  readonly chave = input('');
  readonly nome = input('');
  readonly foto = input<string | null>(null);
  readonly tamanho = input(40);

  protected readonly falhou = linkedSignal(() => (this.foto(), false));
  protected readonly forma = computed(() => desenhos().forma);
  protected readonly letra = computed(() => desenhos().letra?.(this.nome() || this.chave()) ?? null);
  protected readonly recorte = `emblema-${EmblemaComponent.proximo++}`;
  protected readonly inicial = computed(() => (this.nome() || this.chave()).trim().charAt(0).toUpperCase());
  protected readonly icone = computed(() => {
    const svg = ICONES[this.chave()] ?? ICONES[this.nome()];
    // texto fixo do pacote, nunca vem de fora
    return svg ? this.sanitizer.bypassSecurityTrustHtml(svg) : null;
  });
}
