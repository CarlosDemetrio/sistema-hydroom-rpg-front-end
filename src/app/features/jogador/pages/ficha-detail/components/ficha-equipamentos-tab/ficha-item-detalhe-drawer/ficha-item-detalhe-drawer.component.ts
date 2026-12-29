import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  computed,
  linkedSignal,
  model,
  output,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { ProgressBarModule } from 'primeng/progressbar';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { daParaEquipar, FichaItemViewModel, AlterarDurabilidadeRequest, FichaItemDadiva, ItemEfeitoProprio } from '@core/models/ficha-item.model';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { EditarNoCadastroComponent } from '@shared/components/editar-no-cadastro/editar-no-cadastro.component';

/**
 * Detalhe de um item (dumb): de baixo no celular, à direita no computador.
 * Durabilidade só o Mestre altera; remover pede confirmação no pai.
 */
@Component({
  selector: 'app-ficha-item-detalhe-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EditarNoCadastroComponent,
    VOLTAR_FECHA,
    DecimalPipe,
    FormsModule,
    ButtonDirective,
    ButtonIcon,
    ButtonLabel,
    GAVETA,
    InputNumberModule,
    ProgressBarModule,
    TagModule,
    MessageModule,
    AjudaComponent,
    DetalheCadastroComponent,
    IconeItemComponent,
  ],
  styles: `
    button[pButton] {
      min-height: 44px;
    }

    ::ng-deep .mochila-desgaste .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }

    .raridade {
      display: inline-block;
      width: 12px;
      height: 12px;
      margin-right: 7px;
      border: 1px solid var(--p-content-border-color);
    }

    .texto {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <p-drawer
      [visible]="visivel()"
      (visibleChange)="visivel.set($event)"
      [position]="tela.celular() ? 'bottom' : 'right'"
      [style]="
        tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '420px' }
      "
      [header]="item()?.nome ?? 'Detalhes do item'"
      [blockScroll]="true"
      appendTo="body"
    >
      @if (item(); as i) {
        <div class="flex flex-column gap-3 texto">
          @if (i.estaQuebrado) {
            <p-tag severity="danger" value="Quebrado" class="align-self-start" />
          }
          @if (!i.imagem) {
            <app-icone-item class="align-self-center" style="width: 64px; height: 64px" [icone]="i.icone" [categoria]="i.categoria" />
          }
          <app-detalhe-cadastro [nome]="i.nome" [imagem]="i.imagem" [descricao]="i.descricao" />
          <div class="text-sm text-color-secondary">
            @if (i.raridadeNome) {
              <span class="raridade" aria-hidden="true" [style.background-color]="i.raridadeCorEfetiva"></span
              >{{ i.raridadeNome }} ·
            }
            {{ i.isCustomizado ? 'Customizado' : 'Do catálogo' }}
            @if (i.equipado) {
              · Equipado
            }
          </div>

          <div>
            @if (i.pesoEfetivo !== null) {
              {{ i.pesoEfetivo | number: '1.0-2' }} kg ·
            }
            {{ i.quantidade }}x
          </div>

          @if (i.duracaoPadrao !== null) {
            <div class="flex flex-column gap-1">
              <div class="flex align-items-center gap-1">
                <span>Durabilidade {{ i.duracaoAtual }} de {{ i.duracaoPadrao }}</span>
                <app-ajuda chave="mochila.durabilidade" />
              </div>
              <p-progressbar
                [value]="i.duracaoPadrao > 0 ? ((i.duracaoAtual ?? 0) / i.duracaoPadrao) * 100 : 0"
                [showValue]="false"
                [style]="{ height: '8px' }"
                [attr.aria-label]="'Durabilidade: ' + i.duracaoAtual + ' de ' + i.duracaoPadrao"
              />
            </div>
          }

          @if (i.notas) {
            <div>
              <span class="font-semibold">Notas</span>
              <p class="m-0">{{ i.notas }}</p>
            </div>
          }

          @if (i.efeitos?.length || i.efeitosProprios?.length || i.dadivas?.length || i.dados?.length || podeDarEfeito()) {
            <section class="flex flex-column gap-2" aria-label="Efeitos do item">
              @if (i.dados?.length) {
                <ul class="list-none p-0 m-0">
                  @for (d of i.dados; track $index) {
                    <li class="flex align-items-center justify-content-between gap-3">
                      <span>{{ d.nome || 'Dado' }}</span>
                      <span class="text-2xl font-bold">{{ d.dado }}</span>
                    </li>
                  }
                </ul>
              }
              @if (i.efeitos?.length) {
                <h3 class="text-xl font-semibold m-0">O que faz</h3>
                <ul class="list-none p-0 m-0">
                  @for (texto of i.efeitos; track $index) {
                    <li>{{ texto }}</li>
                  }
                </ul>
              }
              @if (i.efeitosProprios?.length || i.dadivas?.length) {
                <h3 class="text-xl font-semibold m-0">Só neste personagem</h3>
                <ul class="list-none p-0 m-0">
                  @for (e of i.efeitosProprios; track e.id) {
                    <li class="py-2 border-bottom-1 surface-border">
                      <div class="flex align-items-center justify-content-between gap-3">
                        <span class="min-w-0">
                          <span class="block font-semibold">{{ e.nome }}</span>
                          <span class="block text-sm text-color-secondary">{{ e.alvoNome }}</span>
                        </span>
                        <span class="text-2xl font-bold white-space-nowrap">{{ sinal(e.valor) }}</span>
                      </div>
                      @if (podeDarEfeito()) {
                        <div class="flex justify-content-end gap-2">
                          <button pButton type="button" severity="secondary" [text]="true"
                            [attr.aria-label]="'Editar ' + e.nome"
                            (click)="editarEfeito.emit({ itemId: i.id, efeito: e })">
                            <span pButtonLabel>Editar</span>
                          </button>
                          <button pButton type="button" severity="secondary" [text]="true"
                            [attr.aria-label]="'Retirar ' + e.nome"
                            (click)="retirarEfeito.emit({ itemId: i.id, efeito: e })">
                            <span pButtonLabel>Retirar</span>
                          </button>
                        </div>
                      }
                    </li>
                  }
                  @for (d of i.dadivas; track d.id) {
                    <li class="py-2 border-bottom-1 surface-border">
                      <span class="block">{{ d.texto }}</span>
                      @if (podeDarEfeito()) {
                        <div class="flex justify-content-end gap-2">
                          <button pButton type="button" severity="secondary" [text]="true"
                            [attr.aria-label]="'Editar: ' + d.texto" (click)="editarDadiva.emit({ itemId: i.id, dadiva: d })">
                            <span pButtonLabel>Editar</span>
                          </button>
                          <button pButton type="button" severity="secondary" [text]="true"
                            [attr.aria-label]="'Retirar: ' + d.texto" (click)="retirarDadiva.emit({ itemId: i.id, dadiva: d })">
                            <span pButtonLabel>Retirar</span>
                          </button>
                        </div>
                      }
                    </li>
                  }
                </ul>
              }
              @if (!i.equipado && (i.efeitos?.length || i.efeitosProprios?.length || i.dadivas?.length)) {
                <span class="text-sm text-color-secondary">Só vale equipado.</span>
              }
              @if (podeDarEfeito()) {
                <button pButton type="button" severity="secondary" [outlined]="true" (click)="darEfeito.emit(i.id)">
                  <i pButtonIcon class="pi pi-plus" aria-hidden="true"></i>
                  <span pButtonLabel>Dar efeito</span>
                </button>
              }
            </section>
          }

          @if (gastoEsperaFinalizar()) {
            <span class="text-sm text-color-secondary">Finalize a ficha para gastar itens.</span>
          }

          @if (podeGastar()) {
            <div class="flex flex-column gap-2">
              @if (i.quantidade > 1) {
                <label for="gastar" class="font-semibold">Gastar quantidade</label>
              }
              <div class="flex flex-wrap gap-2 align-items-center">
                @if (i.quantidade > 1) {
                  <p-inputnumber
                    inputId="gastar"
                    styleClass="mochila-desgaste"
                    [ngModel]="gasto()"
                    (ngModelChange)="gasto.set($event)"
                    (onInput)="gasto.set(numero($event.value))"
                    [min]="1"
                    [max]="i.quantidade"
                    [useGrouping]="false"
                    [showButtons]="true"
                    buttonLayout="horizontal"
                    incrementButtonIcon="pi pi-plus"
                    decrementButtonIcon="pi pi-minus"
                    inputmode="numeric"
                    [inputStyle]="{ width: '4rem', 'text-align': 'center' }"
                  />
                }
                <!-- Uma unidade de item guardado já tem o botão no rodapé -->
                @if (i.quantidade > 1 || i.equipado) {
                  <button pButton type="button" severity="secondary" [outlined]="true"
                    [disabled]="ocupado() || !gasto()" (click)="onGastar(i.id, i.quantidade)">
                    <span pButtonLabel>Gastar</span>
                  </button>
                }
              </div>
              <span class="text-sm text-color-secondary">Gastar não cura nem muda a ficha sozinho. Ao chegar a zero, o item sai da mochila.</span>
            </div>
          }

          @if (podePassar()) {
            <button pButton type="button" severity="secondary" [outlined]="true" [disabled]="ocupado()"
              (click)="onPassar(i.id)">
              <i pButtonIcon class="pi pi-send" aria-hidden="true"></i>
              <span pButtonLabel>Passar para...</span>
            </button>
          }

          @if (podeEditar() && podeRepor() && !rascunho()) {
            <div class="flex flex-column gap-2">
              <label for="repor" class="font-semibold">Repor quantidade</label>
              <div class="flex flex-wrap gap-2 align-items-center">
                <p-inputnumber
                  inputId="repor"
                  styleClass="mochila-desgaste"
                  [ngModel]="reposicao()"
                  (ngModelChange)="reposicao.set($event)"
                  (onInput)="reposicao.set(numero($event.value))"
                  [min]="1"
                  [max]="999"
                  [useGrouping]="false"
                  [showButtons]="true"
                  buttonLayout="horizontal"
                  incrementButtonIcon="pi pi-plus"
                  decrementButtonIcon="pi pi-minus"
                  inputmode="numeric"
                  [inputStyle]="{ width: '4rem', 'text-align': 'center' }"
                />
                <button pButton type="button" severity="secondary" [outlined]="true"
                  [disabled]="ocupado() || !reposicao()" (click)="onRepor(i.id)">
                  <span pButtonLabel>Repor</span>
                </button>
              </div>
            </div>
          }

          @if (i.motivos?.length && equipavel()) {
            <div [id]="'motivos-detalhe-' + i.id">
              @if (i.equipado) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle">
                  Não cumpre mais:
                  <ul class="m-0 pl-3">
                    @for (motivo of i.motivos; track motivo) {
                      <li>{{ motivo }}</li>
                    }
                  </ul>
                </p-message>
              } @else {
                <div class="text-sm text-color-secondary">
                  Para equipar:
                  <ul class="m-0 pl-3">
                    @for (motivo of i.motivos; track motivo) {
                      <li>{{ motivo }}</li>
                    }
                  </ul>
                </div>
              }
            </div>
          }

          @if (i.adicionadoPor) {
            <div class="text-sm text-color-secondary">Adicionado por {{ i.adicionadoPor }}</div>
          }

          @if (isMestre() && i.duracaoPadrao !== null) {
            <div class="flex flex-column gap-2">
              <label for="desgaste" class="font-semibold">Desgaste (só o Mestre)</label>
              <div class="flex flex-wrap gap-2 align-items-center">
                <p-inputnumber
                  inputId="desgaste"
                  styleClass="mochila-desgaste"
                  [ngModel]="decrementoValue()"
                  (ngModelChange)="decrementoValue.set($event ?? 1)"
                  [min]="1"
                  [showButtons]="true"
                  buttonLayout="horizontal"
                  incrementButtonIcon="pi pi-plus"
                  decrementButtonIcon="pi pi-minus"
                  inputmode="numeric"
                  [inputStyle]="{ width: '4rem', 'text-align': 'center' }"
                />
                <button
                  pButton
                  type="button"
                  severity="secondary"
                  [outlined]="true"
                  [disabled]="ocupado() || (i.duracaoAtual ?? 0) <= 0"
                  (click)="onDecrementar(i.id)"
                >
                  <i pButtonIcon class="pi pi-minus-circle" aria-hidden="true"></i>
                  <span pButtonLabel>Gastar durabilidade</span>
                </button>
              </div>
              <button
                pButton
                type="button"
                severity="secondary"
                [outlined]="true"
                [disabled]="ocupado()"
                (click)="onRestaurar(i.id)"
              >
                <i pButtonIcon class="pi pi-refresh" aria-hidden="true"></i>
                <span pButtonLabel>Restaurar durabilidade</span>
              </button>
            </div>
          }

          @if (podeEditar() && i.estaQuebrado && !i.equipado && equipavel()) {
            <span class="text-sm text-color-secondary">Item quebrado: não dá para equipar.</span>
          }

          <app-editar-no-cadastro [jogoId]="jogoId()" tela="itens" [nome]="i.itemConfigId ? i.nome : null" />
        </div>
      }

      <ng-template #footer>
        @if (item(); as i) {
          <div class="flex flex-wrap justify-content-between gap-2">
            @if (podeEditar() || isMestre()) {
              <button pButton type="button" severity="secondary" [text]="true" [disabled]="ocupado()" (click)="remover.emit(i.id)">
                <i pButtonIcon class="pi pi-trash" aria-hidden="true"></i>
                <span pButtonLabel>Remover</span>
              </button>
            }
            @if (podeEditar() && !rascunho() && !i.equipado && i.quantidade > 0) {
              <button pButton type="button" class="ml-auto" [disabled]="ocupado()"
                [severity]="i.consumivel && !i.isCustomizado ? 'primary' : 'secondary'"
                [class.p-button-outlined]="!i.consumivel || i.isCustomizado" (click)="onUsar(i.id)">
                <i pButtonIcon class="pi pi-minus-circle" aria-hidden="true"></i>
                <span pButtonLabel>{{ i.consumivel && !i.isCustomizado ? 'Usar' : 'Gastar 1' }}</span>
              </button>
            }
            @if (podeEditar()) {
              @if (i.equipado) {
                <button pButton type="button" class="ml-auto" [disabled]="ocupado()" (click)="onDesequipar(i.id)">
                  <i pButtonIcon class="pi pi-arrow-down" aria-hidden="true"></i>
                  <span pButtonLabel>Tirar</span>
                </button>
              } @else if (equipavel()) {
                <button pButton type="button" [class.ml-auto]="rascunho() || i.quantidade <= 0"
                  [severity]="i.consumivel && !i.isCustomizado && !rascunho() ? 'secondary' : 'primary'"
                  [class.p-button-outlined]="!!i.consumivel && !i.isCustomizado && !rascunho()"
                  [attr.aria-describedby]="i.podeEquipar === false ? 'motivos-detalhe-' + i.id : null"
                  [disabled]="ocupado() || i.estaQuebrado || i.podeEquipar === false" (click)="onEquipar(i.id)">
                  <i pButtonIcon class="pi pi-arrow-up" aria-hidden="true"></i>
                  <span pButtonLabel>Equipar</span>
                </button>
              }
            }
          </div>
        }
      </ng-template>
    </p-drawer>
  `,
})
export class FichaItemDetalheDrawerComponent {
  visivel = model.required<boolean>();
  item = input<FichaItemViewModel | null>(null);
  podeEditar = input.required<boolean>();
  isMestre = input.required<boolean>();
  /** Falso quando o jogo não deixa o jogador pegar item sem pagar */
  podeRepor = input(true);
  protected readonly equipavel = computed(() => !!this.item() && daParaEquipar(this.item()!));
  jogoId = input<number | null>(null);
  ocupado = input(false);
  rascunho = input(false);
  encerrada = input(false);

