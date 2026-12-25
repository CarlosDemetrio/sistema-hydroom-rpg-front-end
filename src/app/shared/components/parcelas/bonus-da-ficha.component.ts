import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { FichaResumo, OrigemValor } from '@core/models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { NumeroDeTesteComponent } from './numero-de-teste.component';
import { VantagemDaLinha, VantagensDaFichaComponent } from './vantagens-da-ficha.component';

export type { VantagemDaLinha } from './vantagens-da-ficha.component';

/** O número tocado; `contaDoNumero` monta a conta da gaveta a partir dele */
export interface NumeroAberto {
  /** Bônus e aptidão podem ter o mesmo nome */
  tipo: 'BONUS' | 'APTIDAO';
  nome: string;
  total: number;
  origens: OrigemValor[];
}

export interface LeituraDasVantagens {
  estado: 'lendo' | 'erro' | 'ok';
  lista: VantagemDaLinha[];
}

type Secao = 'aptidoes' | 'vantagens';

/** Os bônus de uma ficha na própria linha, com aptidões e vantagens a um toque. */
@Component({
  selector: 'app-bonus-da-ficha',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, NumeroDeTesteComponent, VantagensDaFichaComponent],
  template: `
    <div class="flex flex-column gap-3">
      @if (bonus().length) {
        <ul class="bonus list-none p-0 m-0">
          @for (b of bonus(); track b.nome) {
            <li class="min-w-0 text-center">
              <app-numero-de-teste [nome]="b.nome" [valor]="b.total" [dado]="dado()" (abrir)="abrir.emit(b)" />
              <span class="block mt-1 text-sm text-color-secondary nome">{{ b.nome }}</span>
            </li>
          }
        </ul>
      } @else {
        <p class="m-0 text-sm text-color-secondary">Este jogo ainda não tem bônus configurados.</p>
      }

      @if (aptidoes().length || vantagens()) {
        <div class="flex flex-wrap align-items-center gap-2">
          @if (aptidoes().length) {
            <button pButton type="button" severity="secondary" [text]="true" class="gap-2" style="min-height: 44px"
              [attr.aria-expanded]="aberta() === 'aptidoes'" (click)="alternar('aptidoes')">
              <i [class]="seta('aptidoes')" aria-hidden="true"></i><span>Aptidões ({{ aptidoes().length }})</span>
            </button>
          }
          @if (vantagens(); as v) {
            @if (v.estado === 'lendo') {
              <button pButton type="button" severity="secondary" [text]="true" class="gap-2" style="min-height: 44px"
                [disabled]="true" [attr.aria-expanded]="aberta() === 'vantagens'">
                <i [class]="seta('vantagens')" aria-hidden="true"></i><span>Vantagens</span>
              </button>
            } @else if (v.estado === 'erro') {
              <span class="text-sm text-color-secondary" role="alert">Vantagens não carregaram</span>
              <button pButton type="button" severity="secondary" [text]="true" style="min-height: 44px"
                (click)="lerVantagens.emit()">Tentar de novo</button>
            } @else if (v.lista.length) {
              <button pButton type="button" severity="secondary" [text]="true" class="gap-2" style="min-height: 44px"
                [attr.aria-expanded]="aberta() === 'vantagens'" (click)="alternar('vantagens')">
                <i [class]="seta('vantagens')" aria-hidden="true"></i><span>Vantagens ({{ v.lista.length }})</span>
              </button>
            } @else {
              <span class="text-sm text-color-secondary">Nenhuma vantagem</span>
            }
          }
        </div>
      }

      @if (aberta() === 'aptidoes' && aptidoes().length) {
        <ul class="aptidoes list-none p-0 m-0">
          @for (a of aptidoesAVista(); track a.nome) {
            <li class="flex align-items-center gap-2 min-w-0">
              <span class="flex-1 min-w-0 text-base nome">{{ a.nome }}</span>
              <app-numero-de-teste class="flex-shrink-0" style="width: 76px" [nome]="a.nome" [valor]="a.total"
                [dado]="dado()" [compacto]="true" (abrir)="abrir.emit(a)" />
            </li>
          }
        </ul>
        @if (haEscondidas()) {
          <button pButton type="button" severity="secondary" [text]="true" class="align-self-start" style="min-height: 44px"
            [attr.aria-expanded]="todas()" (click)="todas.set(!todas())">
            {{ todas() ? 'Mostrar só as que somam' : 'Ver as ' + aptidoes().length + ' aptidões' }}
          </button>
        }
      }

      @if (aberta() === 'vantagens' && vantagens()?.lista?.length) {
        <app-vantagens-da-ficha [lista]="vantagens()!.lista" />
      }
    </div>
  `,
  styles: `
    .bonus { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 7px; }
    @media (min-width: 768px) { .bonus { grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); } }
    .aptidoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 168px), 1fr)); gap: 4px 14px; }
    .nome { overflow-wrap: break-word; hyphens: auto; }
    /* Tela grande: coluna larga o bastante para a palavra inteira */
    @media (min-width: 768px) {
      .aptidoes { grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
      .aptidoes .nome { hyphens: manual; }
    }
    @media (min-width: 1440px) {
      .aptidoes { grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); }
    }
  `,
})
export class BonusDaFichaComponent {
  readonly resumo = input.required<FichaResumo>();
  readonly jogoId = input.required<number>();
  /** Nulo: sem o botão. Quem lê é a tela */
  readonly vantagens = input<LeituraDasVantagens | null>(null);
  readonly abrir = output<NumeroAberto>();
  readonly lerVantagens = output<void>();

  private readonly partes = inject(PartesJogoService);
  protected readonly dado = computed(() => this.partes.dadoDosTestes(this.jogoId()));

  /** A ordem é a do servidor, que é a do jogo */
  protected readonly bonus = computed<NumeroAberto[]>(() => {
    const { bonusTotais, origens } = this.resumo();
    return Object.entries(bonusTotais).map(([nome, total]) =>
      ({ tipo: 'BONUS', nome, total, origens: origens?.bonus?.find((b) => b.nome === nome)?.origens ?? [] }));
  });
  protected readonly aptidoes = computed<NumeroAberto[]>(() =>
    this.partes.ligada('APTIDOES', this.jogoId())
      ? (this.resumo().origens?.aptidoes ?? []).map(({ nome, total, origens }) => ({ tipo: 'APTIDAO', nome, total, origens }))
      : []);

  protected readonly aberta = signal<Secao | null>(null);
  protected readonly todas = signal(false);
  private readonly queSomam = computed(() => this.aptidoes().filter((a) => a.total !== 0));
  protected readonly haEscondidas = computed(() =>
    this.aptidoes().length > 8 && this.queSomam().length > 0 && this.queSomam().length < this.aptidoes().length);
  protected readonly aptidoesAVista = computed(() =>
    this.todas() || !this.haEscondidas() ? this.aptidoes() : this.queSomam());

  protected alternar(secao: Secao): void {
    this.aberta.update((atual) => (atual === secao ? null : secao));
  }

  protected seta(secao: Secao): string {
    return this.aberta() === secao ? 'pi pi-chevron-down' : 'pi pi-chevron-right';
  }
}
