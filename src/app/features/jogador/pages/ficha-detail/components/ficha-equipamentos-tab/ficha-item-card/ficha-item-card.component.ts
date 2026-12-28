import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { daParaEquipar, FichaItemViewModel } from '@core/models/ficha-item.model';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';

/** "Equipar" ou "Tirar" de um item ("Usar" no consumível); serve à linha do celular e à tabela do computador. */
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
    } @else if (item().consumivel && !item().isCustomizado && !rascunho()) {
      <button
        pButton
        type="button"
        severity="secondary"
        [outlined]="true"
        [disabled]="!podeEditar() || ocupado() || item().quantidade <= 0"
        [attr.aria-label]="'Usar ' + item().nome"
        (click)="usar.emit(item().id)"
      >
        <i pButtonIcon [class]="ocupado() ? 'pi pi-spin pi-spinner' : 'pi pi-minus-circle'" aria-hidden="true"></i>
        <span pButtonLabel>Usar</span>
      </button>
    } @else if (equipavel()) {
      <button
        pButton
        type="button"
        severity="secondary"
        [outlined]="true"
        [disabled]="!podeEditar() || ocupado() || item().estaQuebrado || item().podeEquipar === false"
        [attr.aria-label]="'Equipar ' + item().nome"
        [attr.aria-describedby]="item().podeEquipar === false ? idMotivos() : null"
        (click)="equipar.emit(item().id)"
      >
        <i pButtonIcon [class]="ocupado() ? 'pi pi-spin pi-spinner' : 'pi pi-arrow-up'" aria-hidden="true"></i>
        <span pButtonLabel>Equipar</span>
      </button>
      @if (item().estaQuebrado) {
        <span class="text-sm text-color-secondary">Item quebrado</span>
      }
    }
    @if (gastaAVista()) {
      <button
        pButton
        type="button"
        severity="secondary"
        [outlined]="true"
        [disabled]="ocupado()"
        [attr.aria-label]="'Gastar 1 ' + item().nome"
        (click)="usar.emit(item().id)"
      >
        <i pButtonIcon [class]="ocupado() ? 'pi pi-spin pi-spinner' : 'pi pi-minus-circle'" aria-hidden="true"></i>
        <span pButtonLabel>Gastar 1</span>
      </button>
    }
  `,
})
export class FichaItemAcaoComponent {
  item = input.required<FichaItemViewModel>();
  podeEditar = input.required<boolean>();
  ocupado = input(false);
  rascunho = input(false);
  /** Morta ou abandonada não gasta */
  encerrada = input(false);
  /** Onde os motivos do requisito estão escritos */
  idMotivos = input('');

  equipar = output<number>();
  desequipar = output<number>();
  usar = output<number>();

  protected readonly equipavel = computed(() => daParaEquipar(this.item()));

  /** Guardado que se gasta: em quantidade ou consumível. O consumível do catálogo já tem "Usar". */
  protected readonly gastaAVista = computed(() => {
    const i = this.item();
    const temUsar = !!i.consumivel && !i.isCustomizado;
    return this.podeEditar() && !this.rascunho() && !this.encerrada() && !i.equipado && i.quantidade > 0
      && !temUsar && (i.quantidade > 1 || !!i.consumivel);
  });
}

/** Requisito que falta, escrito: desliga "Equipar" ou avisa o item que já está em uso. */
@Component({
  selector: 'app-ficha-item-motivos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageModule],
  template: `
    @if (item().equipado && item().motivos?.length) {
      <p-message severity="warn" icon="pi pi-exclamation-triangle" class="block my-2">
        Não cumpre mais:
        <ul class="m-0 pl-3">
          @for (motivo of item().motivos; track motivo) {
            <li>{{ motivo }}</li>
          }
        </ul>
      </p-message>
    } @else if (equipavel() && item().podeEquipar === false && !item().equipado && (!item().consumivel || item().isCustomizado || rascunho())) {
      <div [id]="idMotivos()" class="py-2 text-sm text-color-secondary">
        Para equipar:
        <ul class="m-0 pl-3">
          @for (motivo of item().motivos; track motivo) {
            <li>{{ motivo }}</li>
          }
        </ul>
      </div>
    }
  `,
})
export class FichaItemMotivosComponent {
  item = input.required<FichaItemViewModel>();
  protected readonly equipavel = computed(() => daParaEquipar(this.item()));
  idMotivos = input('');
  rascunho = input(false);
}

/**
 * Linha de um item da mochila (componente dumb): nome, raridade, peso, quantidade e
 * "Equipar"/"Tirar". Tocar no resto abre o detalhe, onde ficam as demais ações.
 */
@Component({
  selector: 'app-ficha-item-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, IconeItemComponent, TagModule, FichaItemAcaoComponent, FichaItemMotivosComponent],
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
    <div class="border-bottom-1 surface-border">
    <div class="linha flex align-items-center gap-3 py-2">
      <app-icone-item [imagem]="item().imagem" [icone]="item().icone" [categoria]="item().categoria" />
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
        @if (item().quantidade <= 0) {
          <p-tag severity="secondary" value="Acabou" />
        }
      </button>

      <app-ficha-item-acao
        [item]="item()"
        [podeEditar]="podeEditar()"
        [ocupado]="ocupado()"
        [rascunho]="rascunho()"
        [encerrada]="encerrada()"
        [idMotivos]="'motivos-item-' + item().id"
        (equipar)="equipar.emit($event)"
        (desequipar)="desequipar.emit($event)"
        (usar)="usar.emit($event)"
      />
    </div>
    <app-ficha-item-motivos [item]="item()" [rascunho]="rascunho()" [idMotivos]="'motivos-item-' + item().id" />
    </div>
  `,
})
export class FichaItemCardComponent {
  item = input.required<FichaItemViewModel>();
  podeEditar = input.required<boolean>();
  ocupado = input(false);
  rascunho = input(false);
  encerrada = input(false);

  equipar = output<number>();
  desequipar = output<number>();
  usar = output<number>();
  verDetalhes = output<FichaItemViewModel>();
}
