import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CardModule } from '@openng/optimus-ui/card';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ColunaBonus, LinhaBonus } from './bonus-do-passo';
import { menos } from '@shared/sinal-de-menos';

/**
 * "Seus bônus" (dumb): tabela ao lado no computador, faixa com a lista na gaveta no celular.
 * Entradas por `@Input` para os specs dos passos, que rodam em JIT, não precisarem registrá-las.
 */
@Component({
  selector: 'app-painel-bonus',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, NgTemplateOutlet, ButtonModule, CardModule, ...GAVETA],
  styles: `
    :host {
      display: block;
    }

    .numero {
      min-width: 44px;
      min-height: 44px;
      border: 0;
      padding: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      font-size: 28px;
      cursor: pointer;
      font-variant-numeric: tabular-nums;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th,
    td {
      padding: 4px;
      text-align: right;
      border-bottom: 1px solid var(--p-content-border-color);
      font-variant-numeric: tabular-nums;
    }

    th:first-child,
    td:first-child {
      text-align: left;
    }

    th {
      font-weight: 400;
      color: var(--p-text-muted-color);
      font-size: 14px;
    }

    .novo {
      background: var(--p-highlight-background);
    }
  `,
  template: `
    @if (faixa) {
      <div class="flex align-items-center justify-content-between gap-2">
        <div class="flex flex-wrap column-gap-3 min-w-0" role="status">
          @for (linha of mudaram; track linha.id) {
            <span>
              {{ linha.nome }} {{ numero(linha.antes) }} →
              <strong [style.color]="cor(linha)">{{ numero(linha.total) }}</strong>
            </span>
          }
        </div>
        <p-button
          class="ml-auto flex-shrink-0"
          [label]="linhas.length === 1 ? 'Ver o bônus' : 'Os ' + linhas.length + ' bônus'"
          icon="pi pi-chevron-up"
          iconPos="right"
          [text]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="listaAberta.set(true)"
        />
      </div>

      <p-drawer
        position="bottom"
        header="Seus bônus"
        ariaCloseLabel="Fechar"
        appendTo="body"
        [style]="{ height: 'auto', maxHeight: '85dvh' }"
        [(visible)]="listaAberta"
      >
        @for (linha of linhas; track linha.id) {
          <div class="flex align-items-center justify-content-between gap-3 border-bottom-1 surface-border">
            <span>{{ linha.nome }}</span>
            <ng-container [ngTemplateOutlet]="totalDoBonus" [ngTemplateOutletContext]="{ $implicit: linha }" />
          </div>
        }
        @if (dica) {
          <p class="text-sm text-color-secondary">{{ dica }}</p>
        }
        @if (semConferencia) {
          <p class="text-sm" role="status">Ainda não conferido pelo servidor.</p>
        }
      </p-drawer>
    } @else {
      <p-card>
        <h3 class="text-xl font-semibold mt-0 mb-2" style="font-family: var(--app-fonte-titulo)">Seus bônus</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Bônus</th>
              @for (c of colunas; track c.campo) {
                <th scope="col">{{ c.titulo }}</th>
              }
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            @for (linha of linhas; track linha.id) {
              <tr [class.novo]="destaque.has(linha.id)">
                <td>{{ linha.nome }}</td>
                @for (c of colunas; track c.campo) {
                  <td [style.color]="linha[c.campo] < 0 ? 'var(--app-perda)' : null">{{ parcela(linha[c.campo]) }}</td>
                }
                <td><ng-container [ngTemplateOutlet]="totalDoBonus" [ngTemplateOutletContext]="{ $implicit: linha }" /></td>
              </tr>
            }
          </tbody>
        </table>
        @if (dica) {
          <p class="text-sm text-color-secondary mb-0">{{ dica }}</p>
        }
        @if (semConferencia) {
          <p class="text-sm mb-0" role="status">Ainda não conferido pelo servidor.</p>
        }
      </p-card>
    }

    <ng-template #totalDoBonus let-linha>
      <button
        type="button"
        class="numero text-xl"
        [attr.aria-label]="'De onde vem ' + linha.nome + ': ' + linha.total"
        (click)="tocar(linha.id)"
      >
        @if (linha.total !== linha.antes) {
          <span class="text-sm font-normal">{{ numero(linha.antes) }} → </span>
        }
        <span [style.color]="cor(linha)">{{ numero(linha.total) }}</span>
      </button>
    </ng-template>
  `,
})
export class PainelBonusComponent {
  /** `true` é a faixa do celular */
  @Input() faixa = false;
  @Input() linhas: LinhaBonus[] = [];
  @Input() colunas: readonly ColunaBonus[] = [];
  @Input() mudaram: LinhaBonus[] = [];
  @Input() destaque: ReadonlySet<number> = new Set();
  /** Frase de apoio embaixo da lista */
  @Input() dica = '';
  @Input() semConferencia = false;

  @Output() readonly abrir = new EventEmitter<number>();

  protected readonly listaAberta = signal(false);

  protected tocar(id: number): void {
    this.listaAberta.set(false);
    this.abrir.emit(id);
  }

  protected numero(n: number): string {
    return menos(n);
  }

  protected parcela(n: number): string {
    return n === 0 ? '–' : this.numero(n);
  }

  protected cor({ antes, total }: LinhaBonus): string | null {
    if (total < 0 || total < antes) return 'var(--app-perda)';
    return total > antes ? 'var(--app-sucesso, var(--p-green-600))' : null;
  }
}
