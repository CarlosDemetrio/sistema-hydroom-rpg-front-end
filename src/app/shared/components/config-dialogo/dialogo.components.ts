import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { InputNumberModule } from 'primeng/inputnumber';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { ESTILOS_FORMULARIO, erroDoCampo } from './formulario-config';

// @Input em vez de input(): o JIT dos testes não liga inputs de signal em componente filho

/**
 * Botões do diálogo. No celular ficam em coluna (Salvar primeiro); no
 * computador, compactos à direita. `bloqueio` diz por que não dá para salvar.
 */
@Component({
  selector: 'app-rodape-dialogo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, AvisoNaoSalvoComponent],
  styles: ESTILOS_FORMULARIO,
  template: `
    <div class="flex flex-column gap-2 w-full">
      <app-aviso-nao-salvo />
      @if (bloqueio) {
        <small class="erro-campo" role="alert">{{ bloqueio }}</small>
      }
      <div class="flex flex-column-reverse sm:flex-row justify-content-end gap-2">
        <p-button label="Cancelar" severity="secondary" [text]="true" type="button" styleClass="w-full"
          (onClick)="cancelar.emit()" />
        @if (!editando) {
          <p-button label="Criar e abrir outro" severity="secondary" [text]="true" type="button" styleClass="w-full"
            [disabled]="salvando" (onClick)="emitir(criarOutro)" />
        }
        <p-button [label]="rotulo" type="button" styleClass="w-full" [loading]="salvando"
          (onClick)="emitir(salvar)" />
      </div>
    </div>
  `,
  host: { class: 'w-full' },
})
export class RodapeDialogoComponent {
  /** O que se cria ou salva: "gênero" vira "Criar gênero" */
  @Input() item = '';
  @Input() editando = false;
  @Input() salvando = false;
  @Input() bloqueio: string | null = null;
  @Output() salvar = new EventEmitter<void>();
  @Output() criarOutro = new EventEmitter<void>();
  @Output() cancelar = new EventEmitter<void>();

  /** O botão fica ligado (desligado não se lê); com bloqueio, o motivo já está escrito acima */
  emitir(acao: EventEmitter<void>): void {
    if (!this.bloqueio) acao.emit();
  }

  get rotulo(): string {
    return `${this.editando ? 'Salvar' : 'Criar'} ${this.item}`.trim();
  }
}

/** A ordem já vem sugerida: fica recolhida */
@Component({
  selector: 'app-campo-ordem',
  standalone: true,
  imports: [ReactiveFormsModule, AjudaComponent, FieldsetModule, InputNumberModule],
  styles: ESTILOS_FORMULARIO,
  template: `
    <p-fieldset legend="Mais opções" [toggleable]="true" [collapsed]="!erro">
      <div class="flex flex-column gap-2">
        <div class="flex align-items-center gap-1">
          <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
          <app-ajuda chave="config.ordemExibicao" />
        </div>
        <p-input-number inputId="ordemExibicao" [formControl]="controle"
          [min]="minimo" inputmode="numeric" />
        @if (erro; as mensagem) {
          <small id="ordemExibicao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
        }
        @if (!editando) {
          <small class="text-color-secondary">Sem número, o item vai para o fim da lista.</small>
        }
      </div>
    </p-fieldset>
  `,
})
export class CampoOrdemComponent {
  @Input({ required: true }) controle!: FormControl<number | null>;
  @Input() minimo = 1;
  @Input() editando = false;

  get erro(): string | null {
    return erroDoCampo(this.controle, 'a ordem');
  }
}
