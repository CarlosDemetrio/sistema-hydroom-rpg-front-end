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
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { ConfigLoadState } from './config-load-state.service';
import { AjudaComponent } from '../../ajuda/ajuda.component';
import { AjudaChave, AjudaValores } from '../../ajuda/ajuda.textos';
import { AcaoBarra, BarraAcoesComponent } from '../barra-acoes/barra-acoes.component';
import { TelaCelular } from '../barra-acoes/tela-celular.service';
import { CurrentGameService } from '@core/services/current-game.service';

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
    AjudaComponent,
    BarraAcoesComponent,
    FormsModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MessageModule,
    NgTemplateOutlet,
    SkeletonModule,
    TableModule,
    TagModule,
    TooltipModule,
  ],
  // O template da tela só cobre algumas colunas: nas outras vale o conteúdo padrão
  styles: `
    :host ::ng-deep .linha-nova > td {
      background: color-mix(in srgb, var(--p-primary-color) 12%, transparent);
    }

    .celula-custom:not(:empty) + .celula-padrao {
      display: none;
    }

    /* No celular cada linha vira um cartão: sem rolagem horizontal */
    @media (max-width: 767px) {
      :host ::ng-deep .p-datatable-table,
      :host ::ng-deep .p-datatable-tbody,
      :host ::ng-deep .p-datatable-tbody > tr,
      :host ::ng-deep .p-datatable-tbody > tr > td {
        display: block;
        width: 100%;
        min-width: 0;
      }

      :host ::ng-deep .p-datatable-thead {
        display: none;
      }

      :host ::ng-deep .p-datatable-tbody > tr {
        border-bottom: 1px solid var(--app-surface-border);
        padding: 0.5rem 0;
      }

      :host ::ng-deep .p-datatable-tbody > tr > td {
        border: 0;
        padding: 0.25rem 0.5rem;
        overflow-wrap: anywhere;
      }

      :host ::ng-deep .p-datatable-tbody > tr > td[data-label] {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        text-align: right;
      }

      td[data-label]::before {
        content: attr(data-label);
        font-weight: 600;
        text-align: left;
        color: var(--app-text-secondary);
        /* "Descrição" não parte ao meio; rótulo longo quebra entre palavras */
        flex-shrink: 0;
        max-width: 50%;
        overflow-wrap: normal;
      }

      /* Arrastar linha não funciona com o toque */
      .coluna-arraste {
        display: none !important;
      }
    }
  `,
  template: `
    <!-- ================================================================
         HEADER: título + botão Novo + busca
    ================================================================ -->
    <div
      class="flex flex-column md:flex-row align-items-start md:align-items-center
             justify-content-between gap-3 mb-4"
    >
      <!-- Título -->
      <div class="flex flex-column gap-1">
        <div class="flex align-items-center gap-1">
          <h2 class="text-2xl font-bold m-0">
            <i class="pi pi-cog text-primary mr-2"></i>
            {{ titulo() }}
          </h2>
          @if (ajuda(); as chave) {
            <app-ajuda [chave]="chave" [valores]="ajudaValores()" />
          }
        </div>
        @if (subtitulo()) {
          <p class="text-color-secondary text-sm m-0">{{ subtitulo() }}</p>
        }
      </div>

      <!-- Controles direita: busca + botão novo -->
      <div class="flex align-items-center gap-2 flex-wrap w-full md:w-auto">
        <!-- Campo de busca -->
        <p-icon-field iconPosition="left" class="flex-1 md:flex-none">
          <p-inputicon class="pi pi-search" />
          <input
            pInputText
            type="text"
            [placeholder]="'Buscar ' + titulo().toLowerCase() + '...'"
            [(ngModel)]="searchTerm"
            (ngModelChange)="onSearchChange($event)"
            class="w-full md:w-14rem"
          />
        </p-icon-field>

        <!-- Botão Novo: no celular ele desce para a barra -->
        @if (!tela.celular()) {
          <p-button
            [label]="labelNovo()"
            icon="pi pi-plus"
            (onClick)="onCreate.emit()"
          />
        }
      </div>
    </div>

    <!-- Filtros próprios da tela, entre o título e a lista -->
    <ng-content select="[filtros]" />

    <!-- No computador o aviso está na alça de arraste, que o celular não tem -->
    @if (canReorder() && searchTerm()) {
      <p class="aviso-reordenar md:hidden text-color-secondary text-sm mt-0 mb-2" role="status">
        Limpe a busca para reordenar
      </p>
    }

    <!-- ================================================================
         SKELETON — exibido enquanto loading = true
    ================================================================ -->
    @if (carregando()) {
      <div class="flex flex-column gap-2">
        <!-- Cabeçalho fake -->
        <div class="flex gap-3 px-3 py-2">
          @for (col of columns(); track col.field) {
            <p-skeleton height="1.5rem" [style]="{ flex: '1' }" />
          }
          <p-skeleton height="1.5rem" width="6rem" />
        </div>
        <!-- Linhas fake -->
        @for (row of skeletonRows(); track row) {
          <div class="flex gap-3 px-3 py-2 border-round surface-100">
            @for (col of columns(); track col.field) {
              <p-skeleton height="1.25rem" [style]="{ flex: '1' }" />
            }
            <p-skeleton height="1.25rem" width="6rem" />
          </div>
        }
      </div>
    }

    <!-- ERRO DE CARGA: nunca se parece com lista vazia -->
    @if (!carregando() && estadoCarga.erroItens()) {
      <p-message severity="error">
        <div class="flex flex-wrap align-items-center gap-3">
          <span>Não foi possível carregar os dados de {{ titulo() }}.</span>
          <p-button
            label="Tentar novamente"
            icon="pi pi-refresh"
            size="small"
            severity="secondary"
            [outlined]="true"
            (onClick)="estadoCarga.tentarNovamente()"
          />
        </div>
      </p-message>
    }

    @if (!carregando() && !estadoCarga.erroItens() && estadoCarga.erroApoio()) {
      <p-message severity="warn" styleClass="mb-3">
        <div class="flex flex-wrap align-items-center gap-3">
          <span>Parte dos dados não carregou: os formulários podem ficar incompletos.</span>
          <p-button
            label="Tentar novamente"
            icon="pi pi-refresh"
            size="small"
            severity="secondary"
            [outlined]="true"
            (onClick)="estadoCarga.tentarNovamente()"
          />
        </div>
      </p-message>
    }

    <!-- ================================================================
         TABELA — exibida quando loading = false
    ================================================================ -->
    @if (!carregando() && !estadoCarga.erroItens()) {
      <p-table
        [value]="linhas()"
        [rowHover]="true"
        [paginator]="linhas().length > menorPagina()"
        [rows]="linhasPorPagina()"
        [first]="primeiraLinha()"
        (onPage)="mudarPagina($event)"
        [rowsPerPageOptions]="opcoesDeLinhas()"
        [reorderableColumns]="false"
        (onRowReorder)="handleRowReorder()"
        class="rpg-table"
        [scrollable]="true"
      >
        <!-- ---- CABEÇALHO ---- -->
        <ng-template #header>
          <tr>
            <!-- Coluna drag handle (quando reordenável) -->
            @if (canReorder()) {
              <th style="width: 3rem"></th>
            }

            <!-- Colunas dinâmicas -->
            @for (col of columns(); track col.field) {
              <th [style]="col.width ? 'width: ' + col.width : ''">
                {{ col.header }}
              </th>
            }

            <!-- Coluna de ações (fixa) -->
            <th class="text-center" style="width: 8rem">Ações</th>
          </tr>
        </ng-template>

        <!-- ---- CORPO ---- -->
        <ng-template #body let-item let-index="rowIndex">
          <tr [pReorderableRow]="index" [class.linha-nova]="item.id === idNovo()">

            <!-- Drag handle -->
            @if (canReorder()) {
              <td class="coluna-arraste">
                @if (searchTerm()) {
                  <span
                    class="pi pi-bars text-color-secondary opacity-40"
                    pTooltip="Limpe a busca para reordenar"
                  ></span>
                } @else {
                  <span
                    class="pi pi-bars rpg-drag-handle"
                    pReorderableRowHandle
                    pTooltip="Arrastar para reordenar"
                  ></span>
                }
              </td>
            }

            <!-- Colunas dinâmicas -->
            @for (col of columns(); track col.field) {
              <td [attr.data-label]="col.header">
                @if (customCell(); as celula) {
                  <span class="celula-custom"><ng-container
                    *ngTemplateOutlet="celula; context: { $implicit: item, col: col }"
                  /></span>
                }
                <span class="celula-padrao">
                <!-- Detecta se é campo de sigla/abreviação para estilizar como badge -->
                @if (isAbreviacaoField(col.field)) {
                  <span class="badge-atributo">{{ item[col.field] ?? '—' }}</span>
                } @else if (isBooleanField(col.field, item)) {
                  @if (item[col.field]) {
                    <p-tag severity="warn" value="Sim" icon="pi pi-check" />
                  } @else {
                    <span class="text-color-secondary">—</span>
                  }
                } @else if (isNumericField(col.field, item)) {
                  <span class="valor-numerico--sm">{{ item[col.field] ?? '—' }}</span>
                } @else {
                  <span>{{ item[col.field] ?? '—' }}</span>
                }
                </span>
              </td>
            }

            <!-- Ações -->
            <td class="text-center">
              <div class="flex gap-1 justify-content-center">
                <!-- No toque, subir e descer substituem o arraste -->
                @if (canReorder() && !searchTerm()) {
                  <p-button
                    class="md:hidden"
                    icon="pi pi-arrow-up"
                    [rounded]="true"
                    [text]="true"
                    severity="secondary"
                    [ariaLabel]="'Subir ' + (item.nome ?? 'registro')"
                    [disabled]="index === 0"
                    (onClick)="mover(index, -1)"
                  />
                  <p-button
                    class="md:hidden"
                    icon="pi pi-arrow-down"
                    [rounded]="true"
                    [text]="true"
                    severity="secondary"
                    [ariaLabel]="'Descer ' + (item.nome ?? 'registro')"
                    [disabled]="index === linhas().length - 1"
                    (onClick)="mover(index, 1)"
                  />
                }
                <p-button
                  icon="pi pi-pencil"
                  [ariaLabel]="'Editar ' + (item.nome ?? 'registro')"
                  [rounded]="true"
                  [text]="true"
                  severity="secondary"
                  (onClick)="onEdit.emit(item)"
                  pTooltip="Editar"
                  tooltipPosition="top"
                />
                <p-button
                  icon="pi pi-trash"
                  [ariaLabel]="'Excluir ' + (item.nome ?? 'registro')"
                  [rounded]="true"
                  [text]="true"
                  severity="danger"
                  (onClick)="onDelete.emit(item)"
                  pTooltip="Excluir"
                  tooltipPosition="top"
                />
              </div>
            </td>
          </tr>
        </ng-template>

        <!-- ---- ESTADO VAZIO ---- -->
        <ng-template #emptymessage>
          <tr>
            <td [attr.colspan]="emptyColspan()" class="p-0">
              <div class="rpg-empty-state">
                <i class="pi pi-inbox rpg-empty-state__icon"></i>
                @if (searchTerm() || filtrado()) {
                  <p class="rpg-empty-state__title">Nenhum resultado para a busca</p>
                  <p class="rpg-empty-state__subtitle">
                    Ajuste ou limpe a busca{{ filtrado() ? ' e os filtros' : '' }} para ver os registros.
                  </p>
                } @else {
                  <p class="rpg-empty-state__title">Nenhum registro cadastrado em {{ titulo() }}</p>
                  @if (subtitulo()) {
                    <p class="rpg-empty-state__subtitle">{{ subtitulo() }}</p>
                  }
                  <p class="rpg-empty-state__subtitle">
                    Clique em "{{ labelNovo() }}" para criar o primeiro registro.
                  </p>
                }
                @if (!tela.celular()) {
                  <p-button
                    [label]="labelNovo()"
                    icon="pi pi-plus"
                    size="small"
                    (onClick)="onCreate.emit()"
                  />
                }
              </div>
            </td>
          </tr>
        </ng-template>
      </p-table>
    }

    @if (temBarra()) {
      <app-barra-acoes [principal]="acaoNovo()" />
    }
  `,
})
export class BaseConfigTableComponent {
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

