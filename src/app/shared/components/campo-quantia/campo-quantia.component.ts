import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, forwardRef, signal } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MAXIMO_DE_DINHEIRO, lerQuantia } from './ler-quantia';

/**
 * Quantia de dinheiro, só em número inteiro. O que não é claro ("1,5", "1.50") é recusado
 * com texto: nada vai para o formulário e o que foi digitado fica na tela.
 */
@Component({
  selector: 'app-campo-quantia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InputTextModule],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoQuantiaComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => CampoQuantiaComponent), multi: true },
  ],
  template: `
    <input pInputText [id]="inputId" class="w-full" inputmode="numeric" autocomplete="off" [placeholder]="placeholder"
      [value]="texto()" [invalid]="recusa()" (input)="digitar($any($event.target).value)" (blur)="sair()" />
    @if (recusa()) {
      <small role="alert" class="block mt-2" style="color: var(--app-perda)">
        Use número inteiro, sem vírgula, como 1500 ou 1.500 (até 1 trilhão).
      </small>
    }
  `,
})
export class CampoQuantiaComponent implements ControlValueAccessor, Validator {
  // @Input simples: nos testes em JIT o input() não recebe o valor
  @Input() inputId = '';
  @Input() placeholder = '';
  /** Há texto recusado no campo: quem grava sem formulário precisa saber */
  @Output() readonly recusado = new EventEmitter<boolean>();

  protected readonly texto = signal('');
  protected readonly recusa = signal(false);
  private mudou: (valor: number | null) => void = () => {};
  private tocou: () => void = () => {};
  private revalidar: () => void = () => {};

  writeValue(valor: number | null | undefined): void {
    this.texto.set(valor == null ? '' : valor.toLocaleString('pt-BR'));
    this.marcar(false);
  }

  registerOnChange(fn: (valor: number | null) => void): void {
    this.mudou = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.tocou = fn;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.revalidar = fn;
  }

  validate(_controle: AbstractControl): ValidationErrors | null {
    return this.recusa() ? { quantia: true } : null;
  }

  protected digitar(texto: string): void {
    this.texto.set(texto);
    const valor = lerQuantia(texto, MAXIMO_DE_DINHEIRO);
    this.marcar(valor === null);
    if (valor !== null) this.mudou(texto.trim() ? valor : null);
    else this.revalidar();
  }

  protected sair(): void {
    this.tocou();
  }

  private marcar(recusa: boolean): void {
    if (this.recusa() === recusa) return;
    this.recusa.set(recusa);
    this.recusado.emit(recusa);
  }
}
