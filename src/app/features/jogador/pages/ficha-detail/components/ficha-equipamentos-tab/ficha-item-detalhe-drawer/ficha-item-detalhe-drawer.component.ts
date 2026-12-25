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
import { FichaItemViewModel, AlterarDurabilidadeRequest } from '@core/models/ficha-item.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/**
 * Detalhe de um item (dumb): de baixo no celular, à direita no computador.
 * Durabilidade só o Mestre altera; remover pede confirmação no pai.
 */
@Component({
  selector: 'app-ficha-item-detalhe-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
    AjudaComponent,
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

          @if (podeEditar() && i.estaQuebrado && !i.equipado) {
            <span class="text-sm text-color-secondary">Item quebrado: não dá para equipar.</span>
          }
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
            @if (podeEditar()) {
              @if (i.equipado) {
                <button pButton type="button" class="ml-auto" [disabled]="ocupado()" (click)="onDesequipar(i.id)">
                  <i pButtonIcon class="pi pi-arrow-down" aria-hidden="true"></i>
                  <span pButtonLabel>Tirar</span>
                </button>
              } @else {
                <button pButton type="button" class="ml-auto" [disabled]="ocupado() || i.estaQuebrado" (click)="onEquipar(i.id)">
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
  ocupado = input(false);

  equipar = output<number>();
  desequipar = output<number>();
  remover = output<number>();
  alterarDurabilidade = output<{ itemId: number; request: AlterarDurabilidadeRequest }>();

  protected readonly tela = inject(TelaCelular);
  /** Volta a 1 quando o item é outro; a releitura do mesmo item não apaga o digitado */
  protected decrementoValue = linkedSignal({ source: computed(() => this.item()?.id), computation: () => 1 });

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
