import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ProgressBarModule } from 'primeng/progressbar';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';

export interface Vital {
  nome: string;
  antes: number;
  depois: number;
}

const pontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;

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
  `,
  template: `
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
    @if (vitais().length) {
      <div class="flex flex-wrap column-gap-3 text-sm mt-2">
        @for (vital of vitais(); track vital.nome) {
          <span>
            {{ vital.nome }} <strong>{{ vital.depois }}</strong>
            @if (vital.depois !== vital.antes) {
              &ngsp;<span>{{ diferenca(vital) }}</span>
            }
          </span>
        }
      </div>
    }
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
