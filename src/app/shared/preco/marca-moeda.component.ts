import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** A moeda na cor do Mestre: redonda, para não se confundir com o quadrado da raridade. O nome vai sempre ao lado. */
@Component({
  selector: 'app-marca-moeda',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 50%; border: 1px solid var(--p-text-muted-color); }
  `,
  host: { '[style.background-color]': 'cor' },
  template: '',
})
export class MarcaMoedaComponent {
  // @Input simples: nos testes em JIT o input() não recebe o valor
  @Input() cor = '';
}
