import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import {
  AvaliacaoResult,
  compilarFormula,
  DIVIDE_POR_ZERO,
  executar,
  FormulaCompilada,
} from './formula-parser';
import { menos } from '@shared/sinal-de-menos';

export interface VariavelDinamica {
  sigla: string;
  label: string;
}

export interface TabelaNiveis {
  variavel: string;
  ate: number;
}

const NOMES_FIXOS: Record<string, string> = {
  total: 'Total',
  nivel: 'Nível',
  base: 'Base',
  custo_base: 'Custo base',
  nivel_vantagem: 'Nível da vantagem',
};

const MAXIMO_LINHAS = 10;

const formatador = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

let proximoId = 0;

/**
 * Editor de fórmulas (DUMB): botões com as variáveis do cálculo, exemplo em frase,
 * tabela por nível opcional e erros em português.
 *
 * ```html
 * <app-formula-editor
 *   [(formula)]="valorFormula"
 *   [variaveisFixas]="['total', 'nivel']"
 *   [variaveisDinamicas]="atributosDoJogo"
 *   [valoresExemplo]="{ total: 20 }"
 *   fraseResultado="o ímpeto é"
 *   textoVazio="Sem fórmula, o ímpeto vale 0."
 *   (validationChange)="onValidationChange($event)"
 * />
 * ```
 */
@Component({
  selector: 'app-formula-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, InputTextModule, MessageModule],
  template: `
    <div class="flex flex-column gap-3 formula-editor">
      <div class="flex flex-column gap-1">
        <label class="font-semibold text-sm" [for]="campoId">{{ label() }}</label>
        <input
          #formulaInput
          pInputText
          [id]="campoId"
          [ngModel]="formula()"
          (ngModelChange)="onFormulaInput($event)"
          [placeholder]="placeholder()"
          [disabled]="disabled()"
          autocapitalize="off"
          autocorrect="off"
          autocomplete="off"
          spellcheck="false"
          inputmode="text"
          style="font-family: var(--rpg-font-mono, monospace);"
          class="w-full"
          [attr.aria-invalid]="!!validationError()"
          [attr.aria-describedby]="validationError() ? campoId + '-erro' : null"
        />
        @if (validationError()) {
          <div [id]="campoId + '-erro'">
            <p-message severity="error" size="small">{{ validationError() }}</p-message>
          </div>
        } @else if (!formula().trim()) {
          @if (textoVazio()) {
            <small class="text-color-secondary">{{ textoVazio() }}</small>
          }
        } @else if (compilada().calcular) {
          <small class="flex align-items-center gap-1 text-color-secondary">
            <i class="pi pi-check" aria-hidden="true"></i> Fórmula válida
          </small>
        }
      </div>

      @if (todasVariaveis().length > 0) {
        <div class="flex flex-column gap-1" data-testid="variaveis">
          <span class="text-sm text-color-secondary">Inserir variável</span>
          <div class="flex flex-wrap gap-2 formula-variaveis">
            @for (variavel of todasVariaveis(); track variavel.sigla) {
              <p-button
                severity="secondary"
                size="small"
                styleClass="formula-botao"
                [label]="rotuloBotao(variavel)"
                [ariaLabel]="'Inserir variável ' + variavel.label"
                [disabled]="disabled()"
                (onClick)="inserirVariavel(variavel.sigla)"
              />
            }
          </div>
        </div>
      }

      <div class="flex flex-column gap-1" data-testid="funcoes">
        <span class="text-sm text-color-secondary">Funções</span>
        <div class="flex flex-wrap gap-2">
          @for (funcao of funcoes; track funcao.rotulo) {
            <p-button
              severity="secondary"
              size="small"
              styleClass="formula-botao"
              [label]="funcao.rotulo"
              [disabled]="disabled()"
              (onClick)="inserirTexto(funcao.texto, funcao.cursor)"
            />
          }
        </div>
      </div>

      @if (formula().trim() && compilada().calcular) {
        <div class="flex flex-column gap-2 border-1 surface-border border-round p-3">
          <span class="text-sm text-color-secondary">Exemplo</span>

          @for (variavel of variaveisDoExemplo(); track variavel.sigla) {
            <div class="flex align-items-center justify-content-between gap-2">
              <span class="min-w-0">{{ nomeNaFrase(variavel.sigla) }}</span>
              <div class="flex align-items-center gap-1 flex-shrink-0">
                <p-button
                  icon="pi pi-minus"
                  severity="secondary"
                  styleClass="formula-botao"
                  [ariaLabel]="'Diminuir ' + nomeNaFrase(variavel.sigla)"
                  (onClick)="setPreviewValue(variavel.sigla, getPreviewValue(variavel.sigla) - 1)"
                />
                <input
                  pInputText
                  type="number"
                  inputmode="decimal"
                  class="formula-valor text-center"
                  [attr.aria-label]="'Valor de exemplo: ' + nomeNaFrase(variavel.sigla)"
                  [ngModel]="valorNoCampo(variavel.sigla)"
                  (ngModelChange)="setPreviewValue(variavel.sigla, $event)"
                  (blur)="restaurarValorVazio(variavel.sigla)"
                />
                <p-button
                  icon="pi pi-plus"
                  severity="secondary"
                  styleClass="formula-botao"
                  [ariaLabel]="'Aumentar ' + nomeNaFrase(variavel.sigla)"
                  (onClick)="setPreviewValue(variavel.sigla, getPreviewValue(variavel.sigla) + 1)"
                />
              </div>
            </div>
          }

          @if (linhasTabela().length > 0) {
            <ul class="list-none p-0 m-0 flex flex-wrap gap-3" data-testid="tabela-niveis">
              @for (linha of linhasTabela(); track linha.nivel) {
                <li>Nível {{ linha.nivel }}: <strong>{{ linha.valor }}</strong></li>
              }
            </ul>
          } @else {
            <p class="m-0 font-semibold" aria-live="polite">{{ frase() }}</p>
          }
        </div>
      }

      <details class="text-sm">
        <summary class="formula-ajuda cursor-pointer">Como escrever fórmulas</summary>
        <p class="m-0 text-color-secondary line-height-3">
          Use + − * / ^ % e parênteses. Funções: min(a, b), max(a, b), floor, ceil, abs e sqrt.
          Decimais com ponto (1.5). Ex.: total / 3 · min(total / 20, 3)
        </p>
      </details>
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    :host ::ng-deep .formula-botao { min-height: 44px; min-width: 44px; max-width: 100%; overflow-wrap: anywhere; }
    /* Com muitos atributos, o exemplo continua perto do campo; a linha cortada indica a rolagem. */
    .formula-variaveis { max-height: 12.5rem; overflow-y: auto; }
    .formula-valor { width: 5rem; min-height: 44px; }
    .formula-ajuda { line-height: 44px; }
    .min-w-0 { min-width: 0; overflow-wrap: anywhere; }
  `,
})
export class FormulaEditorComponent {
  formula = model<string>('');
  variaveisFixas = input<string[]>([]);
  variaveisDinamicas = input<VariavelDinamica[]>([]);
  placeholder = input<string>('Ex: FOR + AGI / 2');
  label = input<string>('Fórmula');
  disabled = input<boolean>(false);
  valoresExemplo = input<Record<string, number>>({});
  fraseResultado = input<string>('o resultado é');
  tabelaNiveis = input<TabelaNiveis | undefined>(undefined);
  textoVazio = input<string>('');
  /** Custo de vantagem: o back arredonda para cima. */
  arredondarParaCima = input<boolean>(false);
  validationChange = output<boolean>();

