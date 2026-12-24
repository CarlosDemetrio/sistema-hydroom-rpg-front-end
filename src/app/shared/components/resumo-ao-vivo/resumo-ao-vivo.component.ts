import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { CORES_DOS_VITAIS, Vital } from '@shared/components/barra-saldo/barra-saldo.component';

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
    <h2 class="m-0 text-xl font-semibold" style="overflow-wrap: anywhere">{{ nome() || 'Sem nome' }}</h2>
    @if (detalhe()) {
      <p class="m-0 text-sm text-color-secondary">{{ detalhe() }}</p>
    }

    @if (indisponivel()) {
      <p class="mb-0" role="status">Não deu para calcular agora.</p>
    } @else if (!vitais().length) {
      <p class="mb-0 text-color-secondary">Os números aparecem depois do primeiro passo.</p>
    } @else {
      <dl class="m-0 mt-3 flex flex-column gap-2" aria-live="polite">
        @for (linha of vitais(); track linha.nome) {
          <div class="flex justify-content-between align-items-baseline gap-3">
            <dt class="text-sm text-color-secondary">{{ linha.nome }}</dt>
            <dd class="m-0 text-xl font-semibold" [style.color]="cores[linha.nome]">
              {{ linha.depois }}
              @if (linha.depois !== linha.antes) {
                <span
                  class="text-sm"
                  [style.color]="
                    linha.depois > linha.antes
                      ? 'var(--app-sucesso, var(--p-green-600))'
                      : 'var(--app-perda, var(--p-red-600))'
                  "
                  >{{ diferenca(linha) }}</span
                >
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

  /** As mesmas cores da barra de saldo */
  protected readonly cores = CORES_DOS_VITAIS;

  protected diferenca({ antes, depois }: Vital): string {
    return `${depois > antes ? '▲' : '▼'}${Math.abs(depois - antes)}`;
  }
}
