import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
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
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type BonusPreview = FichaPreview['bonus'][number];

interface LinhaBonus {
  id: number;
  nome: string;
  atributos: number;
  classe: number;
  vantagens: number;
  itens: number;
  outros: number;
  total: number;
  /** Total de quando a pessoa entrou no passo */
  antes: number;
}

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

const COLUNAS = [
  { campo: 'atributos', titulo: 'Atributos' },
  { campo: 'classe', titulo: 'Classe' },
  { campo: 'vantagens', titulo: 'Vantagens' },
  { campo: 'itens', titulo: 'Equipamentos' },
  { campo: 'outros', titulo: 'Outros' },
] as const;

const TIPOS: [OrigemValor['origem'], string][] = [
  ['NIVEL', 'Nível'],
  ['RACA', 'Raça'],
  ['CLASSE', 'Classe'],
  ['VANTAGEM', 'Vantagens'],
  ['ITEM', 'Equipamentos'],
  ['OUTROS', 'Outros'],
];

/** "Raça +24 · Vantagens +2": o que veio além dos pontos da pessoa */
function resumoDoQueVeio(a: FichaAtributoEditavel, origens: OrigemValor[] | undefined): string {
  const partes: [string, number][] = origens?.length
    ? TIPOS.map(([tipo, nome]) => [
        nome,
        origens.filter((o) => o.origem === tipo).reduce((s, o) => s + o.valor, 0),
      ])
    : [['Nível', a.nivel ?? 0], ['Outros', a.outros]];
  return partes
    .filter(([, valor]) => valor !== 0)
    .map(([nome, valor]) => `${nome} ${comSinal(valor)}`)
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
    NgTemplateOutlet,
    RouterLink,
    ButtonModule,
    CardModule,
    MessageModule,
    ...GAVETA,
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

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th,
    td {
      padding: 4px;
      text-align: right;
      border-bottom: 1px solid var(--p-content-border-color);
      font-variant-numeric: tabular-nums;
    }

    th:first-child,
    td:first-child {
      text-align: left;
    }

    th {
      font-weight: 400;
      color: var(--p-text-muted-color);
      font-size: 14px;
    }

    .novo {
      background: var(--p-highlight-background);
    }
  `,
  template: `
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
        rotulo=""
        [vitais]="vitais()"
        [semLimite]="semLimite()"
      >
        <app-ajuda ajuda chave="criacao.atributos" [valores]="{ teto: teto() }" />
        @if (tela.celular() && bonus().length) {
          <div class="flex align-items-center justify-content-between gap-2">
            <div class="flex flex-wrap column-gap-3 min-w-0" role="status">
              @for (linha of mudaram(); track linha.id) {
                <span>
                  {{ linha.nome }} {{ numero(linha.antes) }} →
                  <strong [style.color]="corDaMudanca(linha)">{{ numero(linha.total) }}</strong>
                </span>
              }
            </div>
            <p-button
              class="ml-auto flex-shrink-0"
              [label]="bonus().length === 1 ? 'Ver o bônus' : 'Os ' + bonus().length + ' bônus'"
              icon="pi pi-chevron-up"
              iconPos="right"
              [text]="true"
              [style]="{ minHeight: '44px' }"
              (onClick)="listaAberta.set(true)"
            />
          </div>
        }
      </app-barra-saldo>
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
          <p-card>
            <h3 class="text-xl font-semibold mt-0 mb-2" style="font-family: var(--app-fonte-titulo)">Seus bônus</h3>
            <table>
              <thead>
                <tr>
                  <th scope="col">Bônus</th>
                  @for (c of colunas(); track c.campo) {
                    <th scope="col">{{ c.titulo }}</th>
                  }
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                @for (linha of bonus(); track linha.id) {
                  <tr [class.novo]="destaque().has(linha.id)">
                    <td>{{ linha.nome }}</td>
                    @for (c of colunas(); track c.campo) {
                      <td [style.color]="linha[c.campo] < 0 ? 'var(--app-perda)' : null">{{ parcela(linha[c.campo]) }}</td>
                    }
                    <td><ng-container [ngTemplateOutlet]="totalDoBonus" [ngTemplateOutletContext]="{ $implicit: linha }" /></td>
                  </tr>
                }
              </tbody>
            </table>
            @if (proximo(); as p) {
              <p class="text-sm text-color-secondary mb-0">Falta 1 ponto em {{ p.atributo }} para {{ p.bonus }} subir.</p>
            }
            @if (semConferencia()) {
              <p class="text-sm mb-0" role="status">Ainda não conferido pelo servidor.</p>
            }
          </p-card>
        }
      </div>
    }

    <ng-template #totalDoBonus let-linha>
      <button
        type="button"
        class="numero text-xl"
        [attr.aria-label]="'De onde vem ' + linha.nome + ': ' + linha.total"
        (click)="abrirBonus(linha.id)"
      >
        @if (linha.total !== linha.antes) {
          <span class="text-sm font-normal">{{ numero(linha.antes) }} → </span>
        }
        <span [style.color]="corDaMudanca(linha)">{{ numero(linha.total) }}</span>
      </button>
    </ng-template>

    <p-drawer
      position="bottom"
      header="Seus bônus"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [style]="{ height: 'auto', maxHeight: '85dvh' }"
      [(visible)]="listaAberta"
    >
      @for (linha of bonus(); track linha.id) {
        <div class="flex align-items-center justify-content-between gap-3 border-bottom-1 surface-border">
          <span>{{ linha.nome }}</span>
          <ng-container [ngTemplateOutlet]="totalDoBonus" [ngTemplateOutletContext]="{ $implicit: linha }" />
        </div>
      }
      @if (proximo(); as p) {
        <p class="text-sm text-color-secondary">Falta 1 ponto em {{ p.atributo }} para {{ p.bonus }} subir.</p>
      }
      @if (semConferencia()) {
        <p class="text-sm" role="status">Ainda não conferido pelo servidor.</p>
      }
    </p-drawer>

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
  atributos = input.required<FichaAtributoEditavel[]>();
  /** Total de pontos do passo, incluindo os já gastos */
  pontosDisponiveis = input.required<number>();
  limitadorAtributo = input.required<number | null>();
  vitais = input<Vital[]>([]);
  isMestre = input(false);
  semNiveis = input(false);
  semLimite = input(false);
  /** A ficha calculada com o que está na tela; sem ela, só os atributos */
  calculo = input<FichaPreview | null>(null);
  /** Fórmula de cada bônus, pelo id da configuração */
  formulas = input<Record<number, string | null>>({});
  /** O servidor não respondeu: o cálculo mostrado é só o do aparelho */
  semConferencia = input(false);

  atributosChanged = output<FichaAtributoEditavel[]>();

  protected readonly tela = inject(TelaCelular);
  protected readonly listaAberta = signal(false);
  protected readonly aberto = signal<{ tipo: 'atributo' | 'bonus'; id: number } | null>(null);
  /** Bônus que mudaram com o último toque */
  protected readonly destaque = signal<ReadonlySet<number>>(new Set());
  private readonly aoEntrar = signal<ReadonlyMap<number, number> | null>(null);
  private anteriores: ReadonlyMap<number, number> | null = null;
  private apagarDestaque?: ReturnType<typeof setTimeout>;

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
      minimo: 0,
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
          veio: resumoDoQueVeio(a, calculados.get(a.atributoConfigId)?.origens),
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

  protected readonly bonus = computed<LinhaBonus[]>(() =>
    (this.calculo()?.bonus ?? []).map((b) => ({
      id: b.bonusConfigId,
      nome: b.nome,
      atributos: b.base,
      classe: b.classe,
      vantagens: b.vantagens,
      itens: b.itens,
      outros: b.gloria + b.outros,
      total: b.total,
      antes: this.aoEntrar()?.get(b.bonusConfigId) ?? b.total,
    })),
  );

  protected readonly colunas = computed(() =>
    COLUNAS.filter((c) => this.bonus().some((linha) => linha[c.campo] !== 0)),
  );

  /** No celular só cabem dois: primeiro os do último toque */
  protected readonly mudaram = computed(() => {
    const recentes = this.destaque();
    return this.bonus()
      .filter((l) => l.total !== l.antes)
      .sort((a, b) => Number(recentes.has(b.id)) - Number(recentes.has(a.id)))
      .slice(0, 2);
  });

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
    const b = this.calculo()?.bonus.find((x) => x.bonusConfigId === aberto.id);
    return b ? { nome: b.nome, total: b.total, parcelas: this.parcelasDoBonus(b) } : null;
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

  constructor() {
    effect(() => {
      const totais = new Map(this.bonus().map((b) => [b.id, b.total]));
      if (!totais.size) return;
      untracked(() => this.compararBonus(totais));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.apagarDestaque));
  }

  protected numero(n: number): string {
    return n < 0 ? `−${-n}` : `${n}`;
  }

  protected parcela(n: number): string {
    return n === 0 ? '–' : this.numero(n);
  }

  protected corDaMudanca({ antes, total }: LinhaBonus): string | null {
    if (total < 0 || total < antes) return 'var(--app-perda)';
    return total > antes ? 'var(--app-sucesso, var(--p-green-600))' : null;
  }

  protected abrirAtributo(id: number): void {
    this.aberto.set({ tipo: 'atributo', id });
  }

  protected abrirBonus(id: number): void {
    this.listaAberta.set(false);
    this.aberto.set({ tipo: 'bonus', id });
  }

  protected aplicar(mudancas: MudancaPontos[]): void {
    const valores = new Map(mudancas.map((m) => [m.id, m.valor]));
    this.atributosChanged.emit(
      this.atributos().map((a) => ({ ...a, base: valores.get(a.atributoConfigId) ?? a.base })),
    );
  }

  private parcelasDoBonus(b: BonusPreview) {
    const valores = Object.fromEntries(
      (this.calculo()?.atributos ?? [])
        .filter((a) => alimenta(this.formulas()[b.bonusConfigId], a.abreviacao))
        .map((a) => [a.abreviacao, a.total]),
    );
    return parcelasDe({ origens: b.origens, total: b.total, formula: { base: b.base, valores } });
  }

  private compararBonus(totais: ReadonlyMap<number, number>): void {
    if (!this.aoEntrar()) this.aoEntrar.set(totais);
    const mudou = [...totais].filter(([id, total]) => this.anteriores && this.anteriores.get(id) !== total);
    this.anteriores = totais;
    if (!mudou.length) return;
    clearTimeout(this.apagarDestaque);
    this.destaque.set(new Set(mudou.map(([id]) => id)));
    this.apagarDestaque = setTimeout(() => this.destaque.set(new Set()), 2000);
  }
}
