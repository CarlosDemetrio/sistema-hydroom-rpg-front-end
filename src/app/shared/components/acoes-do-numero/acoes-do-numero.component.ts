import { ChangeDetectionStrategy, Component, InjectionToken, computed, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';

import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';

/** O número da ficha cujo detalhe está aberto */
export interface NumeroTocado {
  alvo: 'ATRIBUTO' | 'BONUS' | 'VIDA' | 'ESSENCIA' | 'AMEACA';
  /** Atributo e bônus: qual deles */
  configId?: number | null;
  nome?: string;
}

/** Bônus sem cadastro (só de origem antiga) não tem o que ajustar nem regra */
export const numeroDoBonus = ({ configId, nome }: { configId: number | null; nome: string }): NumeroTocado | undefined =>
  configId === null ? undefined : { alvo: 'BONUS', configId, nome };

/** O que o Mestre faz a partir dele; nulo some com o botão */
export interface AcoesDoNumero {
  acoesDoNumero(numero: NumeroTocado): { ajustar: (() => void) | null; regra: (() => void) | null } | null;
}

/** Quem dá as ações é a tela da ficha; sem ela, o detalhe fica só de leitura */
export const ACOES_DO_NUMERO = new InjectionToken<AcoesDoNumero>('ACOES_DO_NUMERO');

/** No fim do detalhe de um número: para onde o Mestre vai se quiser mudá-lo */
@Component({
  selector: 'app-acoes-do-numero',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    @if (acoes(); as a) {
      <div class="flex flex-column gap-2 mt-3">
        @if (a.ajustar) {
          <p-button label="Ajustar neste personagem" severity="secondary" [outlined]="true" [fluid]="true"
            (onClick)="fazer(a.ajustar)" />
        }
        @if (a.regra) {
          <p-button label="Mudar a regra do jogo" severity="secondary" [text]="true" [fluid]="true"
            (onClick)="fazer(a.regra)" />
        }
      </div>
    }
  `,
  styles: `:host ::ng-deep .p-button { min-height: 44px; }`,
})
export class AcoesDoNumeroComponent {
  private readonly ficha = inject(ACOES_DO_NUMERO, { optional: true });
  private readonly voltar = inject(VoltarFechaService);

  readonly numero = input<NumeroTocado | null>(null);

  protected readonly acoes = computed(() => {
    const numero = this.numero();
    return numero ? (this.ficha?.acoesDoNumero(numero) ?? null) : null;
  });

  /** O detalhe fecha antes: o diálogo e a tela nova não podem abrir por baixo dele */
  protected fazer(acao: () => void): void {
    this.voltar.fecharTudo();
    this.voltar.depois(acao);
  }
}
