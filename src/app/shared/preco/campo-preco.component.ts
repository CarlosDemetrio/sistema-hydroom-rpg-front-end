import {
  ChangeDetectionStrategy, Component, computed, effect, forwardRef, input, linkedSignal, signal, untracked,
} from '@angular/core';
import { ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { lerQuantia } from '@shared/components/campo-quantia/ler-quantia';
import { MarcaMoedaComponent } from './marca-moeda.component';
import { precoEmMoedas } from './preco-em-moedas';

/** O servidor guarda o preço em inteiro de 32 bits, na moeda do catálogo */
const MAXIMO = 2_147_483_647;

interface CampoDeMoeda {
  id: string;
  moeda: MoedaConfig | null;
  /** Quantas da moeda do catálogo vale 1 desta */
  vale: number;
}

/**
 * O preço de um item, um campo por moeda. O formulário vê um número só, na moeda do catálogo:
 * as menores que ela não aparecem, porque não daria para gravar. Se o preço não se divide
 * (sem moeda marcada, ou ela sem valor fixo), é um campo só.
 */
@Component({
  selector: 'app-campo-preco',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InputTextModule, MarcaMoedaComponent],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoPrecoComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => CampoPrecoComponent), multi: true },
  ],
  styles: `
    :host { display: block; }
    input { min-height: 44px; }
    .moedas { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    label { overflow-wrap: anywhere; }
    .erro { color: var(--app-perda); }
    @media (min-width: 768px) {
      .moedas { grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); }
    }
  `,
  template: `
    @if (dividido()) {
      <div role="group" class="flex flex-column gap-2" [attr.aria-labelledby]="inputId() + '-titulo'">
        <span class="font-semibold" [id]="inputId() + '-titulo'">{{ rotulo() }}</span>
        <div class="moedas">
          @for (campo of campos(); track campo.id; let i = $index) {
            <div class="flex flex-column justify-content-end gap-2 min-w-0">
              <label class="flex align-items-center gap-2" [for]="campo.id">
                <app-marca-moeda aria-hidden="true" [cor]="campo.moeda!.cor" />
                <span class="min-w-0">{{ campo.moeda!.nome }}</span>
              </label>
              <input pInputText class="w-full" inputmode="numeric" autocomplete="off" [id]="campo.id"
                [value]="textos()[i]" [invalid]="errado(i)" [attr.aria-invalid]="errado(i) || null"
                [attr.aria-describedby]="errado(i) ? inputId() + '-erro' : null"
                (input)="digitar(i, $any($event.target).value)" (blur)="tocou()" />
            </div>
          }
        </div>
      </div>
    } @else {
      <div class="flex flex-column gap-2">
        <label class="font-semibold" [for]="inputId()">{{ rotuloUnico() }}</label>
        <input pInputText class="w-full" inputmode="numeric" autocomplete="off" [id]="inputId()"
          [value]="textos()[0]" [invalid]="errado(0)" [attr.aria-invalid]="errado(0) || null"
          [attr.aria-describedby]="errado(0) ? inputId() + '-erro' : null"
          (input)="digitar(0, $any($event.target).value)" (blur)="tocou()" />
      </div>
    }
    @if (erro(); as mensagem) {
      <small role="alert" class="erro block mt-2" [id]="inputId() + '-erro'">{{ mensagem }}</small>
    }
  `,
})
export class CampoPrecoComponent implements ControlValueAccessor, Validator {
  inputId = input.required<string>();
  rotulo = input('Valor');
  moedas = input<MoedaConfig[]>([]);

  private readonly marcada = computed(() => this.moedas().find((m) => m.precoCatalogo) ?? null);

