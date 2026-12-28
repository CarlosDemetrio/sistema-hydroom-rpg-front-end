import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ehGrupo, registrosNaTela, trilhaDaLinha } from '@shared/tags/agrupar';
import { CabecalhoGrupoComponent } from '@shared/tags/cabecalho-grupo.component';
import {
  Component,
  input,
  output,
  computed,
  signal,
  inject,
  Injector,
  contentChild,
  linkedSignal,
  effect,
  afterRenderEffect,
  ElementRef,
  untracked,
  TemplateRef,
  InputSignal,
  OutputEmitterRef,
  OnInit,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { Menu, MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';

import { TooltipModule } from 'primeng/tooltip';

import { ConfigLoadState } from './config-load-state.service';
import { primeiraLinhaDaLista } from '../../paginacao/primeira-linha';
import { MenuItem } from 'primeng/api';
import { EmptyStateComponent } from '../empty-state.component';
import { AjudaComponent } from '../../ajuda/ajuda.component';
import { AjudaChave, AjudaValores } from '../../ajuda/ajuda.textos';
import { AcaoBarra, BarraAcoesComponent } from '../barra-acoes/barra-acoes.component';
import { TelaCelular } from '../barra-acoes/tela-celular.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { detalheAutomatico } from '../detalhe/abertura-automatica';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { buscaDoEndereco } from './busca-do-endereco';

/** Ordem aplicada na tela e ainda não refletida em `items()` */
interface OrdemNaTela {
  /** Ids na sequência em que `items()` os entrega */
  fonte: number[];
  posicoes: Map<number, number>;
}

/** A lista é a mesma de antes (talvez filtrada ou mapeada), sem resposta nova */
function mesmaFonte(itens: any[], fonte: number[]): boolean {
  let ultima = -1;
  return itens.every((item) => {
    const posicao = fonte.indexOf(item?.id);
    const emSequencia = posicao > ultima;
    ultima = posicao;
    return emSequencia;
  });
}

/** Definição de coluna para a tabela genérica */
export interface ConfigTableColumn {
  /** Campo do objeto (ex: 'nome', 'abreviacao') */
  field: string;
  /** Cabeçalho exibido (ex: 'Nome', 'Abreviação') */
  header: string;
  /** Largura opcional (ex: '8rem') */
  width?: string;
}

/**
 * BaseConfigTableComponent — Componente de tabela genérico para todas as 13 páginas de config.
 *
 * DUMB component: recebe dados via input() e emite eventos via output().
 * Não faz HTTP, não conhece services — apenas renderiza e emite.
 *
 * Funcionalidades:
 * - Tabela PrimeNG com colunas dinâmicas
 * - Campo de busca integrado (emite onSearch)
 * - Drag-and-drop de reordenação (quando canReorder = true)
 * - Estado vazio com CTA opcional
 * - Skeleton de loading (8 linhas enquanto carrega)
 * - Botão "+ Novo" no cabeçalho
 *
 * Uso:
 * ```html
 * <app-base-config-table
 *   [titulo]="'Atributos'"
 *   [items]="atributos()"
 *   [loading]="loading()"
 *   [columns]="columns"
 *   [canReorder]="true"
 *   (onCreate)="openDialog()"
 *   (onEdit)="openDialog($event)"
 *   (onDelete)="confirmDelete($event)"
 *   (onReorder)="handleReorder($event)"
 *   (onSearch)="filterItems($event)"
 * >
 *   <!-- Slot para colunas extras (opcional) -->
 * </app-base-config-table>
 * ```
 */
@Component({
  selector: 'app-base-config-table',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    CabecalhoGrupoComponent,
    AjudaComponent,
    BarraAcoesComponent,
    EmptyStateComponent,
    FormsModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MenuModule,
    MessageModule,
    NgTemplateOutlet,
    SkeletonModule,
    TableModule,
    TooltipModule,
  ],
  // Ao lado do detalhe, a lista fica com o espaço até a largura dela
  host: {
    '[style.flex]': "comDetalhe() ? '1000 1 0%' : null",
    '[style.min-width]': "comDetalhe() ? '0' : null",
    '[style.max-width]': 'comDetalhe() ? teto() : null',
    '[style.margin-left]': "centrada() ? 'auto' : null",
  },
  // Só função e disposição: a aparência é a do PrimeNG
  styles: `
    /* Só zera o botão nativo: o texto continua com a cara de antes */
    .abrir-detalhe {
      background: none;
      border: 0;
      padding: 0;
      font: inherit;
      color: inherit;
      text-align: left;
      cursor: pointer;
    }

    .abrir-detalhe:focus-visible {
      outline: 2px solid var(--p-primary-color);
      outline-offset: 2px;
    }

    /* O template da tela só cobre algumas colunas: nas outras vale o conteúdo padrão */
    .celula-custom:not(:empty) + .celula-padrao {
      display: none;
    }

    /* Campo vazio não ocupa a linha de apoio */
    .apoio-item.sem-valor:not(:has(.celula-custom:not(:empty))) {
      display: none;
    }
  `,
  template: `
    <div [style.max-width]="teto()">
      <header class="flex align-items-center gap-3 mb-3">
        <div class="flex-1 min-w-0 flex flex-column gap-2">
          <div class="flex align-items-center gap-2">
            <h1 class="text-3xl md:text-4xl font-semibold m-0">{{ titulo() }}</h1>
            @if (ajuda(); as chave) {
              <app-ajuda [chave]="chave" [valores]="ajudaValores()" />
            }
          </div>
          @if (subtitulo()) {
            <p class="text-sm text-color-secondary m-0">{{ subtitulo() }}</p>
          }
        </div>

        <!-- Botão Novo: no celular ele desce para a barra -->
        @if (!tela.celular()) {
          <p-button [label]="labelNovo()" icon="pi pi-plus" (onClick)="onCreate.emit()" />
        }
      </header>

      @if (mostraBusca()) {
        <p-icon-field iconPosition="left" class="block mb-3 w-full md:w-20rem">
          <p-inputicon class="pi pi-search" />
          <input
            pInputText
            type="text"
            class="w-full"
            [attr.aria-label]="rotuloDaBusca()"
            [placeholder]="rotuloDaBusca() + '...'"
            [(ngModel)]="searchTerm"
            (ngModelChange)="onSearchChange($event)"
          />
        </p-icon-field>
      }

      <!-- Filtros próprios da tela, entre o título e a lista -->
      <ng-content select="[filtros]" />

      <!-- No computador o aviso está na alça de arraste, que o celular não tem -->
      @if (canReorder() && searchTerm()) {
        <p class="aviso-reordenar md:hidden text-color-secondary text-sm mt-0 mb-2" role="status">
          Limpe a busca para reordenar
        </p>
      }

      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (row of skeletonRows(); track row) {
            <p-skeleton height="4rem" />
          }
        </div>
      }

      <!-- ERRO DE CARGA: nunca se parece com lista vazia -->
      @if (!carregando() && estadoCarga.erroItens()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            [message]="'Não foi possível carregar os dados de ' + titulo()"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="estadoCarga.tentarNovamente()"
          />
        </div>
      }

      @if (!carregando() && !estadoCarga.erroItens() && estadoCarga.erroApoio()) {
        <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="mb-3">
          <div class="flex flex-wrap align-items-center gap-3">
            <span>Parte dos dados não carregou: os formulários podem ficar incompletos.</span>
            <p-button
              label="Tentar novamente"
              icon="pi pi-refresh"
              severity="secondary"
              [outlined]="true"
              (onClick)="estadoCarga.tentarNovamente()"
            />
          </div>
        </p-message>
      }

      @if (!carregando() && !estadoCarga.erroItens()) {
        <p-table
          [value]="grupos() ?? linhas()"
          [rowTrackBy]="trilhaDaLinha"
          [rowHover]="true"
          [paginator]="!grupos() && linhas().length > menorPagina()"
          [rows]="linhasPorPagina()"
          [first]="primeiraLinha()"
          (onPage)="mudarPagina($event)"
          [rowsPerPageOptions]="opcoesDeLinhas()"
          [reorderableColumns]="false"
          (onRowReorder)="handleRowReorder()"
        >
          <ng-template #header>
            @if (!tela.celular() && linhas().length > 0) {
              <tr>
                @if (canReorder()) {
                  <th style="width: 3rem"></th>
                }
                @for (col of colunas(); track col.field) {
                  <th [style]="col.width ? 'width: ' + col.width : ''">{{ col.header }}</th>
                }
                <th class="text-right" style="width: 8rem">Ações</th>
              </tr>
            }
          </ng-template>

          <ng-template #body let-item let-index="rowIndex">
            @if (ehGrupo(item)) {
              <tr>
                <td [attr.colspan]="emptyColspan()">
                  <app-cabecalho-grupo [grupo]="item" (alternar)="alternarGrupo.emit($event)" />
                </td>
              </tr>
            } @else if (tela.celular()) {
              <tr [class.linha-nova]="item.id === idNovo()" [class.p-datatable-row-selected]="item.id === idNovo() || aberta(item)" [attr.aria-current]="aberta(item) ? 'true' : null">
                <td>
                  <div class="flex align-items-center gap-3" style="min-height: 48px">
                    @if (comDetalhe()) {
                      <button
                        type="button"
                        class="abrir-detalhe flex-1 min-w-0"
                        style="min-height: 48px"
                        [attr.aria-label]="'Detalhes de ' + nomeDe(item)"
                        [attr.aria-describedby]="colunasDeApoio().length ? idDoApoio(item) : null"
                        (click)="abrirDetalhe(item)"
                      >
                        <ng-container *ngTemplateOutlet="resumoCelular; context: { item: item }" />
                      </button>
                    } @else {
                      <div class="flex-1 min-w-0">
                        <ng-container *ngTemplateOutlet="resumoCelular; context: { item: item }" />
                      </div>
                    }
                    <p-button
                      label="Ações"
                      icon="pi pi-ellipsis-v"
                      severity="secondary"
                      [text]="true"
                      [ariaLabel]="'Ações de ' + nomeDe(item)"
                      (onClick)="abrirAcoes($event, item, index, menu)"
                    />
                  </div>
                </td>
              </tr>
            } @else {
              <tr [pReorderableRow]="index" [class.linha-nova]="item.id === idNovo()" [class.p-datatable-row-selected]="item.id === idNovo() || aberta(item)" [attr.aria-current]="aberta(item) ? 'true' : null">
                @if (canReorder()) {
                  <td class="coluna-arraste">
                    @if (searchTerm()) {
                      <span class="pi pi-bars text-color-secondary opacity-40" pTooltip="Limpe a busca para reordenar"></span>
                    } @else {
                      <span class="pi pi-bars" pReorderableRowHandle pTooltip="Arrastar para reordenar"></span>
                    }
                  </td>
                }
                @for (col of colunas(); track col.field) {
                  <td [attr.data-label]="col.header" [class]="col === colunaTitulo() ? 'titulo-linha text-xl font-semibold' : ''">
                    @if (comDetalhe() && col === colunaTitulo()) {
                      <button
                        type="button"
                        class="abrir-detalhe inline-flex align-items-center gap-2"
                        [attr.aria-label]="'Detalhes de ' + nomeDe(item)"
                        (click)="abrirDetalhe(item)"
                      >
                        <ng-container *ngTemplateOutlet="valor; context: { item: item, col: col }" />
                        <i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
                      </button>
                    } @else {
                      <ng-container *ngTemplateOutlet="valor; context: { item: item, col: col }" />
                    }
                  </td>
                }
                <td class="text-right">
                  <p-button
                    label="Ações"
                    icon="pi pi-ellipsis-v"
                    severity="secondary"
                    [text]="true"
                    [ariaLabel]="'Ações de ' + nomeDe(item)"
                    (onClick)="abrirAcoes($event, item, index, menu)"
                  />
                </td>
              </tr>
            }
          </ng-template>

          <ng-template #emptymessage>
            <tr>
              <td [attr.colspan]="emptyColspan()" class="p-0">
                @if (searchTerm()) {
                  <app-empty-state
                    icon="pi pi-search"
                    [message]="'Nenhum registro em ' + titulo() + ' com “' + searchTerm() + '”'"
                    [description]="filtrado() ? 'Ajuste ou limpe a busca e os filtros para ver os registros.' : ''"
                    actionLabel="Limpar busca"
                    (action)="limparBusca()"
                  />
                } @else if (filtrado()) {
                  <app-empty-state
                    icon="pi pi-search"
                    message="Nenhum resultado para os filtros"
                    description="Ajuste ou limpe a busca e os filtros para ver os registros."
                  />
                } @else {
                  <app-empty-state
                    [message]="mensagemVazio() || 'Nenhum registro cadastrado em ' + titulo()"
                    [description]="apoioVazio() || subtitulo()"
                    [actionLabel]="tela.celular() ? '' : labelNovo()"
                    (action)="onCreate.emit()"
                  />
                }
              </td>
            </tr>
          </ng-template>
        </p-table>
      }

      <p-menu #menu [popup]="true" appendTo="body" [model]="acoes()" />
    </div>

    <ng-template #resumoCelular let-item="item">
      @if (colunaTitulo(); as principal) {
        <span class="titulo-linha block text-xl font-semibold" style="overflow-wrap: anywhere">
          @if (principal.field !== 'nome') {
            {{ principal.header }}
          }
          <ng-container *ngTemplateOutlet="valor; context: { item: item, col: principal }" />
        @if (comDetalhe()) {
          <i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
        }
        </span>
      }
      <span [id]="idDoApoio(item)" class="apoio-linha flex flex-wrap column-gap-3 text-sm text-color-secondary" style="overflow-wrap: anywhere">
        @for (col of colunasDeApoio(); track col.field) {
          <span class="apoio-item" [class.sem-valor]="semValor(item, col.field)">
            @if (isBooleanField(col.field, item)) {
              {{ col.header }}
            } @else {
              @if (levaRotulo(col.field)) {
                {{ col.header }}
              }
              <ng-container *ngTemplateOutlet="valor; context: { item: item, col: col }" />
            }
          </span>
        }
      </span>
    </ng-template>

    <ng-template #valor let-item="item" let-col="col">
      @if (customCell(); as celula) {
        <span class="celula-custom"><ng-container
          *ngTemplateOutlet="celula; context: { $implicit: item, col: col }"
        /></span>
      }
      <span class="celula-padrao">
        @if (isBooleanField(col.field, item)) {
          @if (item[col.field]) {
            <span>Sim</span>
          } @else {
            <span class="text-color-secondary">—</span>
          }
        } @else {
          <span>{{ item[col.field] ?? '—' }}</span>
        }
      </span>
    </ng-template>

    @if (temBarra()) {
      <app-barra-acoes [principal]="acaoNovo()" />
    }
  `,
})
export class BaseConfigTableComponent implements OnInit {
  // ----------------------------------------------------------------
  // Inputs
  // ----------------------------------------------------------------

  /** Nome da seção (ex: "Atributos") */
  titulo: InputSignal<string> = input.required<string>();

  /** Subtítulo/descrição opcional exibido abaixo do título */
  subtitulo: InputSignal<string> = input<string>('');

  /** Chave do "?" ao lado do título */
  ajuda: InputSignal<AjudaChave | null> = input<AjudaChave | null>(null);
  ajudaValores: InputSignal<AjudaValores> = input<AjudaValores>({});

  /** Label do botão "+ Novo" (padrão = titulo sem "s" final) */
  labelNovo: InputSignal<string> = input<string>('Novo');

  /** Texto próprio para a lista sem registros; sem isto, o de sempre */
  mensagemVazio: InputSignal<string> = input<string>('');
  apoioVazio: InputSignal<string> = input<string>('');

  /** Lista de itens a exibir na tabela */
  items: InputSignal<any[]> = input.required<any[]>();

  /** Exibe skeleton quando true */
  loading: InputSignal<boolean> = input<boolean>(false);

  /** Definição das colunas dinâmicas */
  columns: InputSignal<ConfigTableColumn[]> = input.required<ConfigTableColumn[]>();

  /** A tela filtrou a lista por conta própria: vazio não é "nada cadastrado" */
  filtrado: InputSignal<boolean> = input<boolean>(false);

  /** Filtros próprios da tela (além da busca): mudou, a lista volta à primeira página */
  recorte: InputSignal<unknown> = input<unknown>(null);

  /** Lista agrupada, com os cabeçalhos no meio: substitui os itens na tabela, sem paginação */
  grupos: InputSignal<any[] | null> = input<any[] | null>(null);
  alternarGrupo: OutputEmitterRef<string> = output<string>();

  /** Habilita drag-and-drop para reordenação de linhas */
  canReorder: InputSignal<boolean> = input<boolean>(false);

  /** Quantidade de linhas por página */
  rowsPerPage: InputSignal<number> = input<number>(10);

  /** O nome vira botão que abre o detalhe só de leitura */
  comDetalhe: InputSignal<boolean> = input<boolean>(false);

  /** Linha com o detalhe aberto */
  abertoId: InputSignal<number | null> = input<number | null>(null);

  // ----------------------------------------------------------------
  // Outputs
  // ----------------------------------------------------------------

  /** Toque no nome: a lista como está na tela (filtrada, todas as páginas) e a posição */
  onDetalhe: OutputEmitterRef<{ linhas: any[]; indice: number }> = output<{ linhas: any[]; indice: number }>();

  /** Clique em "+ Novo" */
  onCreate: OutputEmitterRef<void> = output<void>();

  /** Clique em editar — emite o item completo */
  onEdit: OutputEmitterRef<any> = output<any>();

  /** Clique em excluir — emite o item completo */
  onDelete: OutputEmitterRef<any> = output<any>();

  /**
   * Reordenação concluída — emite array com nova ordem.
   * Cada elemento: { itemId: number, novaOrdem: number }
   */
  onReorder: OutputEmitterRef<{ itemId: number; novaOrdem: number }[]> =
    output<{ itemId: number; novaOrdem: number }[]>();

  /** Texto de busca alterado */
  onSearch: OutputEmitterRef<string> = output<string>();

  // ----------------------------------------------------------------
  // Estado interno
  // ----------------------------------------------------------------

  private readonly endereco = buscaDoEndereco();
  protected searchTerm = signal('');
  protected estadoCarga = inject(ConfigLoadState);

  protected readonly tela = inject(TelaCelular);
  private readonly injetor = inject(Injector);

  /** O serviço só é pedido no celular: no computador a tabela não depende do jogo */
  protected temBarra = computed(() => {
    if (!this.tela.celular() || this.estadoCarga.erroItens()) return false;
    const jogo = untracked(() => this.injetor.get(CurrentGameService));
    return jogo.hasCurrentGame();
  });

  protected acaoNovo = computed<AcaoBarra>(() => ({
    id: 'novo',
    rotulo: this.labelNovo(),
    icone: 'pi pi-plus',
    executar: () => this.onCreate.emit(),
  }));

  /** A carga feita pela base também vale, além do input da tela */
  protected carregando = computed(() => this.loading() || this.estadoCarga.carregando());

  /** Template opcional da tela para desenhar células (`<ng-template #customCell>`) */
  protected customCell = contentChild<TemplateRef<unknown>>('customCell');

  private ordemNaTela = linkedSignal<{ itens: any[]; descartes: number }, OrdemNaTela | null>({
    source: () => ({ itens: this.items(), descartes: this.estadoCarga.ordensDescartadas() }),
    computation: ({ itens, descartes }, antes) =>
      antes?.value && antes.source.descartes === descartes && mesmaFonte(itens, antes.value.fonte)
        ? antes.value
        : null,
  });

  /** Sempre um array novo: o p-table reordena o que recebe */
  protected linhas = computed<any[]>(() => {
    const itens = [...this.items()];
    const posicoes = this.ordemNaTela()?.posicoes;
    if (!posicoes) return itens;

    // ordemExibicao acompanha: "Editar" não pode regravar a posição antiga
    return itens
      .sort((a, b) => posicoes.get(a.id)! - posicoes.get(b.id)!)
      .map((item) =>
        'ordemExibicao' in item ? { ...item, ordemExibicao: posicoes.get(item.id) } : item,
      );
  });

  protected linhasPorPagina = linkedSignal(() => this.rowsPerPage());
  protected menorPagina = computed(() => Math.min(this.rowsPerPage(), this.linhasPorPagina()));

  protected primeiraLinha = primeiraLinhaDaLista({
    total: () => this.linhas().length,
    porPagina: () => this.linhasPorPagina(),
    recorte: () => [
      this.estadoCarga.trocasDeJogo(), this.searchTerm(), this.recorte(), this.grupos() !== null,
    ],
  });
  protected idNovo = signal<number | null>(null);
  private idsVistos = new Set<number>();
  private idRolado: number | null = null;
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly automatico = detalheAutomatico({
    temDetalhe: () => this.comDetalhe(),
    pronta: () => !this.carregando() && !this.estadoCarga.erroItens(),
    registros: () => {
      const grupos = this.grupos();
      return grupos ? registrosNaTela<any>(grupos) : this.linhas();
    },
    abertoId: () => this.abertoId(),
    abrir: (detalhe) => this.onDetalhe.emit(detalhe),
  });

  /** Quem a pessoa mandou excluir: aberto, o detalhe passa ao seguinte */
  excluindo(item: { id?: number | null }): void {
    this.automatico.excluindo(item.id);
    this.onDelete.emit(item);
  }

  constructor() {
    this.endereco.chegadas.pipe(takeUntilDestroyed()).subscribe((termo) => this.filtrarPorEndereco(termo));
    effect(() => {
      const itens = this.items();
      untracked(() => this.irAoItemCriado(itens));
    });

    // "Próximo" no detalhe atravessa páginas: a lista vai junto. Só reage à troca de linha aberta
    effect(() => {
      const id = this.abertoId();
      untracked(() => {
        const posicao = this.linhas().findIndex((item) => item.id === id);
        if (posicao >= 0) this.primeiraLinha.set(posicao - (posicao % this.linhasPorPagina()));
      });
    });

    // Só depois do desenho a linha existe: a página pode ter acabado de trocar
    afterRenderEffect(() => {
      const id = this.idNovo();
      this.linhas();
      this.primeiraLinha();
      if (this.carregando() || id === null || id === this.idRolado) return;

      const linha = this.host.nativeElement.querySelector<HTMLElement>('.linha-nova');
      if (!linha) return;
      this.idRolado = id;
      const semMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      linha.scrollIntoView?.({ block: 'center', behavior: semMovimento ? 'auto' : 'smooth' });
    });
  }

  /** Quem veio por um link com `?busca=` já chega filtrando; no `ngOnInit`, o pai já escuta */
  ngOnInit(): void {
    const termo = this.endereco.termo();
    if (termo) this.filtrarPorEndereco(termo);
  }

  private filtrarPorEndereco(termo: string): void {
    this.searchTerm.set(termo);
    this.onSearch.emit(termo);
  }

  /** Um único id nunca visto, depois da primeira carga, é o item que acabou de ser criado */
  private irAoItemCriado(itens: any[]): void {
    const novos = itens.filter((item) => item?.id != null && !this.idsVistos.has(item.id));
    const jaCarregou = this.idsVistos.size > 0;
    novos.forEach((item) => this.idsVistos.add(item.id));
    if (!jaCarregou || novos.length !== 1 || this.searchTerm()) return;

    const posicao = itens.indexOf(novos[0]);
    this.idNovo.set(novos[0].id);
    this.primeiraLinha.set(posicao - (posicao % this.linhasPorPagina()));
  }

  protected mudarPagina(evento: { first: number; rows: number }): void {
    this.primeiraLinha.set(evento.first);
    this.linhasPorPagina.set(evento.rows);
    this.automatico.mudouDePagina(evento.first, evento.rows);
  }

  protected opcoesDeLinhas = computed(() =>
    [...new Set([5, 10, 25, 50, this.rowsPerPage()])].sort((a, b) => a - b),
  );

  protected skeletonRows = computed(() => [0, 1, 2]);
  protected readonly ehGrupo = ehGrupo;
  protected readonly trilhaDaLinha = trilhaDaLinha;

  /** A ordem é a posição na lista, não um texto */
  /** Minúsculas, menos as siglas: "Dificuldades de NPC" não vira "npc" */
  protected rotuloDaBusca = computed(() => 'Buscar ' + this.titulo()
    .split(' ')
    .map((palavra) => (/\p{Lu}.*\p{Lu}/u.test(palavra) ? palavra : palavra.toLowerCase()))
    .join(' '));

  private todasColunas = computed(() => this.columns().filter((c) => c.field !== 'ordemExibicao'));
  /** De 1440 a 1599 px o painel já diz o que o Resumo diria */
  protected colunas = computed(() =>
    this.aoLado() && !this.tela.muitoLarga()
      ? this.todasColunas().filter((c) => c.header !== 'Resumo')
      : this.todasColunas());
  protected colunaTitulo = computed(
    () => this.colunas().find((c) => c.field === 'nome') ?? this.colunas()[0],
  );
  protected colunasDeApoio = computed(() => this.colunas().filter((c) => c !== this.colunaTitulo()));

  /** Com poucas colunas, a tela não se estica e deixa um vazio no meio */
  private larguraMaxima = computed(() => (this.estreita() ? '720px' : '1280px'));
  private aoLado = computed(() => this.comDetalhe() && this.abertoId() !== null && this.tela.larga());
  private estreita = computed(() => this.todasColunas().length <= 2);
  /** Com o detalhe ao lado, a lista larga ocupa o que sobra; a estreita mantém o teto para não abrir vão */
  protected teto = computed(() => (this.aoLado() && !this.estreita() ? null : this.larguraMaxima()));
  /** A sobra da estreita se divide: metade antes dela, metade depois do painel */
  protected centrada = computed(() => this.aoLado() && this.estreita());

  protected mostraBusca = computed(
    () => this.items().length > 8 || this.searchTerm() !== '' || this.filtrado(),
  );

  /** Colspan da mensagem de vazio (colunas + ações + handle opcional) */
  protected emptyColspan = computed(() =>
    this.tela.celular() ? 1 : this.colunas().length + 1 + (this.canReorder() ? 1 : 0),
  );

  protected acoes = signal<MenuItem[]>([]);

  private static proxima = 0;
  private readonly prefixo = `apoio-${BaseConfigTableComponent.proxima++}-`;

  /** Agrupada, o mesmo registro aparece mais de uma vez: a chave da linha leva o grupo */
  protected idDoApoio(item: any): string {
    // aria-describedby separa ids por espaço, e a tag do grupo pode ter espaço
    return this.prefixo + String(item.chaveDaLinha ?? item.id).replace(/\s+/g, '-');
  }

  protected nomeDe(item: any): string {
    if (item.nome) return item.nome;
    const coluna = this.colunaTitulo();
    return coluna && item[coluna.field] != null ? `${coluna.header} ${item[coluna.field]}` : 'registro';
  }

  protected semValor(item: any, campo: string): boolean {
    const valor = item[campo];
    return valor === null || valor === undefined || valor === '' || valor === false;
  }

  protected abrirDetalhe(item: any): void {
    this.automatico.tocou();
    const grupos = this.grupos();
    const linhas = grupos ? registrosNaTela<any>(grupos) : [...this.linhas()];
    this.onDetalhe.emit({ linhas, indice: linhas.findIndex((linha) => linha.id === item.id) });
  }

  protected aberta(item: any): boolean {
    return this.comDetalhe() && item.id === this.abertoId();
  }

  protected abrirAcoes(evento: Event, item: any, indice: number, menu: Menu): void {
    const mover: MenuItem[] =
      this.canReorder() && !this.searchTerm()
        ? [
            { label: 'Subir', icon: 'pi pi-arrow-up', disabled: indice === 0, command: () => this.mover(indice, -1) },
            {
              label: 'Descer',
              icon: 'pi pi-arrow-down',
              disabled: indice === this.linhas().length - 1,
              command: () => this.mover(indice, 1),
            },
          ]
        : [];
    this.acoes.set([
      { label: 'Editar', icon: 'pi pi-pencil', command: () => this.onEdit.emit(item) },
      ...mover,
      { separator: true },
      { label: 'Excluir', icon: 'pi pi-trash', command: () => this.excluindo(item) },
    ]);
    menu.toggle(evento);
  }

  protected limparBusca(): void {
    this.searchTerm.set('');
    this.onSearchChange('');
  }

  // ----------------------------------------------------------------
  // Handlers
  // ----------------------------------------------------------------

  protected onSearchChange(term: string): void {
    this.endereco.mudou(term);
    this.onSearch.emit(term);
  }

  protected mover(indice: number, passo: -1 | 1): void {
    const linhas = [...this.linhas()];
    [linhas[indice], linhas[indice + passo]] = [linhas[indice + passo], linhas[indice]];
    this.gravarOrdem(linhas);
  }

  /** O p-table já reordenou `linhas()` antes de emitir: só numerar */
  protected handleRowReorder(): void {
    this.gravarOrdem(this.linhas());
  }

  private gravarOrdem(linhas: any[]): void {
    // Com busca, a lista é parcial e numerar 1..n repetiria a ordem dos ocultos
    if (this.searchTerm()) return;

    const payload = linhas
      .filter((item) => item?.id != null)
      .map((item, index) => ({ itemId: item.id as number, novaOrdem: index + 1 }));

    const anterior = this.ordemNaTela();
    this.ordemNaTela.set({
      fonte: anterior?.fonte ?? this.items().map((item) => item.id),
      posicoes: new Map(payload.map((p) => [p.itemId, p.novaOrdem])),
    });

    this.onReorder.emit(payload);
  }

  // ----------------------------------------------------------------
  // Helpers para renderização condicional de colunas
  // ----------------------------------------------------------------

  /** Campos que devem ser renderizados como valor booleano ("Sim") */
  protected isBooleanField(field: string, item: any): boolean {
    const booleanFields = [
      'permitirRenascimento',
      'ativo',
      'visivel',
      'publico',
      'isNpc',
    ];
    return booleanFields.includes(field) && typeof item?.[field] === 'boolean';
  }

  /** Na linha do celular não há cabeçalho: todo dado diz o nome, menos o que se explica sozinho */
  protected levaRotulo(field: string): boolean {
    return !['sigla', 'abreviacao', 'codigo', 'resumo', 'quantidade'].includes(field);
  }
}
