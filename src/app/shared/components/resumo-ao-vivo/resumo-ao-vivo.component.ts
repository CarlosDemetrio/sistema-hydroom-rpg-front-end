import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Vital } from '@shared/components/barra-saldo/barra-saldo.component';

/** O personagem como está na tela: coluna no computador, gaveta no celular */
@Component({
  selector: 'app-resumo-ao-vivo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <p class="m-0 font-bold text-lg" style="overflow-wrap: anywhere">{{ nome() || 'Sem nome' }}</p>
    @if (detalhe()) {
      <p class="m-0 text-color-secondary">{{ detalhe() }}</p>
    }

    @if (indisponivel()) {
      <p class="mb-0" role="status">Não deu para calcular agora.</p>
    } @else if (!vitais().length) {
      <p class="mb-0 text-color-secondary">Os números aparecem depois do primeiro passo.</p>
    } @else {
      <dl class="m-0 mt-3 flex flex-column gap-2" aria-live="polite">
        @for (linha of vitais(); track linha.nome) {
          <div class="flex justify-content-between gap-3">
            <dt>{{ linha.nome }}</dt>
            <dd class="m-0 font-bold">
              {{ linha.depois }}
              @if (linha.depois !== linha.antes) {
                <span class="font-normal text-color-secondary">{{ diferenca(linha) }}</span>
              }
            </dd>
          </div>
        }
      </dl>
    }
  `,
})
export class ResumoAoVivoComponent {
  nome = input('');
  detalhe = input('');
  vitais = input<Vital[]>([]);
  indisponivel = input(false);

  protected diferenca({ antes, depois }: Vital): string {
    return `${depois > antes ? '▲' : '▼'}${Math.abs(depois - antes)}`;
  }
}
