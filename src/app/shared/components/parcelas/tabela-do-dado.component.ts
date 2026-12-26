import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonDirective } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';

import { menos } from '@shared/sinal-de-menos';
import { DadoDaFicha } from './dado-da-ficha';

/** O total para cada número do dado. As casas só mostram. */
@Component({
  selector: 'app-tabela-do-dado',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonDirective, InputNumberModule],
  template: `
    @if (!semFrase()) {
      <p class="mt-0 mb-2 text-sm text-color-secondary">Ache o número do d{{ faces() }}. O total está embaixo.</p>
    }
    @if (ascensao(); as a) {
      <div class="mb-2" role="group" [attr.aria-label]="'Quanto saiu no ' + a.nome + '?'">
        <label class="block mb-2 text-sm font-semibold" for="dado-da-ascensao">Quanto saiu no {{ a.nome }}?</label>
        @if (a.faces <= 12) {
          <div class="faces">
            @for (n of opcoes(); track n) {
              <button pButton type="button" [severity]="escolha() === n ? null : 'secondary'" [class.p-button-outlined]="escolha() !== n"
                class="justify-content-center px-0" style="height: 44px" [attr.aria-pressed]="escolha() === n"
                (click)="tocar(n)">{{ n }}</button>
            }
          </div>
        } @else {
          <p-inputnumber inputId="dado-da-ascensao" inputmode="numeric" [min]="1" [max]="a.faces"
            [ngModel]="escolha()" (ngModelChange)="digitar($event)" />
        }
        <p class="mt-2 mb-0 text-sm text-color-secondary" role="status">
          {{ escolha() === null ? 'Os totais ainda não têm o ' + a.nome + ' da ascensão.' : (escolha() === 1 ? 'Já com o ' : 'Já com os ') + escolha() + ' do ' + a.nome + '.' }}
        </p>
      </div>
    }
    <ul class="list-none p-0 m-0">
      @for (casa of casas(); track casa.dado) {
        <li class="text-center border-round overflow-hidden" [class.sorte]="casa.sorte" [class.marcada]="casa.dado === marcada()">
          <span class="dado block text-sm" aria-hidden="true">{{ casa.dado }}</span>
          <span class="block text-3xl font-semibold" aria-hidden="true">{{ casa.total }}</span>
          <span class="p-hidden-accessible">{{ casa.lido }}</span>
        </li>
      }
    </ul>
    @if (sorte(); as n) {
      <p class="mt-2 mb-0 text-sm">{{ n }} é o número da sorte: um milagre.</p>
    }
    @if (ascensao(); as a) {
      <p class="mt-2 mb-0 text-sm text-color-secondary">
        @if (daFicha()!.anulaCom; as anula) {
          Saiu 1? É erro crítico, a menos que você gaste 1 {{ anula }}.
        } @else {
          Saiu 1? É erro crítico, mesmo com o {{ a.nome }} da ascensão.
        }
      </p>
    }
  `,
  styles: `
    ul { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
    li { border: 1px solid var(--p-content-border-color); }
    li.sorte { border: 2px solid var(--p-primary-color); }
    .dado { background: var(--app-apoio); }
    li.marcada,
    .faces button[aria-pressed='true'] { outline: 2px solid var(--p-focus-ring-color); }
    li.marcada .dado { background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
    .faces { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
  `,
})
export class TabelaDoDadoComponent {
  readonly bonus = input.required<number>();
  readonly faces = input.required<number>();
  readonly daFicha = input<DadoDaFicha | null>(null);
  /** De que número é a tabela: trocar limpa a escolha, o total mudar não */
  readonly chave = input('');
  /** A frase de cima vira a linha do "Rolar" */
  readonly semFrase = input(false);
  /** O número que saiu no dado rolado no aplicativo */
  readonly marcada = input<number | null>(null);

  protected readonly ascensao = computed(() => this.daFicha()?.ascensao ?? null);
  protected readonly opcoes = computed(() => Array.from({ length: this.ascensao()?.faces ?? 0 }, (_, i) => i + 1));
  protected readonly sorte = computed(() => {
    const n = this.daFicha()?.sorte ?? null;
    return n !== null && n <= this.faces() ? n : null;
  });
  readonly escolha = linkedSignal<string, number | null>({
    source: () => `${this.chave()}|${this.ascensao()?.faces}`,
    computation: () => null,
  });

  protected readonly casas = computed(() => {
    const escolha = this.escolha();
    const nome = this.ascensao()?.nome;
    return Array.from({ length: this.faces() }, (_, i) => {
      const dado = i + 1;
      const sorte = dado === this.sorte();
      const total = menos(dado + this.bonus() + (escolha ?? 0));
      const lido = [`Dado ${dado}`, sorte ? 'número da sorte' : null,
        escolha === null ? null : `mais ${escolha} do ${nome}`, `total ${total}`].filter(Boolean).join(', ');
      return { dado, total, sorte, lido };
    });
  });

  protected tocar(n: number): void {
    this.escolha.update((atual) => (atual === n ? null : n));
  }

  protected digitar(valor: number | string | null): void {
    const n = Number(valor);
    this.escolha.set(Number.isInteger(n) && n >= 1 && n <= (this.ascensao()?.faces ?? 0) ? n : null);
  }
}
