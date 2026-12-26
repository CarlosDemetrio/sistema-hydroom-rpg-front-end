import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DrawerModule } from 'primeng/drawer';
import { ProgressBarModule } from 'primeng/progressbar';

import { FichaAtributoResponse, OrigensDeUmNumero } from '@models/ficha.model';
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
        <app-ajuda [chave]="origens() && linhas().length ? 'ficha.atributosComImpeto' : 'ficha.atributos'" />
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
            @if (origens()) {
              <li class="linha linha--conta flex flex-wrap align-items-center column-gap-3">
                <span class="nome font-semibold">{{ a.atributoNome }} ({{ a.atributoAbreviacao }})</span>
                <span class="text-sm text-color-secondary">ímpeto {{ a.impetoTexto }}</span>
                <button type="button" class="total tocavel ml-auto" [style.color]="a.total < 0 ? 'var(--app-perda)' : null"
                  [attr.aria-label]="a.atributoNome + ': total ' + a.total + '. Ver de onde vem'"
                  (click)="aberto.set(a.atributoConfigId)">{{ menos(a.total) }}</button>
              </li>
            } @else {
              <li class="linha">
                <div class="flex align-items-center justify-content-between gap-3">
                  <span class="nome font-semibold">{{ a.atributoNome }} ({{ a.atributoAbreviacao }})</span>
                  <span class="total" [style.color]="a.total < 0 ? 'var(--app-perda)' : null" [attr.aria-label]="'total ' + a.total">{{ menos(a.total) }}</span>
                </div>
                <div class="linha-secundaria flex align-items-center flex-wrap gap-1 secundario">
                  <span>
                    base {{ a.base }} · nível {{ a.nivel }} · outros {{ menos(a.outros) }}
                    @if (a.ajuste) {
                      · ajuste {{ sinal(a.ajuste) }}
                    }
                    · ímpeto {{ a.impetoTexto }}
                  </span>
                  @if (primeiro) {
                    <app-ajuda chave="ficha.impeto" />
                  }
                </div>
              </li>
            }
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
        <app-parcelas [parcelas]="c.parcelas" [total]="c.total" [numero]="c.nome" [comLigacao]="comLigacao()" />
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

    /* uma linha por número: o botão de 44 px mais a folga fecham em 48 */
    .linha--conta {
      min-height: 48px;
      padding: 2px 0;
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
  /** Mestre do jogo da ficha: a conta leva às configurações */
  isMestre = input(false);
  /** Parcela que leva à configuração: só a ficha sabe de que jogo é */
  comLigacao = input(false);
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
    this.atributos().map((a) => ({
      ...a,
      // Só na linha sem a conta: o que falta para ela fechar com o total
      ajuste: a.total - a.base - a.nivel - a.outros,
      // O back pode mandar o ímpeto nulo.
      impetoTexto: menos(
        a.impeto?.toLocaleString('pt-BR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }) ?? '—'),
    })),
  );

  protected percentualPontosUsados = computed(() => {
    const total = this.pontosAtributoTotal();
    if (total === 0) return 0;
    return Math.min(100, Math.round((this.pontosAtributoUsados() / total) * 100));
  });
}
