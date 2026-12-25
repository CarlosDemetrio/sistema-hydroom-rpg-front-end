import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DrawerModule } from '@openng/optimus-ui/drawer';
import { ProgressBarModule } from '@openng/optimus-ui/progressbar';

import { FichaAtributoResponse, OrigensDeUmNumero } from '@models/ficha.model';
import { somaDasOrigens } from '@core/calculo/calculo-ficha';
import { AjudaComponent } from '@shared/ajuda';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { parcelasDe } from '@shared/components/parcelas/parcelas';
import { comSinal, ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { menos } from '@shared/sinal-de-menos';

@Component({
  selector: 'app-ficha-atributos-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, AjudaComponent, DrawerModule, ParcelasComponent, ProgressBarModule],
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
                @if (origens()) {
                  <button type="button" class="total tocavel" [style.color]="a.total < 0 ? 'var(--app-perda)' : null"
                    [attr.aria-label]="a.atributoNome + ': total ' + a.total + '. Ver de onde vem'"
                    (click)="aberto.set(a.atributoConfigId)">{{ menos(a.total) }}</button>
                } @else {
                  <span class="total" [style.color]="a.total < 0 ? 'var(--app-perda)' : null" [attr.aria-label]="'total ' + a.total">{{ menos(a.total) }}</span>
                }
              </div>
              <div class="flex align-items-center flex-wrap gap-1 secundario">
                <span>
                  base {{ a.base }} · nível {{ a.nivel }} · outros {{ menos(a.outros) }}
                  @if (a.ajuste) {
                    · ajuste {{ sinal(a.ajuste) }}
                  }
                  @if (a.condicao) {
                    · condição {{ sinal(a.condicao) }}
                  }
                  · ímpeto {{ a.impetoTexto }}
                </span>
                @if (primeiro) {
                  <app-ajuda chave="ficha.impeto" />
                }
              </div>
            </li>
          }
        </ul>
      }
    </div>

    <p-drawer
      [position]="tela.celular() ? 'bottom' : 'right'"
      [header]="conta()?.nome ?? ''"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '448px' }"
      [visible]="!!conta()"
      (visibleChange)="$event || aberto.set(null)"
    >
      @if (conta(); as c) {
        <app-parcelas [parcelas]="c.parcelas" [total]="c.total" />
      }
    </p-drawer>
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

    .tocavel {
      min-width: 44px;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      font-family: inherit;
      text-align: right;
      text-decoration: underline dotted;
      text-underline-offset: 4px;
      cursor: pointer;
    }

    .total {
      font-size: 1.75rem;
      font-weight: 700;
      line-height: 1.2;
      color: var(--app-texto);
    }
  `,
})
export class FichaAtributosTabComponent {
  protected readonly menos = menos;
  atributos = input.required<FichaAtributoResponse[]>();
  limitadorAtributo = input<number>(0);
  pontosAtributoTotal = input<number>(0);
  pontosAtributoUsados = input<number>(0);
  /** De onde vem cada total; sem isso o número não abre */
  origens = input<OrigensDeUmNumero[] | undefined>(undefined);

  protected readonly tela = inject(TelaCelular);
  protected readonly aberto = signal<number | null>(null);
  protected readonly conta = computed(() => {
    const atributo = this.atributos().find((a) => a.atributoConfigId === this.aberto());
    if (!atributo) return null;
    const origens = this.origens()?.find((o) => o.configId === atributo.atributoConfigId)?.origens ?? [];
    return {
      nome: atributo.atributoNome,
      total: atributo.total,
      parcelas: parcelasDe({ origens, total: atributo.total }),
    };
  });

  protected readonly sinal = comSinal;

  protected linhas = computed(() =>
    this.atributos().map((a) => {
      // A lista de atributos não manda o ajuste: é o que falta para a linha fechar com o total
      const condicao = somaDasOrigens(
        this.origens()?.find((o) => o.configId === a.atributoConfigId)?.origens, 'CONDICAO');
      return {
        ...a,
        condicao,
        ajuste: a.total - a.base - a.nivel - a.outros - condicao,
        // O back pode mandar o ímpeto nulo.
        impetoTexto: menos(
          a.impeto?.toLocaleString('pt-BR', {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }) ?? '—'),
      };
    }),
  );

  protected percentualPontosUsados = computed(() => {
    const total = this.pontosAtributoTotal();
    if (total === 0) return 0;
    return Math.min(100, Math.round((this.pontosAtributoUsados() / total) * 100));
  });
}
