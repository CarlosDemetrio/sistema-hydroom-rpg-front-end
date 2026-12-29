import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ProgressBarModule } from 'primeng/progressbar';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import type { AjudaChave } from '@shared/ajuda/ajuda.textos';

export interface Vital {
  nome: string;
  antes: number;
  depois: number;
}

const pontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;

/** Vida e Essência têm sempre a mesma cor no app */
export const CORES_DOS_VITAIS: Record<string, string> = {
  Vida: 'var(--app-vida)',
  Essência: 'var(--app-essencia)',
};

/**
 * O placar de pontos, o mesmo em toda tela: quanto foi gasto, de quanto, e quanto sobra ou passou.
 * Fica preso no topo enquanto a lista rola.
 */
@Component({
  selector: 'app-barra-saldo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProgressBarModule, AjudaComponent],
  styles: `
    :host {
      display: block;
      position: sticky;
      top: var(--placar-topo, 0);
      z-index: 2;
      padding: 8px 0;
      background: var(--placar-fundo, var(--p-content-background));
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .titulo {
      font-family: var(--app-fonte-titulo);
      font-size: 24px;
      line-height: 1.2;
    }

    .conta {
      font-variant-numeric: tabular-nums;
    }

    @media (min-width: 768px) {
      .titulo {
        font-size: 30px;
      }
    }
  `,
  template: `
    <div class="flex flex-wrap align-items-center justify-content-between column-gap-3">
      <div class="flex align-items-center">
        @if (titulo(); as nomeDoPasso) {
          <h2 class="titulo m-0">{{ nomeDoPasso }}</h2>
        } @else {
          <span class="text-sm text-color-secondary">Pontos de {{ tipo() }}</span>
        }
        <ng-content select="[ajuda]">
          <app-ajuda [chave]="ajuda()" />
        </ng-content>
      </div>
      <div class="conta flex flex-wrap align-items-baseline column-gap-1" role="status" data-testid="saldo">
        @if (vazio()) {
          <span>Sem pontos para distribuir</span>
        } @else {
          <span>Gastos <strong>{{ gastos() }}</strong> de {{ total() }} ·</span>&ngsp;
          <strong class="text-2xl md:text-4xl" [style.color]="excesso() ? 'var(--app-perda)' : null">
            @if (excesso()) {
              <i class="pi pi-exclamation-triangle text-xl" aria-hidden="true"></i>&ngsp;
            }
            {{ resto() }}
          </strong>
        }
      </div>
    </div>
    @if (total() > 0) {
      <p-progressbar [value]="usado()" [showValue]="false" [style]="{ height: '6px' }" ariaLabel="Pontos usados" />
    }
    @if (apoio(); as frase) {
      <div class="text-sm mt-1" [class.text-color-secondary]="!excesso()" [style.color]="excesso() ? 'var(--app-perda)' : null">
        {{ frase }}
      </div>
    }
    @if (vitais().length) {
      <div class="flex flex-wrap column-gap-3 text-sm mt-1">
        @for (vital of vitais(); track vital.nome) {
          <span>
            {{ vital.nome }} <strong [style.color]="cores[vital.nome]">{{ vital.depois }}</strong>
            @if (vital.depois !== vital.antes) {
              &ngsp;<span>{{ diferenca(vital) }}</span>
            }
          </span>
        }
      </div>
    }
    <ng-content />
  `,
})
export class BarraSaldoComponent {
  restantes = input.required<number>();
  total = input.required<number>();
  tipo = input<'atributo' | 'aptidão' | 'vantagem'>('atributo');
  vitais = input<Vital[]>([]);
  /** O Mestre liberou: o que passa é informação, não erro */
  semLimite = input(false);
  /** O jogador não tira o que já estava salvo */
  soSobe = input(false);
  /** Com título, o placar é o cabeçalho do passo */
  titulo = input('');
  /** Teto por item, para "até 10 em cada" */
  teto = input<number | null>(null);
  ajuda = input<AjudaChave>('criacao.saldo');

  protected readonly gastos = computed(() => this.total() - this.restantes());
  protected readonly vazio = computed(() => this.total() <= 0 && this.gastos() === 0);
  protected readonly excesso = computed(() => !this.semLimite() && this.restantes() < 0);

  protected readonly resto = computed(() => {
    const n = this.restantes();
    if (n < 0) return `${-n} a mais`;
    return `${n === 1 ? 'Sobra' : 'Sobram'} ${n}`;
  });

  /** Passou: o que fazer. No mais, o que vale saber antes de distribuir */
  protected readonly apoio = computed(() => {
    if (this.excesso()) {
      const quantos = `${pontos(-this.restantes())} de ${this.tipo()}`;
      if (this.soSobe()) return `Passou ${quantos}. O que já estava salvo, só o Mestre tira.`;
      return this.tipo() === 'vantagem' ? `Baixe ou retire vantagens até acertar ${quantos}.` : `Tire ${quantos}.`;
    }
    if (this.semLimite()) return 'Sem limite: pode passar do total.';
    return this.teto() === null ? '' : `Até ${this.teto()} em cada.`;
  });

  protected readonly cores = CORES_DOS_VITAIS;

  protected readonly usado = computed(() => Math.min(100, Math.max(0, (this.gastos() / this.total()) * 100)));

  protected diferenca({ antes, depois }: Vital): string {
    return `${depois > antes ? '▲' : '▼'}${Math.abs(depois - antes)}`;
  }
}
