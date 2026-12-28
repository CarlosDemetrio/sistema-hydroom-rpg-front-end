import { primeiraLinhaDaLista } from '@shared/paginacao/primeira-linha';
import { buscaDoEndereco } from '@shared/components/base-config/busca-do-endereco';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal, ViewChild } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { MessageModule } from 'primeng/message';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { FormsModule } from '@angular/forms';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  TipoItemConfig,
  CategoriaItem,
  SubcategoriaItem,
  CATEGORIA_LABELS,
  SUBCATEGORIA_LABELS,
  SUBCATEGORIA_POR_CATEGORIA,
  CATEGORIA_SEVERITY,
  TagSeverity,
} from '@core/models/tipo-item-config.model';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { TABELA_EM_CARTOES } from '@shared/styles/tabela-em-cartoes.styles';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TipoItemConfigService } from '@core/services/business/config/tipo-item-config.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { detalheAutomatico } from '@shared/components/detalhe/abertura-automatica';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { Descarte } from '@shared/components/config-dialogo/descarte';

interface SelectOption<T> {
  label: string;
  value: T;
}

/**
 * TiposItemConfigComponent — CRUD de Tipos de Item.
 *
 * Migrado para estender BaseConfigComponent.
 * Mantém tabela customizada (rowGroupMode subheader por categoria) pois
 * BaseConfigTableComponent não suporta agrupamento de linhas.
 *
 * Endpoint: /api/v1/configuracoes/tipos-item
 */
