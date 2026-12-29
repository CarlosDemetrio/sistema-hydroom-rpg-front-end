import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';

import { FichaPreview, OrigemValor } from '@core/models/ficha.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { BarraSaldoComponent, Vital } from '@shared/components/barra-saldo/barra-saldo.component';
import {
  DistribuidorPontosComponent,
  ItemDistribuivel,
  MudancaPontos,
} from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { parcelasDe } from '@shared/components/parcelas/parcelas';
import { comSinal, ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { EmblemaComponent } from '@shared/components/tema';
import { GAVETA } from '@shared/gaveta/gaveta';
import { FichaAtributoEditavel } from '../../ficha-wizard.types';
import { alimenta, faltaUmPara, juntar } from './bonus-ao-vivo';
import { bonusDoPasso, contaDoBonus } from '../painel-bonus/bonus-do-passo';
import { PainelBonusComponent } from '../painel-bonus/painel-bonus.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { menos } from '@shared/sinal-de-menos';

interface LinhaAtributo {
  total: number;
  /** O que já veio (raça, nível…), pelo nome da origem */
  veio: string;
  perde: boolean;
  contaEm: string;
  /** Larguras da barra, em % */
  jaVeio: number;
  pontos: number;
}

const TIPOS: [OrigemValor['origem'], string][] = [
  ['NIVEL', 'Nível'],
  ['RACA', 'Raça'],
  ['CLASSE', 'Classe'],
  ['VANTAGEM', 'Vantagens'],
  ['ITEM', 'Equipamentos'],
  ['OUTROS', 'Outros'],
];

/** "Raça +24 · Vantagens +2": o que veio além dos pontos da pessoa */
function resumoDoQueVeio(
  a: FichaAtributoEditavel,
  origens: OrigemValor[] | undefined,
  itensDoKit: boolean,
): string {
  const partes: [string, number][] = origens?.length
    ? TIPOS.map(([tipo, nome]) => [
        nome,
        origens.filter((o) => o.origem === tipo).reduce((s, o) => s + o.valor, 0),
      ])
    : [['Nível', a.nivel ?? 0], ['Outros', a.outros]];
  // Condição diz o próprio nome: "Excesso de peso −2"
  for (const o of origens ?? []) if (o.origem === 'CONDICAO') partes.push([o.nome, o.valor]);
  return partes
    .filter(([, valor]) => valor !== 0)
    // Na criação o peso só pode vir do kit, escolhido dois passos adiante
    .map(([nome, valor]) =>
      `${nome} ${comSinal(valor)}${itensDoKit && nome === 'Excesso de peso' ? ' (dos itens iniciais)' : ''}`)
    .join(' · ');
}

/**
 * Passo de atributos (DUMB). Nunca bloqueia o avanço: ponto que sobra fica guardado.
 */
@Component({
  selector: 'app-step-atributos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    RouterLink,
    ButtonModule,
    CardModule,
    MessageModule,
    ...GAVETA,
    PainelBonusComponent,
    AjudaComponent,
    BarraSaldoComponent,
    DistribuidorPontosComponent,
    EmblemaComponent,
    ParcelasComponent,
  ],
  styles: `
    :host {
      display: block;
    }

    .corpo {
      display: grid;
      gap: 14px;
      align-items: start;
    }

    .corpo > * {
      min-width: 0;
    }

    @media (min-width: 1200px) {
      .corpo.com-painel {
        grid-template-columns: minmax(0, 1fr) 448px;
      }
    }

    .numero {
      min-width: 44px;
      min-height: 44px;
      border: 0;
      padding: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      font-size: 28px;
      cursor: pointer;
      font-variant-numeric: tabular-nums;
    }

    .barra {
      display: flex;
      gap: 2px;
      height: 8px;
      border-radius: 4px;
      overflow: hidden;
      background: var(--p-content-border-color);
    }

    .amostra {
      display: inline-block;
      width: 12px;
      height: 12px;
    }

  `,
  template: `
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

    @if (atributos().length === 0) {
      <h2 class="text-2xl font-semibold">Atributos</h2>
      <p>Este jogo ainda não tem atributos. Pode avançar; o Mestre cadastra depois.</p>
      @if (isMestre()) {
        <a routerLink="/mestre/config/atributos" class="inline-flex align-items-center font-semibold" style="min-height: 44px">
          Cadastrar atributos
        </a>
      }
    } @else {
      <app-barra-saldo
        titulo="Atributos"
        [restantes]="restantes()"
        [total]="pontosDisponiveis()"
        [teto]="teto()"
        [vitais]="vitais()"
        [semLimite]="semLimite()"
        [soSobe]="!!gravados()"
      >
        <app-ajuda ajuda chave="criacao.atributos" [valores]="{ teto: teto() }" />
        @if (tela.celular() && bonus().length) {
          <app-painel-bonus
            [faixa]="true"
            [linhas]="bonus()"
            [mudaram]="mudaram()"
            [dica]="dica()"
            [semConferencia]="semConferencia()"
            (abrir)="abrirBonus($event)"
          />
        }
      </app-barra-saldo>
      @if (pesoDoKit() && podeVerItens()) {
        <p-message severity="info" styleClass="w-full mt-2">
          <div class="flex flex-wrap align-items-center gap-2">
            <span>Os itens iniciais pesam mais do que o personagem carrega. Veja o que veio neles.</span>
            <p-button label="Ver itens iniciais" severity="secondary" [outlined]="true"
              [style]="{ minHeight: '44px' }" (onClick)="verItens.emit()" />
          </div>
        </p-message>
      }
      @if (aviso(); as texto) {
        <p class="text-color-secondary">{{ texto }}</p>
      }

      <div class="corpo mt-3" [class.com-painel]="bonus().length">
        <div>
          <div class="flex gap-3 text-sm mb-2" aria-hidden="true">
            <span class="flex align-items-center gap-2"><i class="amostra" style="background: var(--app-ja-veio)"></i>Já veio</span>
            <span class="flex align-items-center gap-2"><i class="amostra" style="background: var(--app-pontos)"></i>Seus pontos</span>
          </div>
          <app-distribuidor-pontos
            class="block"
            [itens]="itens()"
            [restantes]="restantes()"
            [teto]="teto()"
            [semLimite]="semLimite()"
            (mudou)="aplicar($event)"
          >
            <ng-template #linha let-item>
              <div class="flex align-items-center gap-2">
                <app-emblema class="flex-shrink-0" [chave]="item.sigla" [nome]="item.nome" [tamanho]="40" />
                <div class="flex-1 min-w-0">
                  <div class="flex flex-wrap align-items-center justify-content-between column-gap-2">
                    <span class="font-semibold" style="font-size: 17px">{{ item.nome }}</span>
                    <button
                      type="button"
                      class="numero ml-auto text-right"
                      [style.color]="linhas().get(item.id)!.total < 0 ? 'var(--app-perda)' : null"
                      [attr.aria-label]="'De onde vem ' + item.nome + ': ' + linhas().get(item.id)!.total"
                      (click)="abrirAtributo(item.id)"
                    >
                      {{ numero(linhas().get(item.id)!.total) }}
                    </button>
                  </div>
                  <div class="barra" aria-hidden="true">
                    <i
                      [style.width.%]="linhas().get(item.id)!.jaVeio"
                      [style.background]="linhas().get(item.id)!.perde ? 'var(--app-perda)' : 'var(--app-ja-veio)'"
                    ></i>
                    <i [style.width.%]="linhas().get(item.id)!.pontos" style="background: var(--app-pontos)"></i>
                  </div>
                </div>
              </div>
            </ng-template>
            <ng-template #rodape let-item>
              @if (linhas().get(item.id); as l) {
                @if (l.veio || l.contaEm) {
                  <small class="block mt-1">
                    @if (l.veio) {
                      <strong [style.color]="l.perde ? 'var(--app-perda)' : null">{{ l.veio }}</strong>
                    }
                    @if (l.veio && l.contaEm) {
                      ·
                    }
                    @if (l.contaEm) {
                      <span class="text-color-secondary">Conta em {{ l.contaEm }}</span>
                    }
                  </small>
                }
              }
            </ng-template>
          </app-distribuidor-pontos>
        </div>

        @if (!tela.celular() && bonus().length) {
          <app-painel-bonus
            [linhas]="bonus()"
            [colunas]="colunas()"
            [destaque]="destaque()"
            [dica]="dica()"
            [semConferencia]="semConferencia()"
            (abrir)="abrirBonus($event)"
          />
        }
      </div>
    }

    <p-drawer
      [position]="tela.celular() ? 'bottom' : 'right'"
      [header]="conta()?.nome ?? ''"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '448px' }"
      [visible]="!!conta()"
      (visibleChange)="$event || aberto.set(null)"
    >
      @if (conta(); as c) {
        <app-parcelas [parcelas]="c.parcelas" [total]="c.total" />
      }
    </p-drawer>
  `,
})
export class StepAtributosComponent {
  /** Ficha em rascunho: o que pesa são os itens iniciais */
  readonly itensDoKit = input(false);
  atributos = input.required<FichaAtributoEditavel[]>();
  /** Total de pontos do passo, incluindo os já gastos */
  pontosDisponiveis = input.required<number>();
  limitadorAtributo = input.required<number | null>();
  vitais = input<Vital[]>([]);
  isMestre = input(false);
  /** Base gravada, quando o jogador não pode tirar ponto; nulo deixa tirar */
  readonly gravados = input<ReadonlyMap<number, number> | null>(null);
  semNiveis = input(false);
  semLimite = input(false);
  /** A ficha calculada com o que está na tela; sem ela, só os atributos */
  calculo = input<FichaPreview | null>(null);
  /** Fórmula de cada bônus, pelo id da configuração */
  formulas = input<Record<number, string | null>>({});
  /** O servidor não respondeu: o cálculo mostrado é só o do aparelho */
  semConferencia = input(false);

