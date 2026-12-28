import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import type { Jogada, JogadaAVista } from '@core/models/mesa.model';
import { MesaStore } from './mesa.store';

/** Uma jogada: quem, o teste, a conta e o total */
@Component({
  selector: 'app-linha-da-jogada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="linha flex align-items-center justify-content-between gap-3 py-2 border-bottom-1 surface-border">
      <div class="quem-fez flex-1">
        <div class="titulo text-base font-semibold" [class.line-through]="jogada().anulada">{{ titulo() }}</div>
        @if (conta(); as texto) {
          <div class="conta text-sm text-color-secondary" [class.line-through]="jogada().anulada">{{ texto }}</div>
        }
        @if (jogada().anulada) {
          <div class="text-sm">{{ anulacao() }}</div>
        }
        @if (segredo(); as aviso) {
          <div class="text-sm text-color-secondary">{{ aviso }}</div>
        }
      </div>
      @if (jogada().anulada) {
        <span class="p-hidden-accessible">Anulada</span>
      }
      @if (!rolando()) {
        <div class="total text-2xl font-semibold" [class.line-through]="jogada().anulada">{{ jogada().total }}</div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .linha {
      min-height: 4rem;
    }

    .quem-fez {
      min-width: 0;
      overflow-wrap: anywhere;
    }
  `],
})
export class LinhaDaJogadaComponent {
  readonly jogada = input.required<Jogada>();
  readonly mestre = input(false);

  /** Perguntado à mesa, e não recebido: nenhuma lista esquece de esconder o total */
  private readonly store = inject(MesaStore, { optional: true });
  protected readonly rolando = computed(() => !!this.store?.rolando().has(this.jogada().id));

  /** Nula quando o jogador só recebeu o total */
  private readonly aVista = computed<JogadaAVista | null>(() => {
    const j = this.jogada();
    return j.soTotal ? null : j;
  });

  protected readonly titulo = computed(() => {
    if (this.rolando()) return `${this.jogada().quem} está rolando…`;
    const j = this.aVista();
    return j ? `${j.quem} · ${j.titulo}` : this.jogada().quem;
  });

  protected readonly conta = computed(() => {
    const j = this.aVista();
    if (!j || this.rolando()) return null;
    const dados = j.dados
      .map((d) => `d${d.faces} ${d.valor}${d.nome ? ` (${d.nome})` : ''}`)
      .join(' + ');
    const somas = [j.bonus, j.ajuste]
      .filter((n) => n !== 0)
      .map((n) => (n > 0 ? ` + ${n}` : ` − ${-n}`))
      .join('');
    const primeiro = j.dados[0];
    const natural = j.tipo !== 'LIVRE' && primeiro?.faces === 20 && (primeiro.valor === 20 || primeiro.valor === 1)
      ? `${primeiro.valor} natural`
      : null;
    return [dados + somas, natural, j.sorte ? 'Número da sorte!' : null, j.fisico ? 'dado físico' : null]
      .filter(Boolean)
      .join(' · ');
  });

  protected readonly anulacao = computed(() => {
    const motivo = this.aVista()?.motivo;
    return motivo ? `Anulada: ${motivo}` : 'Anulada';
  });

  protected readonly segredo = computed(() => {
    if (!this.mestre()) return null;
    switch (this.aVista()?.visibilidade) {
      case 'ESCONDIDA': return 'Só você vê';
      case 'SO_TOTAL': return 'Os jogadores veem só o total';
      default: return null;
    }
  });
}