@Component({
  selector: 'app-tipos-item-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    AjudaComponent,
    ReactiveFormsModule,
    FormsModule,
    BadgeModule,
    BarraAcoesComponent,
    ButtonModule,
    DetalheGavetaComponent,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    IconFieldModule,
    InputIconModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    TableModule,
    TagModule,
    TextareaModule,
    TooltipModule,
  ],
  providers: [ConfirmationService],
  styles: [
    TABELA_EM_CARTOES,
    `
    @media (max-width: 767px) {
      :host ::ng-deep .p-datatable-tbody > tr > td {
        text-align: left;
      }
    }
  `,
  ],
  template: `


      @if (!hasGame()) {
        <div class="surface-100 flex align-items-center gap-3 p-4 border-round mb-4">
          <i class="pi pi-exclamation-triangle text-2xl text-orange-400"></i>
          <div>
            <p class="font-semibold m-0 mb-1">Nenhum jogo selecionado</p>
            <p class="text-sm text-color-secondary m-0">
              Selecione um jogo no cabeçalho para gerenciar Tipos de Item.
            </p>
          </div>
        </div>
      }

      <div class="flex align-items-start">
      <div class="min-w-0" style="flex: 1000 1 0%"
        [style.max-width]="detalheId() !== null && tela.larga() ? null : '1280px'">
      <!-- Header: título + busca + botão Novo -->
      <div
        class="flex flex-column md:flex-row align-items-start md:align-items-center
               justify-content-between gap-3 mb-4"
      >
        <div class="flex flex-column gap-1">
          <div class="flex align-items-center gap-1">
            <h1 class="text-3xl md:text-4xl font-semibold m-0">Tipos de Item</h1>
            <app-ajuda chave="config.tipoItem.tela" />
          </div>
          <p class="text-color-secondary text-sm m-0">
            Espada, Arco, Poção… Todo item do catálogo precisa de um tipo.
          </p>
        </div>

        <div class="flex align-items-center gap-2 flex-wrap w-full md:w-auto">
          <!-- Campo de busca -->
          <p-icon-field iconPosition="left" class="flex-1 md:flex-none">
            <p-inputicon class="pi pi-search" />
            <input
              pInputText
              type="text"
              placeholder="Buscar tipos de item..."
              [(ngModel)]="searchTermLocal"
              (ngModelChange)="buscar($event)"
              aria-label="Buscar tipos de item"
              class="w-full md:w-14rem"
            />
          </p-icon-field>

          <!-- Botão Novo -->
          @if (!tela.celular()) {
            <p-button
              label="Novo Tipo"
              icon="pi pi-plus"
              (onClick)="openDialog()"
            />
          }
        </div>
      </div>

      <!-- Erro de carga: nunca se parece com lista vazia -->
      @if (carga.erro()) {
        <p-message severity="error" styleClass="w-full mb-3">
          <div class="flex flex-wrap align-items-center gap-3">
            <span>Não foi possível carregar os dados de Tipos de Item.</span>
            <p-button
              label="Tentar novamente"
              icon="pi pi-refresh"
              severity="secondary"
              [outlined]="true"
              (onClick)="carga.tentarNovamente()"
            />
          </div>
        </p-message>
      }

      @if (!carga.erro()) {
        <!-- Tabela com agrupamento por categoria -->
        <p-table
          [value]="filteredItems()"
          [loading]="loading() || carga.carregando()"
          [paginator]="filteredItems().length > 10"
          [rows]="linhasPorPagina()"
          [first]="primeiraLinha()"
          (onPage)="primeiraLinha.set($event.first); linhasPorPagina.set($event.rows)"
          [rowsPerPageOptions]="[10, 25, 50]"
          styleClass="p-datatable-sm"
          [rowGroupMode]="'subheader'"
          groupRowsBy="categoria"
          sortField="categoria"
          [sortOrder]="1"
        >
          <ng-template #header>
            <tr>
              <th>Nome</th>
              <th>Categoria</th>
              <th>Subcategoria</th>
              <th style="width: 6rem">2 Mãos</th>
              <th style="width: 6rem">Ordem</th>
              <th style="width: 8rem" class="text-center">Ações</th>
            </tr>
          </ng-template>

          <ng-template #groupheader let-tipo>
            <tr pRowGroupHeader>
              <td colspan="6">
                <div class="flex align-items-center gap-2 py-1">
                  <p-tag
                    [value]="getCategoriaLabel(tipo.categoria)"
                    [severity]="getCategoriaSeverity(tipo.categoria)"
                  />
                  <span class="font-semibold text-color-secondary text-sm">
                    {{ contarPorCategoria(tipo.categoria) }} tipo(s)
                  </span>
                </div>
              </td>
            </tr>
          </ng-template>

          <ng-template #body let-tipo>
            <tr [class.p-datatable-row-selected]="tipo.id === detalheId()" [attr.aria-current]="tipo.id === detalheId() ? 'true' : null">
              <td class="font-semibold" data-label="Nome">
                <button
                  type="button"
                  class="bg-transparent border-none p-0 text-left cursor-pointer"
                  style="font: inherit; color: inherit; min-height: 48px"
                  [attr.aria-label]="'Detalhes de ' + tipo.nome"
                  (click)="abrirDetalheDoTipo(tipo)"
                >
                  {{ tipo.nome }}&nbsp;<i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
                </button>
              </td>
              <td data-label="Categoria">
                <p-tag
                  [value]="getCategoriaLabel(tipo.categoria)"
                  [severity]="getCategoriaSeverity(tipo.categoria)"
                />
              </td>
              <td class="text-sm text-color-secondary" data-label="Subcategoria">
                {{ tipo.subcategoria ? getSubcategoriaLabel(tipo.subcategoria) : '—' }}
              </td>
              <td class="md:text-center" data-label="2 Mãos">
                @if (tipo.requerDuasMaos) {
                  <i class="pi pi-check-circle text-green-400" pTooltip="Requer duas mãos"></i>
                } @else {
                  <span class="text-color-secondary">—</span>
                }
              </td>
              <td class="md:text-center" data-label="Ordem">{{ tipo.ordemExibicao }}</td>
              <td class="text-center">
                <div class="flex gap-1 justify-content-end md:justify-content-center">
                  <p-button
                    icon="pi pi-pencil"
                    [ariaLabel]="'Editar ' + tipo.nome"
                    [rounded]="true"
                    [text]="true"
                    severity="secondary"
                    (onClick)="openDialog(tipo)"
                    pTooltip="Editar"
                    tooltipPosition="top"
                  />
                  <p-button
                    icon="pi pi-trash"
                    [ariaLabel]="'Excluir ' + tipo.nome"
                    [rounded]="true"
                    [text]="true"
                    severity="danger"
                    (onClick)="confirmDelete(tipo.id!)"
                    pTooltip="Excluir"
                    tooltipPosition="top"
                  />
                </div>
              </td>
            </tr>
          </ng-template>

          <ng-template #emptymessage>
            <tr>
              <td colspan="6" class="p-0">
                <div class="rpg-empty-state">
                  <i class="pi pi-inbox rpg-empty-state__icon"></i>
                  @if (searchQuery()) {
                    <p class="rpg-empty-state__title">Nenhum resultado para a busca</p>
                    <p class="rpg-empty-state__subtitle">Ajuste ou limpe a busca para ver os tipos.</p>
                  } @else {
                    <p class="rpg-empty-state__title">Nenhum tipo de item cadastrado</p>
                    <p class="rpg-empty-state__subtitle">
                      O tipo diz o que o item é (Espada, Poção) e é obrigatório para criar itens.
                    </p>
                    @if (!tela.celular()) {
                      <p-button label="Novo Tipo" icon="pi pi-plus" (onClick)="openDialog()" />
                    }
                  }
                </div>
              </td>
            </tr>
          </ng-template>
        </p-table>
      }
      </div>

      <app-detalhe-gaveta
        [editando]="dialogVisible()"
        tipo="tipoItem"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="items()"
        [indice]="detalheAberto()?.indice ?? null"
        [podeEditar]="true"
        (indiceMudou)="irNoDetalhe($event)"
        (editar)="openDialog($event)"
        (fechou)="fecharDetalhe()"
      />
      </div>


    @if (tela.celular() && hasGame() && !carga.erro()) {
      <app-barra-acoes [principal]="acaoNovo" />
    }

    <!-- Dialog de criação/edição -->
    <p-dialog
      #dialogo
      [visible]="dialogVisible()"
      (visibleChange)="onDialogVisibleChange($event)"
      [header]="editMode() ? 'Editar Tipo de Item' : 'Novo Tipo de Item'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4 p-2">

          <!-- Nome -->
          <div class="flex flex-column gap-2">
            <label for="tipo-nome" class="font-semibold">
              Nome <span class="text-red-400">*</span>
            </label>
            <input
              pInputText
              id="tipo-nome"
              formControlName="nome"
              placeholder="Ex: Espada Longa, Poção de Cura..."
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
              <small class="text-red-400">
                @if (form.get('nome')?.errors?.['required']) { Campo obrigatório }
                @if (form.get('nome')?.errors?.['minlength']) { Mínimo de 2 caracteres }
              </small>
            }
          </div>

          <!-- Categoria -->
          <div class="flex flex-column gap-2">
            <label for="tipo-categoria" class="font-semibold">
              Categoria <span class="text-red-400">*</span>
            </label>
            <p-select
              inputId="tipo-categoria"
              appendTo="body"
              formControlName="categoria"
              [invalid]="!!form.get('categoria')?.invalid && !!form.get('categoria')?.touched"
              [options]="categoriaOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Selecione uma categoria..."
              (onChange)="onCategoriaChange()"
            />
            @if (form.get('categoria')?.invalid && form.get('categoria')?.touched) {
              <small class="text-red-400">Campo obrigatório</small>
            }
          </div>

          <!-- Subcategoria (filtrada por categoria) -->
          @if (subcategoriaOptions().length > 0) {
            <div class="flex flex-column gap-2">
              <label for="tipo-subcategoria" class="font-semibold">Subcategoria</label>
              <p-select
                inputId="tipo-subcategoria"
                appendTo="body"
                formControlName="subcategoria"
                [options]="subcategoriaOptions()"
                optionLabel="label"
                optionValue="value"
                placeholder="Selecione uma subcategoria..."
              />
            </div>
          }

          <!-- Requer Duas Mãos -->
          <div class="flex align-items-center gap-2">
            <p-checkbox inputId="tipo-requerDuasMaos" formControlName="requerDuasMaos" [binary]="true" />
            <label for="tipo-requerDuasMaos" class="font-semibold cursor-pointer">
              Requer Duas Mãos
            </label>
            <app-ajuda chave="config.tipoItem.duasMaos" />
          </div>

          <!-- Ordem -->
          <div class="flex flex-column gap-2">
            <label for="tipo-ordem" class="font-semibold">
              Ordem de Exibição
            </label>
            <p-input-number
              inputId="tipo-ordem"
              [maxFractionDigits]="0"
              formControlName="ordemExibicao"
              [min]="1"
            />
          </div>

          <!-- Descrição -->
          <div class="flex flex-column gap-2">
            <label for="tipo-descricao" class="font-semibold">Descrição</label>
            <textarea
              pTextarea
              id="tipo-descricao"
              formControlName="descricao"
              [rows]="2"
              placeholder="Descrição opcional do tipo de item..."
              [autoResize]="true"
            ></textarea>
          </div>

        </div>

        <!-- Enter salva: os botões visíveis ficam no rodapé do diálogo -->
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <app-aviso-nao-salvo />
          <div class="flex justify-content-end gap-2">
            <p-button label="Cancelar" severity="secondary" [outlined]="true" (onClick)="pedirFechar()" />
            <p-button
              [label]="editMode() ? 'Salvar Alterações' : 'Criar Tipo'"
              icon="pi pi-check"
              [loading]="salvando()"
              (onClick)="save()"
            />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class TiposItemConfigComponent extends BaseConfigComponent<
  TipoItemConfig,
  TipoItemConfigService
> {
  protected override service = inject(TipoItemConfigService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly carga = inject(ConfigLoadState);
  protected readonly tela = inject(TelaCelular);

  protected readonly acaoNovo: AcaoBarra = {
    id: 'novo-tipo',
    rotulo: 'Novo Tipo',
    icone: 'pi pi-plus',
    executar: () => this.openDialog(),
  };

  // ---- Estado específico desta tela ----
  protected readonly loading = signal(false);
  private readonly endereco = buscaDoEndereco();
  protected readonly searchQuery = signal(this.endereco.termo());
  protected searchTermLocal = this.endereco.termo();

  protected buscar(termo: string): void {
    this.endereco.mudou(termo);
    this.searchQuery.set(termo);
  }

  protected readonly linhasPorPagina = signal(10);
  protected readonly primeiraLinha = primeiraLinhaDaLista({
    total: () => this.filteredItems().length,
    porPagina: () => this.linhasPorPagina(),
    recorte: () => [this.currentGameId(), this.searchQuery()],
  });

  /** A tabela agrupa por categoria, mantendo a ordem dentro de cada uma */
  private naOrdemDaTela(): TipoItemConfig[] {
    return [...this.filteredItems()].sort((a, b) => a.categoria.localeCompare(b.categoria));
  }

  private readonly automatico = detalheAutomatico({
    temDetalhe: () => true,
    pronta: () => !this.loading() && !this.carga.carregando() && !this.carga.erro(),
    registros: () => this.naOrdemDaTela(),
    abertoId: () => this.detalheId(),
    abrir: (detalhe) => this.abrirDetalhe(detalhe),
  });

  protected abrirDetalheDoTipo(tipo: TipoItemConfig): void {
    this.automatico.tocou();
    const linhas = this.naOrdemDaTela();
    this.abrirDetalhe({ linhas, indice: linhas.findIndex((linha) => linha.id === tipo.id) });
  }

  /** "Próximo" no detalhe atravessa páginas: a lista vai junto */
  override irNoDetalhe(indice: number): void {
    super.irNoDetalhe(indice);
    const posicao = this.naOrdemDaTela().findIndex((tipo) => tipo.id === this.detalheId());
    if (posicao >= 0) this.primeiraLinha.set(posicao - (posicao % this.linhasPorPagina()));
  }

  // ---- Opções de categoria/subcategoria ----
  protected readonly categoriaOptions: SelectOption<CategoriaItem>[] = (
    Object.keys(CATEGORIA_LABELS) as CategoriaItem[]
  ).map((key) => ({ label: CATEGORIA_LABELS[key], value: key }));

  /** Espelho do control: o formulário não é signal e o computed não o enxergaria */
  protected readonly categoriaSelecionada = signal<CategoriaItem | null>(null);

  protected readonly subcategoriaOptions = computed((): SelectOption<SubcategoriaItem>[] => {
    const categoria = this.categoriaSelecionada();
    if (!categoria) return [];
    return (SUBCATEGORIA_POR_CATEGORIA[categoria] ?? []).map((sub) => ({
      label: SUBCATEGORIA_LABELS[sub],
      value: sub,
    }));
  });

  // ---- Itens filtrados por busca ----
  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (t) =>
        t.nome?.toLowerCase().includes(q) ||
        getCategoriaLabel(t.categoria).toLowerCase().includes(q),
    );
  });

  // ---- Métodos obrigatórios da base ----

  protected getEntityName(): string {
    return 'Tipo de Item';
  }

  protected getEntityNamePlural(): string {
    return 'Tipos de Item';
  }

  protected buildForm(): FormGroup {
    const form = this.fb.group({
      nome:          ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      categoria:     [null, [Validators.required]],
      subcategoria:  [null],
      requerDuasMaos: [false],
      ordemExibicao: [null, [Validators.min(1)]],
      descricao:     ['', [Validators.maxLength(300)]],
    });

    this.categoriaSelecionada.set(null);
    form.controls.categoria.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((categoria) => this.categoriaSelecionada.set(categoria));

    return form;
  }

  // ---- Dialog ----

  override openDialog(item?: TipoItemConfig): void {
    this.service.abrirEdicao?.(item);
    if (item) {
      // Reconstrói o form antes do patchValue para garantir estado limpo
      this.form = this.buildForm();
      this.editMode.set(true);
      this.currentEditId.set(item.id);
      this.form.patchValue({
        nome:          item.nome,
        categoria:     item.categoria,
        subcategoria:  item.subcategoria ?? null,
        requerDuasMaos: item.requerDuasMaos,
        ordemExibicao: item.ordemExibicao,
        descricao:     item.descricao,
      });
    } else {
      this.form = this.buildForm();
      this.editMode.set(false);
      this.currentEditId.set(null);
      this.form.reset({ requerDuasMaos: false, ordemExibicao: this.proximaOrdem() });
    }
    this.dialogVisible.set(true);
    this.descarte.guardar();
  }

  private proximaOrdem(): number {
    return Math.max(0, ...this.items().map((t) => t.ordemExibicao ?? 0)) + 1;
  }

  private readonly descarte = new Descarte(this.confirmationService, () => this.form.getRawValue());
  @ViewChild('dialogo') private dialogo?: Dialog;

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected pedirFechar(): void {
    this.descarte.fechar(() => this.closeDialog(), this.dialogo);
  }

  protected onDialogVisibleChange(visible: boolean): void {
    if (!visible && this.dialogVisible()) this.pedirFechar();
  }

  protected onCategoriaChange(): void {
    this.form.get('subcategoria')?.setValue(null);
  }

  protected readonly salvando = signal(false);

  // ---- Sobrescreve save para gerenciar loading local ----

  override save(): void {
    if (this.salvando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toastService.warning('Confira os campos marcados', 'Atenção');
      return;
    }

    const jogoId = this.currentGameId()!;
    const data = { ...this.form.value };
    data.ordemExibicao ??= this.proximaOrdem();

    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem({ ...data, jogoId });

    this.salvando.set(true);
    this.loading.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        const action = this.editMode() ? 'atualizado' : 'criado';
        this.toastService.success(`Tipo de item ${action} com sucesso`, 'Sucesso');
        this.salvando.set(false);
        this.loading.set(false);
        this.closeDialog();
        this.loadData();
      },
      error: () => {
        this.salvando.set(false);
        this.loading.set(false);
      },
    });
  }

  // ---- Sobrescreve confirmDelete para usar ConfirmationService ----

  override confirmDelete(id: number): void {
    this.automatico.excluindo(id);
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir este Tipo de Item? Esta ação não pode ser desfeita.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(id),
    });
  }

  // ---- Helpers de label ----

  protected getCategoriaLabel(categoria: CategoriaItem): string {
    return CATEGORIA_LABELS[categoria] ?? categoria;
  }

  protected getCategoriaSeverity(categoria: CategoriaItem): TagSeverity {
    return CATEGORIA_SEVERITY[categoria] ?? 'secondary';
  }

  protected getSubcategoriaLabel(sub: SubcategoriaItem): string {
    return SUBCATEGORIA_LABELS[sub] ?? sub;
  }

  protected contarPorCategoria(categoria: CategoriaItem): number {
    return this.items().filter((t) => t.categoria === categoria).length;
  }
}

// Helper puro usado no filtro (fora da classe para evitar referência ao this)
function getCategoriaLabel(categoria: CategoriaItem): string {
  return CATEGORIA_LABELS[categoria] ?? categoria;
}
