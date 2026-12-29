import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ModoCusto } from '@core/calculo/calculo-ficha';
import {
  DadosDoJogo,
  efeitosSemNumero,
  escada,
  jaDadoPeloItem,
  mudancasDoNivel,
  Mudanca,
  oQueDa,
  Outra,
  temEfeitoNumerico,
} from '@core/calculo/progressao-vantagem';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import type { LeituraProgressao } from '@core/services/business/progressao-vantagem.service';
import { pontosTexto } from '@shared/components/desvantagem/desvantagem';

/** O que o próximo nível muda na ficha e, com `comEscada`, o que cada nível dá e custa. */
@Component({
  selector: 'app-progressao-nivel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 14px;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    @if (insolitus()) {
      @if (hoje().length) {
        <div class="flex flex-column gap-2">
          <span class="font-semibold">Hoje dá</span>
          @for (linha of hoje(); track $index) {
            <span>{{ linha }}</span>
          }
        </div>
      }
    } @else {
      <div class="flex flex-column gap-2" data-testid="proximo-nivel">
        <span class="text-sm text-color-secondary">{{ titulo() }}</span>
        @if (peloItem(); as aviso) {
          <span>{{ aviso }}</span>
        } @else if (!noMaximo()) {
          @for (m of mudancas(); track m.nome) {
            <div class="flex justify-content-between align-items-baseline gap-3">
              <span aria-hidden="true">{{ m.nome }}</span>
              <span
                aria-hidden="true"
                class="font-bold text-right white-space-nowrap"
                [style.color]="m.piora ? 'var(--app-perda)' : 'var(--app-sucesso)'"
              >{{ m.de === null ? m.para : m.de + ' → ' + m.para }}</span>
              <span class="p-hidden-accessible">{{ lido(m) }}</span>
            </div>
          }
          @if (semMudanca()) {
            <span class="text-sm">Este nível não muda nenhum número da ficha.</span>
          }
          @for (texto of textos(); track $index) {
            <span>{{ texto }}</span>
          }
        }
      </div>

      @if (comEscada()) {
        <div class="flex flex-column gap-2" data-testid="escada">
          <span class="font-semibold">Todos os níveis</span>
          <ul class="list-none m-0 p-0 flex flex-column gap-2">
            @for (degrau of degraus(); track degrau.nivel) {
              <li class="flex flex-column" [class.font-bold]="degrau.nivel === nivelAtual()">
                <span>Nível {{ degrau.nivel }}{{ aoLado(degrau.nivel, degrau.paga) }}</span>
                @if (degrau.da.length) {
                  <span class="text-sm">{{ degrau.da.join(', ') }}</span>
                }
              </li>
            }
          </ul>
          @if (ateOMaximo(); as total) {
            <span>Do seu nível ao máximo: {{ total }}</span>
          }
        </div>
      }
    }
  `,
})
export class ProgressaoNivelComponent {
  readonly config = input.required<VantagemConfig>();
  /** 0 para quem ainda não tem */
  readonly nivelAtual = input.required<number>();
  readonly custoPago = input(0);
  /** De quem veio; a desvantagem da classe ou raça não devolve ponto */
  readonly origem = input<string | null | undefined>(null);
  /** O preço do próximo nível, como o servidor mandou */
  readonly custoProximo = input<number | null | undefined>(null);
  readonly leitura = input<LeituraProgressao | null>(null);
  readonly dadosDoJogo = input.required<DadosDoJogo>();
  readonly modo = input<ModoCusto>('POR_NIVEL');
  /** As vantagens da ficha, para o dado que várias dividem */
  readonly outras = input<Outra[]>([]);
  readonly comEscada = input(false);

  protected readonly insolitus = computed(() => this.config().tipoVantagem === 'INSOLITUS');
  private readonly desvantagem = computed(() => this.config().tipoVantagem === 'DESVANTAGEM');
  protected readonly noMaximo = computed(() => this.nivelAtual() >= this.config().nivelMaximo);
  /** Pontos que cada nível da desvantagem devolve */
  private readonly devolve = computed(() => (this.origem() === 'SISTEMA' ? 0 : this.config().pontosDevolvidos ?? 0));
  protected readonly hoje = computed(() => oQueDa(this.config(), Math.max(1, this.nivelAtual()), this.dadosDoJogo()));

  protected readonly peloItem = computed(() =>
    this.noMaximo() ? null : jaDadoPeloItem(this.config(), this.nivelAtual(), this.outras()));

  protected readonly titulo = computed(() => {
    if (this.noMaximo()) return 'Nível máximo';
    const atual = this.nivelAtual();
    const onde = atual ? `Nível ${atual} → ${atual + 1}` : 'Ao comprar';
    const devolve = this.devolve();
    if (this.desvantagem()) return devolve ? `${onde} · Devolve ${pontosTexto(devolve)}` : onde;
    const custo = this.custoProximo();
    return custo === null || custo === undefined ? onde : `${onde} · ${this.preco(custo)}`;
  });

  protected readonly mudancas = computed(() => {
    if (this.noMaximo()) return [];
    const leitura = this.leitura();
    return mudancasDoNivel({
      config: this.config(),
      de: this.nivelAtual(),
      para: this.nivelAtual() + 1,
      base: leitura?.base ?? null,
      regras: leitura?.regras ?? null,
      outras: this.outras().filter((o) => o.config.id !== this.config().id),
      dadosDoJogo: this.dadosDoJogo(),
    });
  });

  protected readonly textos = computed(() =>
    efeitosSemNumero(this.config(), this.leitura()?.base ?? null, this.dadosDoJogo()));

  protected readonly semMudanca = computed(() =>
    !this.mudancas().length &&
    temEfeitoNumerico(this.config(), this.leitura()?.base ?? null, this.dadosDoJogo()));

  protected readonly degraus = computed(() => escada({
    config: this.desvantagem() ? { ...this.config(), formulaCusto: null } : this.config(),
    nivelAtual: this.nivelAtual(),
    custoPago: this.custoPago(),
    modo: this.modo(),
    dadosDoJogo: this.dadosDoJogo(),
  }));

  protected readonly ateOMaximo = computed(() => {
    const faltam = this.degraus().filter((d) => d.nivel > this.nivelAtual());
    if (!faltam.length) return null;
    const devolve = this.devolve();
    if (this.desvantagem()) return devolve ? `devolve ${pontosTexto(devolve * faltam.length)}` : null;
    if (faltam.some((d) => d.paga === null)) return null;
    return pontosTexto(faltam.reduce((s, d) => s + d.paga!, 0));
  });

  private preco(custo: number): string {
    return custo === 0 ? 'sem custo' : pontosTexto(custo);
  }

  protected aoLado(nivel: number, paga: number | null): string {
    if (nivel === this.nivelAtual()) return ' · você está aqui';
    if (nivel < this.nivelAtual()) return '';
    const devolve = this.devolve();
    if (this.desvantagem()) return devolve ? ` · Devolve ${pontosTexto(devolve)}` : '';
    return paga === null ? '' : ` · ${this.preco(paga)}`;
  }

  protected lido(m: Mudanca): string {
    return m.de === null ? `${m.nome}, ${m.para}` : `${m.nome}, de ${m.de} para ${m.para}`;
  }
}
