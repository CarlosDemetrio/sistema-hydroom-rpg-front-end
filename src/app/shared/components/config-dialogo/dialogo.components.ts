import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { InputNumberModule } from 'primeng/inputnumber';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';

// @Input em vez de input(): o JIT dos testes não liga inputs de signal em componente filho

/**
 * Botões do diálogo. No celular ficam em coluna (Salvar primeiro); no
 * computador, em linha, com Salvar na direita.
 */
@Component({
  selector: 'app-rodape-dialogo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <div class="flex flex-column sm:flex-row-reverse gap-2 w-full">
      <p-button label="Salvar" icon="pi pi-check" styleClass="w-full" [loading]="salvando" (onClick)="salvar.emit()" />
      @if (!editando) {
        <p-button label="Salvar e criar outro" severity="secondary" styleClass="w-full"
          [disabled]="salvando" (onClick)="criarOutro.emit()" />
      }
      <p-button label="Cancelar" severity="secondary" [outlined]="true" styleClass="w-full" (onClick)="cancelar.emit()" />
    </div>
  `,
  host: { class: 'w-full' },
})
export class RodapeDialogoComponent {
  @Input() editando = false;
  @Input() salvando = false;
  @Output() salvar = new EventEmitter<void>();
  @Output() criarOutro = new EventEmitter<void>();
  @Output() cancelar = new EventEmitter<void>();
}

/** A ordem já vem sugerida: fica recolhida */
@Component({
  selector: 'app-campo-ordem',
  standalone: true,
  imports: [ReactiveFormsModule, AjudaComponent, FieldsetModule, InputNumberModule],
  template: `
    <p-fieldset legend="Mais opções" [toggleable]="true" [collapsed]="true">
      <div class="flex flex-column gap-2">
        <div class="flex align-items-center gap-1">
          <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
          <app-ajuda chave="config.ordemExibicao" />
        </div>
        <p-input-number inputId="ordemExibicao" [formControl]="controle" [showButtons]="true"
          [min]="minimo" inputmode="numeric" />
        <small class="text-color-secondary">Sem número, o item vai para o fim da lista.</small>
      </div>
    </p-fieldset>
  `,
})
export class CampoOrdemComponent {
  @Input({ required: true }) controle!: FormControl<number | null>;
  @Input() minimo = 1;
}
