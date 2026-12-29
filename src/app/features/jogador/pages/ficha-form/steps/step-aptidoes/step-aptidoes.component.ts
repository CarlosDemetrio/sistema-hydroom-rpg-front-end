import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageModule } from 'primeng/message';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BarraSaldoComponent, Vital } from '@shared/components/barra-saldo/barra-saldo.component';
import {
  DistribuidorPontosComponent,
  ItemDistribuivel,
  MudancaPontos,
} from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { FichaAptidaoEditavel, TipoAptidaoComAptidoes } from '../../ficha-wizard.types';
import { menos } from '@shared/sinal-de-menos';
import { travaDe } from '@shared/requisitos/requisitos';

const comSinal = (n: number) => (n > 0 ? `+${n}` : menos(n));

/**
 * Passo de aptidões (DUMB). Só a base é editável; nunca bloqueia o avanço.
 */
@Component({
  selector: 'app-step-aptidoes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MessageModule, AjudaComponent, BarraSaldoComponent, DistribuidorPontosComponent],
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <div class="flex align-items-center gap-1">
      <h2 class="text-xl font-bold my-2">Aptidões</h2>
      <app-ajuda chave="criacao.aptidoes" />
    </div>

    @if (semNiveis()) {
      <p-message severity="warn" styleClass="w-full mb-3">
        <span>Este jogo ainda não tem níveis configurados, por isso não há pontos de nível para distribuir.</span>&ngsp;
        @if (isMestre()) {
          <a routerLink="/mestre/config/niveis" class="inline-flex align-items-center font-semibold" style="min-height: 44px">
            Configurar níveis
          </a>
        } @else {
          <span>Fale com o Mestre.</span>
        }
      </p-message>
    }

    @if (aptidoes().length === 0) {
      <p>Este jogo ainda não tem aptidões. Pode avançar.</p>
      @if (isMestre()) {
        <a routerLink="/mestre/config/aptidoes" class="inline-flex align-items-center font-semibold" style="min-height: 44px">
          Cadastrar aptidões
        </a>
      }
    } @else {
      <app-barra-saldo
        [restantes]="restantes()"
        [total]="pontosDisponiveis()"
        tipo="aptidão"
        [vitais]="vitais()"
        [semLimite]="semLimite()"
        [soSobe]="!!gravados()"
      />
      @if (!semLimite() && pontosDisponiveis() === 0) {
        <p class="text-color-secondary">Você não tem pontos para distribuir agora.</p>
      }
      <app-distribuidor-pontos
        class="block mt-3"
        [itens]="itens()"
        [restantes]="restantes()"
        [semLimite]="semLimite()"
        (mudou)="aplicar($event)"
      />
    }
  `,
})
export class StepAptidoesComponent {
  aptidoesAgrupadas = input.required<TipoAptidaoComAptidoes[]>();
  /** Total de pontos do passo, incluindo os já gastos */
  pontosDisponiveis = input.required<number>();
  vitais = input<Vital[]>([]);
  isMestre = input(false);
  semNiveis = input(false);
  semLimite = input(false);
  /** Base gravada de cada aptidão: quem não cumpre fica travado nela */
  salvos = input<ReadonlyMap<number, number>>(new Map());

  /** Base gravada, quando o jogador não pode tirar ponto; nulo deixa tirar */
  readonly gravados = input<ReadonlyMap<number, number> | null>(null);

  aptidoesChanged = output<FichaAptidaoEditavel[]>();

  protected readonly aptidoes = computed(() => this.aptidoesAgrupadas().flatMap((g) => g.aptidoes));

  protected readonly restantes = computed(
    () => this.pontosDisponiveis() - this.aptidoes().reduce((s, a) => s + a.base, 0),
  );

  protected readonly itens = computed<ItemDistribuivel[]>(() => {
    const bases = new Map(this.aptidoes().map((a) => [a.aptidaoConfigId, a.base]));
    return this.aptidoesAgrupadas().flatMap((grupo) =>
      grupo.aptidoes.map((a) => ({
        id: a.aptidaoConfigId,
        nome: a.aptidaoNome,
        grupo: grupo.tipoNome,
        valor: a.base,
        minimo: this.gravados()?.get(a.aptidaoConfigId) ?? 0,
        soSobe: !!this.gravados(),
        fixo: 0,
        detalhe: [
          a.sorte ? `Sorte ${comSinal(a.sorte)}` : '',
          a.classe ? `Classe ${comSinal(a.classe)}` : '',
          `total ${a.base + a.sorte + a.classe}`,
        ]
          .filter(Boolean)
          .join(' · '),
        ...travaDe(a, this.salvos().get(a.aptidaoConfigId) ?? 0, bases, this.isMestre()),
      })),
    );
  });

  protected aplicar(mudancas: MudancaPontos[]): void {
    const valores = new Map(mudancas.map((m) => [m.id, m.valor]));
    this.aptidoesChanged.emit(
      this.aptidoes().map((a) => ({ ...a, base: valores.get(a.aptidaoConfigId) ?? a.base })),
    );
  }
}
