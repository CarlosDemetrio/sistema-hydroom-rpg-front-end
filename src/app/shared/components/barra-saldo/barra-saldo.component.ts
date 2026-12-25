import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ProgressBarModule } from '@openng/optimus-ui/progressbar';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';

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

/** Saldo de pontos preso no topo enquanto a lista rola */
@Component({
  selector: 'app-barra-saldo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProgressBarModule, AjudaComponent],
  styles: `
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 2;
      padding: 8px 12px;
      background: var(--p-content-background);
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .titulo {
      font-family: var(--app-fonte-titulo);
      font-size: 24px;
      line-height: 1.2;
    }

    .numero {
      font-size: 30px;
      font-weight: 600;
    }

    @media (min-width: 768px) {
      .titulo {
        font-size: 30px;
      }

      .numero {
        font-size: 48px;
      }
    }
  `,
  template: `
    @if (titulo(); as nomeDoPasso) {
      <div class="flex align-items-center justify-content-between gap-2">
        <div class="flex align-items-center flex-shrink-0">
          <h2 class="titulo m-0">{{ nomeDoPasso }}</h2>
          <ng-content select="[ajuda]" />
        </div>
        <div class="flex align-items-center justify-content-end gap-2 min-w-0" role="status">
          @if (excesso()) {
            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          }
          @if (total() > 0 || semLimite()) {
            <span class="numero">{{ numero() }}</span>&ngsp;
          }
          <span class="text-sm line-height-2">
            <span class="block">{{ legenda() }}</span>&ngsp;
            <span class="block text-color-secondary">{{ complemento() }}</span>
          </span>
        </div>
      </div>
    } @else {
    <div class="text-sm text-color-secondary">{{ rotulo() }}</div>
    <div class="flex align-items-center gap-1">
      <span class="font-bold text-lg" role="status">
        @if (excesso()) {
          <i class="pi pi-exclamation-triangle mr-1" aria-hidden="true"></i>
        }
        {{ saldo() }}
      </span>
      <app-ajuda chave="criacao.saldo" />
    </div>
    @if (total() > 0 && !semLimite()) {
      <p-progressbar
        [value]="usado()"
        [showValue]="false"
        [style]="{ height: '0.5rem' }"
        ariaLabel="Pontos usados"
      />
    }
    }
    @if (vitais().length) {
      <div class="flex flex-wrap column-gap-3 text-sm mt-2">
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
  /** Linha de cima, ex.: "Limite por atributo: 10" */
  rotulo = input.required<string>();
  vitais = input<Vital[]>([]);
  /** NPC: o saldo só informa */
  semLimite = input(false);
  /** Com título, o saldo vira o cabeçalho do passo: número grande ao lado */
  titulo = input('');
  /** Teto por item, para "até 10 em cada" */
  teto = input<number | null>(null);

  protected readonly numero = computed(() => {
    const restantes = this.restantes();
    if (this.semLimite()) return this.total() - restantes;
    return Math.abs(restantes);
  });

  protected readonly legenda = computed(() => {
    const n = this.numero();
    const um = n === 1;
    if (this.semLimite()) return um ? 'ponto gasto' : 'pontos gastos';
    if (this.restantes() < 0) return `${um ? 'ponto' : 'pontos'} a mais`;
    if (this.total() <= 0) return 'Sem pontos para distribuir';
    return `${um ? 'ponto' : 'pontos'} para usar`;
  });

  protected readonly complemento = computed(() => {
    const teto = this.teto();
    const cada = teto === null ? '' : `até ${teto} em cada`;
    if (this.semLimite()) {
      return [`sugerido: ${this.total()}`, cada && `${cada} (sugestão)`].filter(Boolean).join(', ');
    }
    return [this.total() > 0 ? `de ${this.total()}` : '', cada].filter(Boolean).join(', ');
  });

  protected readonly cores = CORES_DOS_VITAIS;

  protected readonly excesso = computed(() => !this.semLimite() && this.restantes() < 0);

  protected readonly saldo = computed(() => {
    const restantes = this.restantes();
    const total = this.total();
    if (this.semLimite()) return `Gastos: ${total - restantes} (sugerido: ${total})`;
    if (restantes < 0) return `${pontos(-restantes)} a mais do que você tem`;
    if (total <= 0) return 'Sem pontos para distribuir';
    if (restantes === 0) {
      return total === 1 ? 'O único ponto foi usado' : `Todos os ${total} pontos usados`;
    }
    return `${restantes === 1 ? 'Resta' : 'Restam'} ${restantes} de ${pontos(total)}`;
  });

  protected readonly usado = computed(() =>
    Math.min(100, Math.max(0, ((this.total() - this.restantes()) / this.total()) * 100)),
  );

  protected diferenca({ antes, depois }: Vital): string {
    return `${depois > antes ? '▲' : '▼'}${Math.abs(depois - antes)}`;
  }
}
