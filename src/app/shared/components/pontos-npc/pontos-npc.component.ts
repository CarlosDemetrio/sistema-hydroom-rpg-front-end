import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { BonusAMais, PontosDaFicha } from '@core/models/ficha.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { comSinal } from '@shared/components/parcelas/parcelas.component';

export interface PontosAMais {
  tipo: 'atributo' | 'aptidão' | 'vantagem';
  doJogador: number;
  gastos: number;
}

/** `naTela` troca o gasto gravado pelo que o Mestre está mexendo */
export function linhasAMais(
  pontos: PontosDaFicha | null | undefined,
  naTela: { atributo?: number; aptidao?: number; vantagem?: number } = {},
): PontosAMais[] {
  const linhas = [
    { tipo: 'atributo' as const, saldo: pontos?.atributo, gastos: naTela.atributo },
    { tipo: 'aptidão' as const, saldo: pontos?.aptidao, gastos: naTela.aptidao },
    { tipo: 'vantagem' as const, saldo: pontos?.vantagem, gastos: naTela.vantagem },
  ];
  return linhas.flatMap(({ tipo, saldo, gastos }) =>
    saldo?.doJogador == null ? [] : [{ tipo, doJogador: saldo.doJogador, gastos: gastos ?? saldo.gastos }]);
}

const ORIGENS = { DIFICULDADE: 'da dificuldade', RENASCIMENTOS: 'dos renascimentos' } as const;

/**
 * Só para o Mestre: o interruptor "Sem limite de pontos" e quanto o NPC (ou companheiro) tem a mais
 * que um jogador igual a ele.
 */
@Component({
  selector: 'app-pontos-npc',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ToggleSwitchModule, AjudaComponent],
  template: `
    <div class="flex align-items-center gap-2">
      <p-toggleswitch
        [inputId]="inputId()"
        [ngModel]="semLimite()"
        (ngModelChange)="semLimiteMudou.emit($event)"
        [disabled]="salvando()"
      />
      <label [for]="inputId()" class="flex align-items-center" style="min-height: 44px">Sem limite de pontos</label>
      <app-ajuda chave="npc.semLimite" />
    </div>
    @if (linhas().length) {
      <div data-testid="a-mais" aria-live="polite">
        <div class="flex align-items-center text-sm text-color-secondary">
          <span>Comparado a um jogador</span>
          <app-ajuda chave="npc.aMais" />
        </div>
        <ul class="list-none m-0 p-0">
          @for (linha of frases(); track linha.tipo) {
            <li class="mb-2">
              {{ linha.jogador }} {{ linha.dele }} <strong class="white-space-nowrap">{{ linha.diferenca }}</strong>
            </li>
          }
        </ul>
        @if (bonus(); as frase) {
          <p class="m-0 text-sm text-color-secondary">{{ frase }}</p>
        }
      </div>
    }
  `,
})
export class PontosNpcComponent {
  semLimite = input.required<boolean>();
  salvando = input(false);
  nivel = input(1);
  linhas = input<PontosAMais[]>([]);
  bonusAMais = input<BonusAMais[]>([]);
  companheiro = input(false);
  inputId = input('sem-limite-de-pontos');

  semLimiteMudou = output<boolean>();

  protected readonly frases = computed(() =>
    this.linhas().map(({ tipo, doJogador, gastos }) => {
      const aMais = gastos - doJogador;
      return {
        tipo,
        jogador: `Um jogador de nível ${this.nivel()} teria ${doJogador} ${doJogador === 1 ? 'ponto' : 'pontos'} de ${tipo}.`,
        dele: `Este ${this.companheiro() ? 'companheiro' : 'NPC'} tem ${gastos}:`,
        diferenca: aMais === 0 ? 'igual.' : aMais > 0 ? `${aMais} a mais.` : `${-aMais} a menos.`,
      };
    }),
  );

  /** "Fora dos pontos: B.B.A +5 e B.B.M +5 da dificuldade." */
  protected readonly bonus = computed(() => {
    const partes = (['DIFICULDADE', 'RENASCIMENTOS'] as const).flatMap((origem) => {
      const itens = this.bonusAMais().filter((b) => b.origem === origem && b.valor);
      return itens.length ? [`${itens.map((b) => `${b.nome} ${comSinal(b.valor)}`).join(', ')} ${ORIGENS[origem]}`] : [];
    });
    return partes.length ? `Fora dos pontos: ${partes.join('; ')}.` : '';
  });
}
