import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { FichaItemViewModel } from '@core/models/ficha-item.model';

/** "Equipar" ou "Tirar" de um item; serve à linha do celular e à tabela do computador. */
@Component({
  selector: 'app-ficha-item-acao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, ButtonIcon, ButtonLabel],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7px;
    }

    button {
      min-height: 44px;
    }
  `,
  template: `
    @if (item().equipado) {
      <button
        pButton
        type="button"
        severity="secondary"
        [outlined]="true"
        [disabled]="!podeEditar() || ocupado()"
        [attr.aria-label]="'Tirar ' + item().nome"
        (click)="desequipar.emit(item().id)"
      >
        <i pButtonIcon [class]="ocupado() ? 'pi pi-spin pi-spinner' : 'pi pi-arrow-down'" aria-hidden="true"></i>
        <span pButtonLabel>Tirar</span>
      </button>
    } @else {
      <button
        pButton
        type="button"
        severity="secondary"
        [outlined]="true"
        [disabled]="!podeEditar() || ocupado() || item().estaQuebrado"
        [attr.aria-label]="'Equipar ' + item().nome"
        (click)="equipar.emit(item().id)"
      >
        <i pButtonIcon [class]="ocupado() ? 'pi pi-spin pi-spinner' : 'pi pi-arrow-up'" aria-hidden="true"></i>
        <span pButtonLabel>Equipar</span>
      </button>
      @if (item().estaQuebrado) {
        <span class="text-sm text-color-secondary">Item quebrado</span>
      }
    }
  `,
})
export class FichaItemAcaoComponent {
  item = input.required<FichaItemViewModel>();
  podeEditar = input.required<boolean>();
  ocupado = input(false);

  equipar = output<number>();
  desequipar = output<number>();
}

/**
 * Linha de um item da mochila (componente dumb): nome, raridade, peso, quantidade e
 * "Equipar"/"Tirar". Tocar no resto abre o detalhe, onde ficam as demais ações.
 */
@Component({
  selector: 'app-ficha-item-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, TagModule, FichaItemAcaoComponent],
  styles: `
    .linha {
      min-height: 64px;
    }

    .abrir {
      min-height: 44px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 7px;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      text-align: left;
      cursor: pointer;
      overflow-wrap: anywhere;
    }

    .abrir:focus-visible {
      outline: 2px solid var(--p-primary-color);
    }

    .raridade {
      display: inline-block;
      width: 12px;
      height: 12px;
      margin-right: 7px;
      border: 1px solid var(--p-content-border-color);
    }
  `,
  template: `
    <div class="linha flex align-items-center gap-3 py-2 border-bottom-1 surface-border">
      <button
        type="button"
        class="abrir flex-1 min-w-0 text-color"
        [attr.aria-label]="'Ver detalhes de ' + item().nome"
        (click)="verDetalhes.emit(item())"
      >
        <span class="text-xl font-semibold">{{ item().nome }}</span>
        <span class="text-sm text-color-secondary">
          @if (item().raridadeNome) {
            <span class="raridade" aria-hidden="true" [style.background-color]="item().raridadeCorEfetiva"></span
            >{{ item().raridadeNome }} ·
          }
          @if (item().pesoEfetivo !== null) {
            {{ item().pesoEfetivo | number: '1.0-2' }} kg ·
          }
          {{ item().quantidade }}x
          @if (item().isCustomizado) {
            · Customizado
          }
        </span>
        @if (item().estaQuebrado) {
          <p-tag severity="danger" value="Quebrado" />
        }
      </button>

      <app-ficha-item-acao
        [item]="item()"
        [podeEditar]="podeEditar()"
        [ocupado]="ocupado()"
        (equipar)="equipar.emit($event)"
        (desequipar)="desequipar.emit($event)"
      />
    </div>
  `,
})
export class FichaItemCardComponent {
  item = input.required<FichaItemViewModel>();
  podeEditar = input.required<boolean>();
  ocupado = input(false);

  equipar = output<number>();
  desequipar = output<number>();
  verDetalhes = output<FichaItemViewModel>();
}
