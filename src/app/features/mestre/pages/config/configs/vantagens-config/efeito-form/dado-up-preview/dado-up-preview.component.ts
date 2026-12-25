import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SliderModule } from '@openng/optimus-ui/slider';
import { TagModule } from '@openng/optimus-ui/tag';

import { DadoProspeccaoConfig } from '@core/models/config.models';

/**
 * DadoUpPreviewComponent
 *
 * Exibe visualmente a sequência de dados de prospecção para o tipo
 * de efeito DADO_UP. O Mestre pode simular o dado que o personagem
 * teria em cada nível da vantagem através do slider de preview.
 *
 * - Dado correspondente ao nível de preview recebe classe "dado-ativo"
 * - Quando o nível excede a quantidade de dados na sequência, o último
 *   dado recebe a classe "dado-cap" (indica teto da progressão)
 */
@Component({
  selector: 'app-dado-up-preview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    SliderModule,
    TagModule,
  ],
  template: `
    <div class="flex flex-column gap-3">

      <p class="m-0 text-sm text-color-secondary">
        Cada nível desta vantagem avança uma posição na sequência abaixo.
        O personagem usa o dado do nível atual da vantagem.
      </p>

      @if (sequencia().length === 0) {
        <div class="flex align-items-start gap-2 p-3 border-round surface-100">
          <i class="pi pi-exclamation-circle text-orange-400 mt-1"></i>
          <p class="m-0 text-sm text-color-secondary">
            Configure os dados de prospecção no jogo para visualizar a sequência.
          </p>
        </div>
      } @else {

        <!-- Sequência visual de dados -->
        <div class="flex flex-wrap gap-2">
          @for (dado of sequencia(); track dado.id; let i = $index) {
            <div
              class="dado-item flex flex-column align-items-center gap-1 p-2 border-round border-1 cursor-default flex-shrink-0"
              [class.dado-ativo]="isDadoAtivo(i)"
              [class.dado-cap]="isDadoCap(i)"
              [style.min-width.rem]="4"
              [attr.title]="dado.nome"
            >
              <span class="font-bold text-lg">d{{ dado.numeroFaces }}</span>
              <span class="text-xs text-color-secondary">Nível {{ i + 1 }}</span>
              @if (isDadoCap(i)) {
                <span class="text-sm font-semibold">máx</span>
              }
            </div>
          }
        </div>

        <!-- Slider de preview -->
        <div class="flex flex-column gap-2">
          <div class="flex justify-content-between align-items-center">
            <span class="text-sm font-semibold">Simular nível {{ nivelPreview() }}</span>
            @if (texto()) {
              <p-tag [value]="texto()" severity="success" />
            }
          </div>
          <p-slider
            [(ngModel)]="nivelPreviewModel"
            [min]="1"
            [max]="nivelMaximo()"
            (onChange)="onNivelChange($event.value ?? 1)"
          />
          <small class="text-color-secondary">
            Arraste para simular o dado em diferentes níveis da vantagem.
          </small>
        </div>

      }

    </div>
  `,
  styles: [`
    .dado-item {
      border-color: var(--app-surface-border);
      background: transparent;
      transition: border-color 0.2s, background 0.2s;
    }

    .dado-ativo {
      border-color: var(--p-primary-color) !important;
      background: color-mix(in srgb, var(--p-primary-color) 10%, transparent) !important;
      color: var(--app-texto);

      span.font-bold {
        color: var(--app-texto);
      }
    }

    .dado-cap {
      border-color: var(--p-orange-400) !important;
      background: color-mix(in srgb, var(--p-orange-400) 10%, transparent) !important;
    }
  `],
})
export class DadoUpPreviewComponent {
  dadosOrdenados = input.required<DadoProspeccaoConfig[]>();
  nivelMaximo    = input<number>(10);
  /** Sequência própria do efeito; vazia usa os dados do jogo */
  faces          = input<number[]>([]);
  reinicia       = input(false);

  protected readonly sequencia = computed<{ id: number; nome: string; numeroFaces: number }[]>(() =>
    this.faces().length
      ? this.faces().map((f, i) => ({ id: i, nome: `d${f}`, numeroFaces: f }))
      : this.dadosOrdenados());

  private indice(): number {
    const tamanho = this.sequencia().length;
    const n = this.nivelPreview() - 1;
    return this.reinicia() ? n % tamanho : Math.min(n, tamanho - 1);
  }

  /** O que o personagem rola no nível simulado, pela mesma regra do servidor */
  readonly texto = computed(() => {
    const seq = this.sequencia();
    if (!seq.length) return '';
    const voltas = this.reinicia() ? Math.floor((this.nivelPreview() - 1) / seq.length) : 0;
    const resto = `1D${seq[this.indice()].numeroFaces}`;
    return voltas ? `${voltas}D${seq[seq.length - 1].numeroFaces} + ${resto}` : resto;
  });

  nivelPreview      = signal<number>(1);
  nivelPreviewModel = 1;

  /**
   * Dado resultante para o nível de preview atual.
   * Retorna o dado na posição (nivelPreview - 1), com clamp no último elemento.
   */
  dadoAtual = computed(() => (this.sequencia().length ? this.sequencia()[this.indice()] : null));

  /**
   * Retorna true se o dado na posição i é o correspondente ao nível de preview.
   */
  isDadoAtivo(i: number): boolean {
    return this.sequencia().length > 0 && i === this.indice();
  }

  /**
   * Retorna true se o dado está na última posição E o nível de preview
   * excede o total de dados (teto da progressão, quando não recomeça).
   */
  isDadoCap(i: number): boolean {
    const total = this.sequencia().length;
    return !this.reinicia() && i === total - 1 && this.nivelPreview() > total;
  }

  onNivelChange(nivel: number): void {
    this.nivelPreview.set(nivel);
  }
}
