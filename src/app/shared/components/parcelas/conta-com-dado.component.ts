import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

import { DadoDaFicha } from './dado-da-ficha';
import { Parcela } from './parcelas';
import { ParcelasComponent, comSinal } from './parcelas.component';
import { TabelaDoDadoComponent } from './tabela-do-dado.component';

export interface ContaAberta {
  nome: string;
  total: number;
  parcelas: Parcela[] | null;
}

interface Lido {
  quem: string;
  total: number;
}

/** O miolo da gaveta: a tabela do dado e de onde vem o número. */
@Component({
  selector: 'app-conta-com-dado',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ParcelasComponent, TabelaDoDadoComponent],
  template: `
    @if (dado()) {
      <p class="m-0" role="status">{{ aviso() }}</p>
    }
    @if (de(); as dono) {
      <p class="mt-0 mb-2 text-sm text-color-secondary">{{ dono }}</p>
    }
    @if (dado(); as faces) {
      <app-tabela-do-dado [bonus]="conta().total" [faces]="faces" [daFicha]="daFicha()" [chave]="quem()" />
      <h3 class="mt-4 mb-2 text-xl font-semibold">De onde vem o {{ sinal(conta().total) }}</h3>
    }
    <app-parcelas [parcelas]="conta().parcelas" [total]="conta().total" />
  `,
})
export class ContaComDadoComponent {
  readonly conta = input.required<ContaAberta>();
  readonly dado = input<number | null>(null);
  readonly de = input<string | null>(null);
  readonly daFicha = input<DadoDaFicha | null>(null);
  protected readonly sinal = comSinal;
  protected readonly quem = computed(() => JSON.stringify([this.de(), this.conta().nome]));

  /** Só o mesmo número da mesma pessoa "muda"; abrir outro começa do zero */
  protected readonly aviso = linkedSignal<Lido, string>({
    source: () => ({ quem: this.quem(), total: this.conta().total }),
    computation: (agora, antes) => {
      if (antes?.source.quem !== agora.quem) return '';
      if (antes.source.total === agora.total) return antes.value;
      return `Mudou agora: era ${comSinal(antes.source.total)}, ficou ${comSinal(agora.total)}.`;
    },
  });
}