  protected readonly campoId = `formula-editor-${proximoId++}`;
  protected readonly funcoes = [
    { rotulo: 'min( , )', texto: 'min(, )', cursor: 4 },
    { rotulo: 'max( , )', texto: 'max(, )', cursor: 4 },
    { rotulo: 'floor( )', texto: 'floor()', cursor: 6 },
  ];

  private formulaInputRef = viewChild<ElementRef<HTMLInputElement>>('formulaInput');

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  /** Fórmula e variáveis já tratadas, para o effect não atropelar a digitação. */
  private tratada: string | null = null;
  protected validationError = signal<string | null>(null);
  private previewValues = signal<Record<string, number | null>>({});

  protected todasVariaveis = computed<VariavelDinamica[]>(() => {
    const fixas = this.variaveisFixas().map((s) => ({ sigla: s, label: NOMES_FIXOS[s] ?? s }));
    return [...fixas, ...this.variaveisDinamicas()];
  });

  protected compilada = computed<FormulaCompilada>(() =>
    compilarFormula(this.formula(), this.todasVariaveis().map((v) => v.sigla)),
  );

  private valores = computed<Record<string, number>>(() =>
    Object.fromEntries(this.todasVariaveis().map((v) => [v.sigla, this.getPreviewValue(v.sigla)])),
  );

  protected previewResult = computed<AvaliacaoResult>(() => {
    if (!this.formula().trim()) return { ok: false };
    return executar(this.compilada(), this.valores(), this.arredondarParaCima());
  });

  protected variaveisDoExemplo = computed<VariavelDinamica[]>(() => {
    const usadas = this.compilada().usadas;
    const variavelDaTabela = this.tabelaNiveis()?.variavel;
    return usadas
      .filter((s) => s !== variavelDaTabela)
      .map((s) => this.todasVariaveis().find((v) => v.sigla === s)!);
  });