  atributosChanged = output<FichaAtributoEditavel[]>();
  /** Sem o passo Equipamentos não há para onde levar */
  readonly podeVerItens = input(true);
  readonly verItens = output<void>();
  /** O kit pesa mais do que o personagem carrega */
  protected readonly pesoDoKit = computed(() => this.itensDoKit()
    && (this.calculo()?.atributos ?? []).some(
      (a) => a.origens?.some((o) => o.origem === 'CONDICAO' && o.nome === 'Excesso de peso')));

  protected readonly tela = inject(TelaCelular);
  protected readonly aberto = signal<{ tipo: 'atributo' | 'bonus'; id: number } | null>(null);
  /** Sem níveis configurados não existe teto */
  protected readonly teto = computed(() => (this.semNiveis() ? null : this.limitadorAtributo()));

  protected readonly restantes = computed(
    () => this.pontosDisponiveis() - this.atributos().reduce((s, a) => s + a.base + (a.nivel ?? 0), 0),
  );

  protected readonly itens = computed<ItemDistribuivel[]>(() =>
    this.atributos().map((a) => ({
      id: a.atributoConfigId,
      nome: a.atributoNome,
      sigla: a.atributoAbreviacao,
      valor: a.base,
      minimo: this.gravados()?.get(a.atributoConfigId) ?? 0,
      soSobe: !!this.gravados(),
      fixo: a.nivel ?? 0,
    })),
  );