  usar = output<number>();
  gastar = output<{ itemId: number; quantidade: number }>();
  passar = output<number>();
  repor = output<{ itemId: number; quantidade: number }>();
  darEfeito = output<number>();
  editarEfeito = output<{ itemId: number; efeito: ItemEfeitoProprio }>();
  retirarEfeito = output<{ itemId: number; efeito: ItemEfeitoProprio }>();
  editarDadiva = output<{ itemId: number; dadiva: FichaItemDadiva }>();
  retirarDadiva = output<{ itemId: number; dadiva: FichaItemDadiva }>();
  equipar = output<number>();
  desequipar = output<number>();
  remover = output<number>();
  alterarDurabilidade = output<{ itemId: number; request: AlterarDurabilidadeRequest }>();

  protected readonly tela = inject(TelaCelular);
  /** Volta a 1 quando o item é outro; a releitura do mesmo item não apaga o digitado */
  protected decrementoValue = linkedSignal({ source: computed(() => this.item()?.id), computation: () => 1 });

  protected readonly sinal = comSinal;
  protected readonly podeDarEfeito = computed(() => this.isMestre() && !this.encerrada());
  protected readonly reposicao = linkedSignal<number | undefined, number | null>({
    source: computed(() => this.item()?.id), computation: () => 1,
  });

