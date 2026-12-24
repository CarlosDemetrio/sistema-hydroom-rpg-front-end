import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';

import { FichaAtributoResponse } from '@models/ficha.model';
import { AjudaComponent } from '@shared/ajuda';

@Component({
  selector: 'app-ficha-atributos-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AjudaComponent, MessageModule, ProgressBarModule],
  template: `
    <div class="p-3 flex flex-column gap-2">
      <div class="flex align-items-center gap-1">
        <h3 class="titulo">Atributos</h3>
        <app-ajuda chave="ficha.atributos" />
      </div>

      @if (pontosAtributoTotal() > 0) {
        <div class="flex flex-column gap-1">
          <div class="flex flex-wrap justify-content-between gap-2 secundario">
            <span>Pontos utilizados: {{ pontosAtributoUsados() }} / {{ pontosAtributoTotal() }}</span>
            @if (limitadorAtributo() > 0) {
              <span>Limite por atributo: {{ limitadorAtributo() }}</span>
            }
          </div>
          <p-progressbar
            [value]="percentualPontosUsados()"
            [showValue]="false"
            [attr.aria-label]="'Pontos de atributo: ' + pontosAtributoUsados() + ' de ' + pontosAtributoTotal()"
          />
          @if (pontosAMais(); as aviso) {
            <p-message severity="warn">{{ aviso }}</p-message>
          }
        </div>
      }

      @if (linhas().length === 0) {
        <p class="m-0 py-4 text-center secundario">
          Esta ficha ainda não tem atributos. O Mestre precisa configurar os atributos do jogo.
        </p>
      } @else {
        <ul class="list-none m-0 p-0">
          @for (a of linhas(); track a.atributoConfigId; let primeiro = $first) {
            <li class="linha">
              <div class="flex align-items-center justify-content-between gap-3">
                <span class="nome font-semibold">{{ a.atributoNome }} ({{ a.atributoAbreviacao }})</span>
                <span class="total" [attr.aria-label]="'total ' + a.total">{{ a.total }}</span>
              </div>
              <div class="flex align-items-center flex-wrap gap-1 secundario">
                <span>base {{ a.base }} · nível {{ a.nivel }} · outros {{ a.outros }} · ímpeto {{ a.impetoTexto }}</span>
                @if (primeiro) {
                  <app-ajuda chave="ficha.impeto" />
                }
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .titulo {
      margin: 0.5rem 0;
      font-size: 1rem;
    }

    .secundario {
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    .linha {
      min-height: 56px;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .nome {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .total {
      font-size: 1.75rem;
      font-weight: 700;
      line-height: 1.2;
      color: var(--p-primary-color);
    }
  `,
})
export class FichaAtributosTabComponent {
  atributos = input.required<FichaAtributoResponse[]>();
  limitadorAtributo = input<number>(0);
  pontosAtributoTotal = input<number>(0);
  pontosAtributoUsados = input<number>(0);

  protected linhas = computed(() =>
    this.atributos().map((a) => ({
      ...a,
      // O back pode mandar o ímpeto nulo.
      impetoTexto:
        a.impeto?.toLocaleString('pt-BR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }) ?? '—',
    })),
  );

  protected percentualPontosUsados = computed(() => {
    const total = this.pontosAtributoTotal();
    if (total === 0) return 0;
    return Math.min(100, Math.round((this.pontosAtributoUsados() / total) * 100));
  });

  protected pontosAMais = computed(() => {
    const excesso = this.pontosAtributoUsados() - this.pontosAtributoTotal();
    if (excesso <= 0) return null;
    return `Você distribuiu ${excesso} ${excesso === 1 ? 'ponto' : 'pontos'} a mais.`;
  });
}
