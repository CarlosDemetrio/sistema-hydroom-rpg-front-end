import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { comparavel } from '@core/calculo/aparencia';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { limparTags } from './tags';

const SUGESTOES_NA_TELA = 8;

/** Tags livres: Enter, vírgula ou sair do campo criam; as já usadas do jogo ficam em botões. */
@Component({
  selector: 'app-campo-tags',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, AutoCompleteModule, ButtonModule, FormsModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoTagsComponent), multi: true }],
  styles: `
    :host { display: block; min-width: 0; }
    :host ::ng-deep .p-autocomplete-input-multiple { min-height: 44px; font-size: 16px; min-width: 0; }
    :host ::ng-deep .p-autocomplete-chip-item,
    :host ::ng-deep .p-autocomplete-chip { min-width: 0; max-width: 100%; }
    :host ::ng-deep .p-chip-label { overflow-wrap: anywhere; min-width: 0; }
    :host ::ng-deep .p-button { min-height: 44px; max-width: 100%; }
    :host ::ng-deep .p-button-label { overflow-wrap: anywhere; min-width: 0; }
  `,
  template: `
    <div class="flex flex-column gap-2" (input)="aoDigitar($event)">
      <label [for]="inputId()" class="font-semibold">Tags (opcional)</label>
      <p-autocomplete
        [inputId]="inputId()"
        [multiple]="true"
        [typeahead]="false"
        [addOnBlur]="true"
        [addOnTab]="true"
        separator=","
        [fluid]="true"
        placeholder="Escreva e tecle Enter"
        [ngModel]="valor()"
        (ngModelChange)="mudar($event)"
        [disabled]="desligado()"
        (keydown.enter)="aoTeclarEnter($event)"
      />
      @if (erro()) {
        <small class="text-red-500" role="alert">{{ erro() }}</small>
      }
      @if (exemplos()) {
        <small class="text-color-secondary">Ex.: {{ exemplos() }}</small>
      }
      @if (ajudaTexto()) {
        <small class="text-color-secondary">{{ ajudaTexto() }}</small>
      }
      @if (visiveis().length && !desligado()) {
        <div class="flex flex-wrap align-items-center gap-2">
          <small class="text-color-secondary">Já usadas:</small>
          @for (tag of visiveis(); track tag) {
            <span class="min-w-0 max-w-full" data-testid="sugestao">
              <!-- Sem o preventDefault o campo perde o foco e cria a tag pela metade -->
              <p-button
                [label]="tag"
                severity="secondary"
                [outlined]="true"
                (pointerdown)="$event.preventDefault()"
                (mousedown)="$event.preventDefault()"
                (onClick)="acrescentar(tag)"
              />
            </span>
          }
        </div>
      }
    </div>
  `,
})
export class CampoTagsComponent implements ControlValueAccessor {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  inputId = input('tags');
  sugestoes = input<string[]>([]);
  /** Para que serve, em exemplos: fora do placeholder, que some ao digitar */
  exemplos = input('');
  ajudaTexto = input('');

  protected valor = signal<string[]>([]);
  protected erro = signal('');
  protected desligado = signal(false);
  private digitado = signal('');

  protected visiveis = computed(() => {
    const noCampo = new Set(this.valor().map(comparavel));
    const busca = comparavel(this.digitado());
    return this.sugestoes()
      .filter((t) => !noCampo.has(comparavel(t)) && comparavel(t).includes(busca))
      .slice(0, SUGESTOES_NA_TELA);
  });

  private onChange: (tags: string[]) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(tags: string[] | null): void {
    this.valor.set([...(tags ?? [])]);
    this.erro.set('');
    this.digitado.set('');
  }
  registerOnChange(fn: (tags: string[]) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(desligado: boolean): void {
    this.desligado.set(desligado);
  }

  protected aoDigitar(evento: Event): void {
    this.digitado.set((evento.target as HTMLInputElement).value ?? '');
  }

  /** Teclado de celular nem sempre avisa a vírgula: separa também o que chegou junto */
  protected mudar(tags: string[] | null): void {
    const { tags: limpas, erro } = limparTags((tags ?? []).flatMap((t) => t.split(',')));
    this.valor.set(limpas);
    this.erro.set(erro);
    this.digitado.set('');
    this.onChange(limpas);
    this.onTouched();
  }

  /** O PrimeNG não limpa a caixa no modo múltiplo, e o Enter salvaria o formulário */
  protected aoTeclarEnter(evento: Event): void {
    evento.preventDefault();
    this.limparCaixa();
  }

  protected acrescentar(tag: string): void {
    this.limparCaixa();
    this.mudar([...this.valor(), tag]);
  }

  private limparCaixa(): void {
    const caixa = this.host.nativeElement.querySelector('input');
    if (caixa) caixa.value = '';
    this.digitado.set('');
  }
}