  /** Lista de itens a exibir na tabela */
  items: InputSignal<any[]> = input.required<any[]>();

  /** Exibe skeleton quando true */
  loading: InputSignal<boolean> = input<boolean>(false);

  /** Definição das colunas dinâmicas */
  columns: InputSignal<ConfigTableColumn[]> = input.required<ConfigTableColumn[]>();

  /** A tela filtrou a lista por conta própria: vazio não é "nada cadastrado" */
  filtrado: InputSignal<boolean> = input<boolean>(false);

  /** Habilita drag-and-drop para reordenação de linhas */
  canReorder: InputSignal<boolean> = input<boolean>(false);

  /** Quantidade de linhas por página */
  rowsPerPage: InputSignal<number> = input<number>(10);

  // ----------------------------------------------------------------
  // Outputs
  // ----------------------------------------------------------------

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

  protected primeiraLinha = signal(0);
  protected idNovo = signal<number | null>(null);
  private idsVistos = new Set<number>();
  private idRolado: number | null = null;
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect(() => {
      const itens = this.items();
      untracked(() => this.irAoItemCriado(itens));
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
  }

  protected opcoesDeLinhas = computed(() =>
    [...new Set([5, 10, 25, 50, this.rowsPerPage()])].sort((a, b) => a - b),
  );

  /** Linha de skeleton: array fixo de 8 elementos para @for */
  protected skeletonRows = computed(() => Array.from({ length: 8 }, (_, i) => i));

  /** Colspan da mensagem de vazio (colunas + ações + handle opcional) */
  protected emptyColspan = computed(
    () => this.columns().length + 1 + (this.canReorder() ? 1 : 0),
  );

  // ----------------------------------------------------------------
  // Handlers
  // ----------------------------------------------------------------

  protected onSearchChange(term: string): void {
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

  /** Campos que devem ser renderizados como badge de atributo */
  protected isAbreviacaoField(field: string): boolean {
    return ['abreviacao', 'sigla', 'codigo'].includes(field);
  }

  /** Campos que devem ser renderizados como valor booleano com p-tag */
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

  /** Campos que devem ser renderizados como valor numérico */
  protected isNumericField(field: string, item: any): boolean {
    const numericFields = [
      'ordemExibicao',
      'nivel',
      'valorMinimo',
      'valorMaximo',
      'nivelMaximo',
      'numeroFaces',
      'porcentagemVida',
      'xpNecessaria',
      'pontosAtributo',
      'pontosAptidao',
      'limitadorAtributo',
      'pontosGanhos',
    ];
    return numericFields.includes(field) && typeof item?.[field] === 'number';
  }
}
