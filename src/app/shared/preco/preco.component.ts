import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { MarcaMoedaComponent } from './marca-moeda.component';
import { partesDoPreco } from './preco-em-moedas';

const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/**
 * Um preço na tela, uma parte por moeda. Quebra entre moedas, nunca no meio de uma; as
 * ligações escondidas fazem dele uma frase para o leitor de tela. Em aviso, `precoEmMoedas`.
 */
@Component({
  selector: 'app-preco',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MarcaMoedaComponent],
  styles: `
    :host { color: var(--p-text-color); overflow-wrap: break-word; }
    .parte { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; margin-right: 7px; vertical-align: bottom; }
    .parte:last-child { margin-right: 0; }
    .numero { font-weight: 600; font-variant-numeric: tabular-nums; }
    .ligacao { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: pre; }
  `,
  template: `
    @for (parte of partes(); track $index; let i = $index, ultima = $last) {
      <span class="parte"
        >@if (parte.moeda) {<app-marca-moeda class="marca" aria-hidden="true" [cor]="parte.moeda.cor" />}<span
          ><span class="numero">{{ parte.numero }}</span
          >@if (parte.moeda) {&nbsp;{{ parte.nome }}}</span
        ></span
      >@if (!ultima) {<span class="ligacao">{{ i === partes().length - 2 ? ' e' : ',' }}</span>{{ ' ' }}}
    }
  `,
})
export class PrecoComponent {
  valor = input.required<number>();
  moedas = input<MoedaConfig[]>([]);

  protected readonly partes = computed(() => {
    const partes = partesDoPreco(this.valor(), this.moedas());
    if (!partes.length) partes.push({ quantidade: 0, moeda: this.menor() });
    return partes.map(({ quantidade, moeda }) => ({
      moeda,
      numero: NUMERO.format(quantidade),
      // Espaço que não quebra: a moeda desce inteira para a linha de baixo
      nome: moeda?.nome.replaceAll(' ', '\u00a0') ?? '',
    }));
  });

  private menor(): MoedaConfig | null {
    return this.moedas().filter((m) => !!m.valorBase).sort((a, b) => a.valorBase! - b.valorBase!)[0] ?? null;
  }
}