  protected readonly campos = computed<CampoDeMoeda[]>(() => {
    const marcada = this.marcada();
    const base = marcada?.valorBase;
    if (!base) return [{ id: this.inputId(), moeda: marcada, vale: 1 }];
    return this.moedas()
      .filter((m) => m === marcada || (m.valorBase ?? 0) > base)
      .sort((a, b) => b.valorBase! - a.valorBase!)
      .map((moeda) => ({ id: `${this.inputId()}-${moeda.id}`, moeda, vale: moeda.valorBase! / base }));
  });
  protected readonly dividido = computed(() => this.campos().length > 1);
  protected readonly rotuloUnico = computed(() => {
    const nome = this.marcada()?.nome;
    return nome ? `${this.rotulo()} (${nome})` : this.rotulo();
  });

  /** O último preço válido, na moeda do catálogo; `escrito` só avisa que veio um novo do formulário */
  private atual: number | null = null;
  private digitado = false;
  private readonly escrito = signal({});
  /** Muda com o item ou com as moedas; o que se digita fica como foi digitado */
  protected readonly textos = linkedSignal<{ campos: CampoDeMoeda[]; escrito: object }, string[]>({
    source: () => ({ campos: this.campos(), escrito: this.escrito() }),
    computation: ({ campos, escrito }, antes) => {
      // As moedas chegaram com o preço já mexido: fica o que a pessoa escreveu
      if (antes && this.digitado && antes.source.escrito === escrito) {
        const textos = new Map(antes.source.campos.map((c, i) => [c.id, antes.value[i]]));
        if (campos.some((c) => textos.has(c.id))) return campos.map((c) => textos.get(c.id) ?? '');
      }
      return this.dividir(campos);
    },
  });

  private readonly quantias = computed(() => this.textos().map((t) => lerQuantia(t, Infinity)));
  private readonly soma = computed(() =>
    this.quantias().reduce<number>((soma, q, i) => soma + (q ?? 0) * (this.campos()[i]?.vale ?? 0), 0),
  );
  private readonly passou = computed(() => this.soma() > MAXIMO);
  protected readonly erro = computed(() => {
    if (this.quantias().includes(null)) return 'Use número inteiro, sem vírgula, como 1500 ou 1.500.';
    return this.passou() ? `O preço máximo é ${precoEmMoedas(MAXIMO, this.moedas())}.` : '';
  });

  private mudou: (valor: number | null) => void = () => {};
  protected tocou: () => void = () => {};
  private revalidar: () => void = () => {};

  constructor() {
    // Trocado por fora (outro item, moedas que chegaram): o formulário recebe o valor e confere de novo
    effect(() => {
      this.erro();
      this.soma();
      untracked(() => {
        if (this.digitado) this.entregar();
        this.revalidar();
      });
    });
  }

  writeValue(valor: number | null | undefined): void {
    this.atual = valor ?? null;
    this.digitado = false;
    this.escrito.set({});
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

  validate(): ValidationErrors | null {
    return this.erro() ? { preco: true } : null;
  }

  protected errado(i: number): boolean {
    const quantia = this.quantias()[i];
    // Passou do limite: todos os preenchidos contam para a soma
    return quantia === null || (!!quantia && this.passou() && !this.quantias().includes(null));
  }

  protected digitar(i: number, texto: string): void {
    this.textos.update((textos) => textos.map((t, j) => (j === i ? texto : t)));
    this.digitado = true;
    if (this.erro()) this.revalidar();
    else this.entregar(true);
  }

  private entregar(sempre = false): void {
    if (this.erro()) return;
    const valor = this.textos().some((t) => t.trim()) ? this.soma() : null;
    if (!sempre && valor === this.atual) return;
    this.atual = valor;
    this.mudou(valor);
  }

  private dividir(campos: CampoDeMoeda[]): string[] {
    let resto = this.atual;
    if (resto === null) return campos.map(() => '');
    return campos.map(({ vale }, i) => {
      const quantidade = Math.floor(resto! / vale);
      resto! -= quantidade * vale;
      // Zero só aparece se o preço inteiro for zero, e na moeda do catálogo
      return quantidade || (this.atual === 0 && i === campos.length - 1) ? quantidade.toLocaleString('pt-BR') : '';
    });
  }
}