  protected frase = computed<string>(() => {
    const { ok, resultado, erro } = this.previewResult();
    if (!ok) return erro === DIVIDE_POR_ZERO ? 'Com esses valores, a conta divide por zero.' : (erro ?? '');

    const partes = this.variaveisDoExemplo().map(
      (v) => `${this.nomeNaFrase(v.sigla)} ${formatador.format(this.getPreviewValue(v.sigla))}`,
    );
    const inicio = partes.length
      ? `Com ${[partes.slice(0, -1).join(', '), partes.at(-1)].filter(Boolean).join(' e ')}, ${this.fraseResultado()}`
      : this.fraseResultado().charAt(0).toUpperCase() + this.fraseResultado().slice(1);
    return `${inicio} ${menos(formatador.format(resultado!))}.`;
  });

  protected linhasTabela = computed<{ nivel: number; valor: string }[]>(() => {
    const tabela = this.tabelaNiveis();
    if (!tabela || !this.formula().trim()) return [];

    const quantidade = Math.max(0, Math.min(tabela.ate, MAXIMO_LINHAS));
    return Array.from({ length: quantidade }, (_, i) => {
      const nivel = i + 1;
      const valores = { ...this.valores(), [tabela.variavel]: nivel };
      const r = executar(this.compilada(), valores, this.arredondarParaCima());
      return { nivel, valor: r.ok ? menos(formatador.format(r.resultado!)) : '—' };
    });
  });

  constructor() {
    // Fórmula carregada de fora (abrir a edição) ou variáveis que chegaram depois.
    effect(() => {
      const chave = this.chave(this.formula());
      if (chave !== this.tratada) untracked(() => this.validarFormula(this.formula()));
    });
    inject(DestroyRef).onDestroy(() => this.cancelarEspera());
  }

  protected rotuloBotao(v: VariavelDinamica): string {
    const ehFixa = this.variaveisFixas().includes(v.sigla);
    return ehFixa ? v.label : `${v.sigla} ${v.label}`;
  }

  /** Atributos aparecem pela sigla; as variáveis do sistema, pelo nome. */
  protected nomeNaFrase(sigla: string): string {
    return NOMES_FIXOS[sigla]?.toLowerCase() ?? sigla;
  }

  protected onFormulaInput(value: string): void {
    this.cancelarEspera();
    this.tratada = this.chave(value);
    this.formula.set(value);

    if (!value.trim()) {
      this.validarFormula(value);
      return;
    }

    this.debounceTimer = setTimeout(() => this.validarFormula(value), 600);
  }

  protected inserirVariavel(sigla: string): void {
    this.inserirTexto(sigla, sigla.length);
  }

  protected inserirTexto(texto: string, cursor: number): void {
    if (this.disabled()) return;

    const campo = this.formulaInputRef()?.nativeElement;
    const atual = this.formula();
    const inicio = campo?.selectionStart ?? atual.length;
    const fim = campo?.selectionEnd ?? atual.length;
    const antes = atual.substring(0, inicio);
    const separador = /[\p{L}\p{N}_)]$/u.test(antes) ? ' ' : '';

    this.formula.set(antes + separador + texto + atual.substring(fim));

    if (campo) {
      requestAnimationFrame(() => {
        campo.focus();
        const posicao = inicio + separador.length + cursor;
        campo.setSelectionRange(posicao, posicao);
      });
    }

    this.cancelarEspera();
    this.validarFormula(this.formula());
  }

  protected getPreviewValue(sigla: string): number {
    return (
      this.previewValues()[sigla] ??
      this.valoresExemplo()[sigla] ??
      (sigla.startsWith('nivel') ? 1 : 10)
    );
  }

  /** Vazio enquanto se digita outro valor; a conta segue com o inicial. */
  protected valorNoCampo(sigla: string): number | null {
    return this.previewValues()[sigla] === null ? null : this.getPreviewValue(sigla);
  }

  protected setPreviewValue(sigla: string, valor: number | null): void {
    this.previewValues.update((prev) => ({ ...prev, [sigla]: valor }));
  }

  protected restaurarValorVazio(sigla: string): void {
    if (this.previewValues()[sigla] !== null) return;
    this.previewValues.update((prev) => {
      const novo = { ...prev };
      delete novo[sigla];
      return novo;
    });
  }

  private chave(formula: string): string {
    return JSON.stringify([formula, this.todasVariaveis().map((v) => v.sigla)]);
  }

  private cancelarEspera(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
  }

  private validarFormula(formula: string): void {
    this.tratada = this.chave(formula);
    const erro = formula.trim()
      ? (compilarFormula(formula, this.todasVariaveis().map((v) => v.sigla)).erro ?? null)
      : null;
    this.validationError.set(erro);
    this.validationChange.emit(erro === null);
  }
}
