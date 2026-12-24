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
import { FichaAtributoEditavel } from '../../ficha-wizard.types';

const comSinal = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/**
 * Passo de atributos (DUMB). Nunca bloqueia o avanço: ponto que sobra fica guardado.
 */
@Component({
  selector: 'app-step-atributos',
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
      <h2 class="text-xl font-bold my-2">Atributos</h2>
      <app-ajuda chave="criacao.atributos" [valores]="{ teto: teto() }" />
    </div>

    @if (semNiveis()) {
      <p-message severity="warn" styleClass="w-full mb-3">
        <span>Este jogo ainda não tem níveis configurados, por isso não há pontos de nível para distribuir.</span>
        @if (isMestre()) {
          <a routerLink="/mestre/config/niveis" class="inline-flex align-items-center font-semibold" style="min-height: 44px">
            Configurar níveis
          </a>
        } @else {
          <span>Fale com o Mestre.</span>
        }
      </p-message>
    }

    @if (atributos().length === 0) {
      <p>Este jogo ainda não tem atributos. Pode avançar; o Mestre cadastra depois.</p>
      @if (isMestre()) {
        <a routerLink="/mestre/config/atributos" class="inline-flex align-items-center font-semibold" style="min-height: 44px">
          Cadastrar atributos
        </a>
      }
    } @else {
      <app-barra-saldo
        [restantes]="restantes()"
        [total]="pontosDisponiveis()"
        [rotulo]="rotulo()"
        [vitais]="vitais()"
        [semLimite]="semLimite()"
      />
      @if (aviso(); as texto) {
        <p class="text-color-secondary">{{ texto }}</p>
      }
      <app-distribuidor-pontos
        class="block mt-3"
        [itens]="itens()"
        [restantes]="restantes()"
        [teto]="teto()"
        [semLimite]="semLimite()"
        (mudou)="aplicar($event)"
      />
    }
  `,
})
export class StepAtributosComponent {
  atributos = input.required<FichaAtributoEditavel[]>();
  /** Total de pontos do passo, incluindo os já gastos */
  pontosDisponiveis = input.required<number>();
  limitadorAtributo = input.required<number | null>();
  vitais = input<Vital[]>([]);
  isMestre = input(false);
  semNiveis = input(false);
  semLimite = input(false);

  atributosChanged = output<FichaAtributoEditavel[]>();

  /** Sem níveis configurados não existe teto */
  protected readonly teto = computed(() => (this.semNiveis() ? null : this.limitadorAtributo()));

  protected readonly restantes = computed(
    () => this.pontosDisponiveis() - this.atributos().reduce((s, a) => s + a.base + (a.nivel ?? 0), 0),
  );

  protected readonly rotulo = computed(() => {
    const teto = this.teto();
    if (teto === null) return 'Atributos';
    return `${this.semLimite() ? 'Limite sugerido' : 'Limite'} por atributo: ${teto}`;
  });

  protected readonly itens = computed<ItemDistribuivel[]>(() =>
    this.atributos().map((a) => {
      const nivel = a.nivel ?? 0;
      const partes = [
        nivel ? `Nível ${comSinal(nivel)}` : '',
        a.outros ? `Outros bônus ${comSinal(a.outros)}` : '',
        `total ${a.base + nivel + a.outros}`,
      ];
      return {
        id: a.atributoConfigId,
        nome: a.atributoNome,
        sigla: a.atributoAbreviacao,
        valor: a.base,
        minimo: 0,
        fixo: nivel,
        detalhe: partes.filter(Boolean).join(' · '),
      };
    }),
  );

  protected readonly aviso = computed(() => {
    if (this.semLimite()) return null;
    const restantes = this.restantes();
    const teto = this.teto();
    if (restantes <= 0) {
      return this.pontosDisponiveis() === 0 ? 'Você não tem pontos para distribuir agora.' : null;
    }
    if (teto !== null && this.atributos().every((a) => a.base + (a.nivel ?? 0) >= teto)) {
      const sobra = restantes === 1 ? 'O ponto que sobra fica guardado' : `Os ${restantes} pontos que sobram ficam guardados`;
      return `Todos chegaram ao limite (${teto}). ${sobra}.`;
    }
    return null;
  });

  protected aplicar(mudancas: MudancaPontos[]): void {
    const valores = new Map(mudancas.map((m) => [m.id, m.valor]));
    this.atributosChanged.emit(
      this.atributos().map((a) => ({ ...a, base: valores.get(a.atributoConfigId) ?? a.base })),
    );
  }
}