  private readonly calculados = computed(
    () => new Map(this.calculo()?.atributos.map((a) => [a.atributoConfigId, a]) ?? []),
  );

  protected readonly linhas = computed(() => {
    const calculados = this.calculados();
    const bonus = this.calculo()?.bonus ?? [];
    const dados = this.atributos().map((a) => {
      const veio = (a.nivel ?? 0) + a.outros;
      return { a, veio, total: calculados.get(a.atributoConfigId)?.total ?? a.base + veio };
    });
    // Mesma escala em todas: o limite mais o maior bônus
    const escala = Math.max(
      1,
      (this.teto() ?? Math.max(0, ...dados.map((d) => d.a.base))) +
        Math.max(0, ...dados.map((d) => Math.abs(d.veio))),
    );
    const largura = (n: number) => Math.min(100, (Math.abs(n) / escala) * 100);
    return new Map<number, LinhaAtributo>(
      dados.map(({ a, veio, total }) => [
        a.atributoConfigId,
        {
          total,
          veio: resumoDoQueVeio(a, calculados.get(a.atributoConfigId)?.origens, this.itensDoKit()),
          perde: veio < 0,
          contaEm: juntar(
            bonus
              .filter((b) => alimenta(this.formulas()[b.bonusConfigId], a.atributoAbreviacao))
              .map((b) => b.nome),
          ),
          jaVeio: largura(veio),
          pontos: largura(a.base),
        },
      ]),
    );
  });

  private readonly doPasso = bonusDoPasso(this.calculo);
  protected readonly bonus = this.doPasso.linhas;
  protected readonly colunas = this.doPasso.colunas;
  protected readonly mudaram = this.doPasso.mudaram;
  protected readonly destaque = this.doPasso.destaque;

  protected readonly proximo = computed(() => {
    const calculo = this.calculo();
    if (!calculo || (!this.semLimite() && this.restantes() < 1)) return null;
    const teto = this.semLimite() ? null : this.teto();
    const comEspaco = new Set(
      this.atributos()
        .filter((a) => teto === null || a.base + (a.nivel ?? 0) < teto)
        .map((a) => a.atributoAbreviacao),
    );
    const falta = faltaUmPara(
      calculo.atributos
        .filter((a) => comEspaco.has(a.abreviacao))
        .map((a) => ({ sigla: a.abreviacao, nome: a.nome, total: a.total })),
      calculo.bonus.map((b) => ({ nome: b.nome, formula: this.formulas()[b.bonusConfigId] })),
      calculo.nivel,
    );
    return falta;
  });

  protected readonly dica = computed(() => {
    const p = this.proximo();
    return p ? `Falta 1 ponto em ${p.atributo} para ${p.bonus} subir.` : '';
  });

  /** A conta do número tocado */
  protected readonly conta = computed(() => {
    const aberto = this.aberto();
    if (!aberto) return null;
    if (aberto.tipo === 'atributo') {
      const a = this.atributos().find((x) => x.atributoConfigId === aberto.id);
      if (!a) return null;
      const total = this.linhas().get(a.atributoConfigId)!.total;
      const origens = this.calculados().get(a.atributoConfigId)?.origens;
      return {
        nome: a.atributoNome,
        total,
        parcelas: parcelasDe({ origens, total, pontos: a.base, nivel: a.nivel }),
      };
    }
    return contaDoBonus(this.calculo(), this.formulas(), aberto.id);
  });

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

  protected numero(n: number): string {
    return menos(n);
  }

  protected abrirAtributo(id: number): void {
    this.aberto.set({ tipo: 'atributo', id });
  }

  protected abrirBonus(id: number): void {
    this.aberto.set({ tipo: 'bonus', id });
  }

  protected aplicar(mudancas: MudancaPontos[]): void {
    const valores = new Map(mudancas.map((m) => [m.id, m.valor]));
    this.atributosChanged.emit(
      this.atributos().map((a) => ({ ...a, base: valores.get(a.atributoConfigId) ?? a.base })),
    );
  }
}