  protected readonly gasto = linkedSignal<number | undefined, number | null>({
    source: computed(() => this.item()?.id), computation: () => 1,
  });
  protected readonly podeGastar = computed(() => (this.podeEditar() || this.isMestre())
    && !this.rascunho() && !this.encerrada() && (this.item()?.quantidade ?? 0) > 0);
  protected readonly gastoEsperaFinalizar = computed(() => (this.podeEditar() || this.isMestre())
    && this.rascunho() && !this.encerrada() && (this.item()?.quantidade ?? 0) > 0);
  /** O Mestre passa de qualquer ficha; o jogador, só da que está em jogo */
  protected readonly podePassar = computed(() => (this.item()?.quantidade ?? 0) > 0
    && (this.isMestre() || (this.podeEditar() && !this.rascunho() && !this.encerrada())));

  protected onGastar(itemId: number, tem: number): void {
    const quantidade = Math.min(this.gasto() ?? 0, tem);
    if (quantidade < 1) return;
    this.gastar.emit({ itemId, quantidade });
    this.visivel.set(false);
  }

  protected onPassar(itemId: number): void {
    this.passar.emit(itemId);
    this.visivel.set(false);
  }

  protected numero(valor: unknown): number | null {
    const n = Number(valor);
    return Number.isInteger(n) && n > 0 ? Math.min(n, 999) : null;
  }

  protected onRepor(itemId: number): void {
    const quantidade = this.reposicao();
    if (!quantidade) return;
    this.repor.emit({ itemId, quantidade });
    this.visivel.set(false);
  }

  /** O resultado aparece na lista: a gaveta sai da frente */
  protected onUsar(itemId: number): void {
    this.usar.emit(itemId);
    this.visivel.set(false);
  }

  protected onEquipar(itemId: number): void {
    this.equipar.emit(itemId);
    this.visivel.set(false);
  }

  protected onDesequipar(itemId: number): void {
    this.desequipar.emit(itemId);
    this.visivel.set(false);
  }

  protected onDecrementar(itemId: number): void {
    const decremento = this.decrementoValue();
    if (decremento < 1) return;
    this.alterarDurabilidade.emit({ itemId, request: { decremento, restaurar: false } });
  }

  protected onRestaurar(itemId: number): void {
    this.alterarDurabilidade.emit({ itemId, request: { decremento: 1, restaurar: true } });
  }
}
