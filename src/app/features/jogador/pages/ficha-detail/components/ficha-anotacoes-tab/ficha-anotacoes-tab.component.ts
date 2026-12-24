import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { EditorModule } from 'primeng/editor';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleButtonModule } from 'primeng/togglebutton';
import { CheckboxModule } from 'primeng/checkbox';
import { TreeModule } from 'primeng/tree';
import { DividerModule } from 'primeng/divider';
import { TreeNode } from 'primeng/api';
import { Anotacao, CriarAnotacaoDto, AtualizarAnotacaoDto, TipoAnotacao } from '@models/anotacao.model';
import { AnotacaoPasta } from '@models/anotacao-pasta.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ToastService } from '@services/toast.service';
import { AnotacaoCardComponent } from '@features/jogador/pages/ficha-detail/components/anotacao-card/anotacao-card.component';

type ModoDialog = 'criar' | 'editar';

/**
 * FichaAnotacoesTabComponent — SMART (Container)
 *
 * Responsabilidades:
 * - Carrega anotações e pastas via FichaBusinessService
 * - Exibe árvore de pastas com p-tree para filtrar anotações
 * - Orquestra criação e edição via p-dialog com p-editor (Markdown WYSIWYG)
 * - Trata os outputs `abrirEdicao` e `deletar` do AnotacaoCardComponent (dumb)
 */
@Component({
  selector: 'app-ficha-anotacoes-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ButtonModule,
    CardModule,
    CheckboxModule,
    DialogModule,
    DividerModule,
    EditorModule,
    InputTextModule,
    SelectButtonModule,
    SkeletonModule,
    ToggleButtonModule,
    TreeModule,
    AnotacaoCardComponent,
  ],
  template: `
    <div class="p-3 flex flex-col gap-4">

      <!-- Layout: sidebar pastas + lista anotações -->
      <div class="flex gap-3 items-start">

        <!-- Sidebar: Árvore de Pastas -->
        @if (pastas().length > 0 || loadingPastas()) {
          <div class="w-56 flex-shrink-0">
            <p-card>
              <div class="flex flex-col gap-2">
                <span class="text-sm font-semibold text-color-secondary uppercase tracking-wide">
                  Pastas
                </span>

                @if (loadingPastas()) {
                  @for (_ of [1, 2, 3]; track $index) {
                    <p-skeleton height="1.5rem" borderRadius="4px" />
                  }
                } @else {
                  <!-- Opção "Todas" -->
                  <button
                    type="button"
                    class="flex items-center gap-2 px-2 py-1 rounded text-sm cursor-pointer border-none bg-transparent w-full text-left hover:surface-hover"
                    [class.font-semibold]="pastaSelecionada() === null"
                    [attr.aria-pressed]="pastaSelecionada() === null"
                    (click)="selecionarTodasPastas()"
                    aria-label="Ver todas as anotacoes"
                  >
                    <i class="pi pi-inbox text-xs"></i>
                    Todas
                  </button>

                  <p-tree
                    [value]="pastaTreeNodes()"
                    selectionMode="single"
                    [selection]="pastaSelecionadaNode()"
                    (onNodeSelect)="onPastaSelect($event)"
                    (onNodeUnselect)="selecionarTodasPastas()"
                    styleClass="text-sm border-none p-0"
                    [attr.aria-label]="'Arvore de pastas de anotacoes'"
                  />
                }
              </div>
            </p-card>
          </div>
        }

        <!-- Coluna principal: botão + lista -->
        <div class="flex-1 flex flex-col gap-3 min-w-0">

          <!-- Barra de ações -->
          <div class="flex items-center justify-between gap-2 flex-wrap">
            @if (pastaSelecionada() !== null) {
              <div class="flex items-center gap-2 text-sm text-color-secondary">
                <i class="pi pi-folder-open"></i>
                <span>{{ pastaSelecionada()!.nome }}</span>
                <p-button
                  icon="pi pi-times"
                  text
                  rounded
                  size="small"
                  (onClick)="selecionarTodasPastas()"
                  aria-label="Limpar filtro de pasta"
                />
              </div>
            } @else {
              <span class="text-sm text-color-secondary">
                {{ anotacoes().length }} anotacao(s)
              </span>
            }

            <p-button
              label="Nova Anotacao"
              icon="pi pi-plus"
              outlined
              size="small"
              (onClick)="abrirDialogCriar()"
              aria-label="Abrir formulario de nova anotacao"
            />
          </div>

          <!-- Lista de anotações -->
          @if (loading()) {
            @for (_ of [1, 2, 3]; track $index) {
              <p-skeleton height="8rem" borderRadius="8px" />
            }
          } @else if (anotacoes().length === 0) {
            <div class="flex flex-col items-center py-12 gap-3 text-center">
              <i class="pi pi-book" style="font-size: 2.5rem; color: var(--text-color-secondary)"></i>
              <p class="text-color-secondary m-0 text-sm">
                @if (pastaSelecionada() !== null) {
                  Nenhuma anotacao nesta pasta.
                } @else {
                  Nenhuma anotacao registrada ainda.
                }
              </p>
              <p-button
                label="Criar primeira anotacao"
                icon="pi pi-plus"
                outlined
                size="small"
                (onClick)="abrirDialogCriar()"
                aria-label="Criar primeira anotacao"
              />
            </div>
          } @else {
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              @for (anotacao of anotacoes(); track anotacao.id) {
                <app-anotacao-card
                  [anotacao]="anotacao"
                  [podeDeletar]="podeDeletarAnotacao(anotacao)"
                  [userRole]="userRole()"
                  [userId]="userId()"
                  (abrirEdicao)="onAbrirEdicao($event)"
                  (deletar)="deletarAnotacao($event)"
                />
              }
            </div>
          }
        </div>
      </div>
    </div>

    <!-- ============================================================
         Dialog: Criar / Editar Anotacao
         ============================================================ -->
    <p-dialog
      [(visible)]="dialogVisivel"
      [header]="modoDialog() === 'criar' ? 'Nova Anotacao' : 'Editar Anotacao'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '680px', maxWidth: '95vw' }"
      styleClass="anotacao-dialog"
      (onHide)="fecharDialog()"
      aria-label="Dialog de anotacao"
    >
      <div class="flex flex-col gap-4 pt-2">

        <!-- Campo: Título -->
        <div class="flex flex-col gap-1">
          <label for="dialogTituloAnotacao" class="font-medium text-sm">
            Titulo <span class="text-red-500">*</span>
          </label>
          <input
            pInputText
            id="dialogTituloAnotacao"
            type="text"
            [ngModel]="dialogTitulo()"
            (ngModelChange)="dialogTitulo.set($event)"
            placeholder="Titulo da anotacao"
            class="w-full"
            aria-label="Titulo da anotacao"
          />
        </div>

        <!-- Campo: Conteúdo (p-editor WYSIWYG) -->
        <div class="flex flex-col gap-1">
          <label class="font-medium text-sm">
            Conteudo <span class="text-red-500">*</span>
          </label>
          <p-editor
            [ngModel]="dialogConteudo()"
            (ngModelChange)="dialogConteudo.set($event)"
            [style]="{ height: '220px' }"
            placeholder="Escreva o conteudo da anotacao..."
            aria-label="Editor de conteudo da anotacao"
          />
        </div>

        <!-- Campos exclusivos do MESTRE -->
        @if (userRole() === 'MESTRE') {
          <p-divider />

          <div class="flex flex-col gap-3">
            <!-- Tipo: JOGADOR / MESTRE -->
            <div class="flex flex-col gap-1">
              <label class="font-medium text-sm">Tipo</label>
              <p-selectbutton
                [options]="tipoOptions"
                [ngModel]="dialogTipo()"
                (ngModelChange)="dialogTipo.set($event)"
                optionLabel="label"
                optionValue="value"
                [disabled]="modoDialog() === 'editar'"
                aria-label="Tipo de anotacao"
              />
              @if (modoDialog() === 'editar') {
                <span class="text-xs text-color-secondary">
                  O tipo nao pode ser alterado apos a criacao.
                </span>
              }
            </div>

            <!-- Visível para jogador (apenas em anotações do Mestre) -->
            @if (dialogTipo() === 'MESTRE') {
              <div class="flex items-center gap-3">
                <p-togglebutton
                  [ngModel]="dialogVisivelParaJogador()"
                  (ngModelChange)="dialogVisivelParaJogador.set($event)"
                  onLabel="Visivel ao jogador"
                  offLabel="Apenas Mestre"
                  onIcon="pi pi-eye"
                  offIcon="pi pi-eye-slash"
                  aria-label="Visibilidade para o jogador"
                />
              </div>
            }
          </div>
        }

        <!-- Compartilhar com todos -->
        <div class="flex items-center gap-2">
          <p-checkbox
            inputId="dialogVisivelParaTodos"
            [ngModel]="dialogVisivelParaTodos()"
            (ngModelChange)="dialogVisivelParaTodos.set($event)"
            [binary]="true"
          />
          <label for="dialogVisivelParaTodos" class="text-sm cursor-pointer">
            Compartilhar com todos os participantes
          </label>
        </div>
      </div>

      <!-- Footer do dialog -->
      <ng-template pTemplate="footer">
        <div class="flex justify-end gap-2">
          <p-button
            label="Cancelar"
            text
            size="small"
            (onClick)="fecharDialog()"
            aria-label="Cancelar"
          />
          <p-button
            [label]="modoDialog() === 'criar' ? 'Criar Anotacao' : 'Salvar Alteracoes'"
            icon="pi pi-check"
            size="small"
            [loading]="salvando()"
            [disabled]="!dialogTitulo().trim() || !dialogConteudo().trim()"
            (onClick)="confirmarDialog()"
            [attr.aria-label]="modoDialog() === 'criar' ? 'Criar anotacao' : 'Salvar edicao'"
          />
        </div>
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    :host ::ng-deep .anotacao-dialog .p-editor {
      border-radius: var(--content-border-radius);
    }
  `],
})
export class FichaAnotacoesTabComponent {
  fichaId = input.required<number>();
  userRole = input.required<'MESTRE' | 'JOGADOR'>();
  userId = input.required<number>();

  private fichaBusinessService = inject(FichaBusinessService);
  private toastService = inject(ToastService);

  // ===== ESTADO PRINCIPAL =====
  protected anotacoes = signal<Anotacao[]>([]);
  protected loading = signal(false);
  protected salvando = signal(false);

  // ===== ESTADO DO DIALOG =====
  protected dialogVisivel = signal(false);
  protected modoDialog = signal<ModoDialog>('criar');
  protected anotacaoEmEdicaoId = signal<number | null>(null);

  // ===== CAMPOS DO DIALOG =====
  protected dialogTitulo = signal('');
  protected dialogConteudo = signal('');
  protected dialogTipo = signal<TipoAnotacao>('JOGADOR');
  protected dialogVisivelParaJogador = signal(false);
  protected dialogVisivelParaTodos = signal(false);

  // ===== PASTAS =====
  protected pastas = signal<AnotacaoPasta[]>([]);
  protected loadingPastas = signal(false);
  protected pastaSelecionada = signal<AnotacaoPasta | null>(null);
  protected pastaSelecionadaNode = signal<TreeNode | null>(null);

  protected pastaTreeNodes = computed((): TreeNode[] =>
    this.converterParaTreeNode(this.pastas())
  );

  protected readonly tipoOptions: Array<{ label: string; value: TipoAnotacao }> = [
    { label: 'Jogador', value: 'JOGADOR' },
    { label: 'Mestre', value: 'MESTRE' },
  ];

  constructor() {
    effect(() => {
      const id = this.fichaId();
      if (id) {
        this.carregarAnotacoes(id);
        this.carregarPastas(id);
      }
    });
  }

  // ===== CARREGAMENTO =====

  private carregarAnotacoes(fichaId: number, pastaPaiId?: number): void {
    this.loading.set(true);
    this.fichaBusinessService.listarAnotacoes(fichaId, pastaPaiId).subscribe({
      next: (anotacoes) => {
        this.anotacoes.set(anotacoes);
        this.loading.set(false);
      },
      error: () => {
        this.toastService.error('Nao foi possivel carregar as anotacoes.');
        this.loading.set(false);
      },
    });
  }

  private carregarPastas(fichaId: number): void {
    this.loadingPastas.set(true);
    this.fichaBusinessService.listarPastas(fichaId).subscribe({
      next: (pastas) => {
        this.pastas.set(pastas);
        this.loadingPastas.set(false);
      },
      error: () => {
        // Falha silenciosa — pastas são feature adicional, não bloqueante
        this.loadingPastas.set(false);
      },
    });
  }

  // ===== PASTAS — SELEÇÃO =====

  protected converterParaTreeNode(pastas: AnotacaoPasta[]): TreeNode[] {
    return pastas.map(p => ({
      key: p.id.toString(),
      label: p.nome,
      data: p,
      icon: 'pi pi-folder',
      children: p.subPastas?.length ? this.converterParaTreeNode(p.subPastas) : [],
    }));
  }

  protected onPastaSelect(event: { node: TreeNode }): void {
    const pasta = event.node.data as AnotacaoPasta;
    this.pastaSelecionada.set(pasta);
    this.pastaSelecionadaNode.set(event.node);
    this.carregarAnotacoes(this.fichaId(), pasta.id);
  }

  protected selecionarTodasPastas(): void {
    this.pastaSelecionada.set(null);
    this.pastaSelecionadaNode.set(null);
    this.carregarAnotacoes(this.fichaId());
  }

  // ===== DIALOG: ABERTURA =====

  protected abrirDialogCriar(): void {
    this.modoDialog.set('criar');
    this.anotacaoEmEdicaoId.set(null);
    this.resetDialogFields();
    this.dialogVisivel.set(true);
  }

  protected onAbrirEdicao(anotacao: Anotacao): void {
    this.modoDialog.set('editar');
    this.anotacaoEmEdicaoId.set(anotacao.id);
    this.dialogTitulo.set(anotacao.titulo);
    this.dialogConteudo.set(anotacao.conteudo);
    this.dialogTipo.set(anotacao.tipoAnotacao);
    this.dialogVisivelParaJogador.set(anotacao.visivelParaJogador);
    this.dialogVisivelParaTodos.set(anotacao.visivelParaTodos ?? false);
    this.dialogVisivel.set(true);
  }

  protected fecharDialog(): void {
    this.dialogVisivel.set(false);
    this.resetDialogFields();
  }

  private resetDialogFields(): void {
    this.dialogTitulo.set('');
    this.dialogConteudo.set('');
    this.dialogTipo.set('JOGADOR');
    this.dialogVisivelParaJogador.set(false);
    this.dialogVisivelParaTodos.set(false);
    this.anotacaoEmEdicaoId.set(null);
  }

  // ===== DIALOG: CONFIRMAÇÃO =====

  protected confirmarDialog(): void {
    if (this.modoDialog() === 'criar') {
      this.salvarNovaAnotacao();
    } else {
      this.salvarEdicaoAnotacao();
    }
  }

  private salvarNovaAnotacao(): void {
    const dto: CriarAnotacaoDto = {
      titulo: this.dialogTitulo().trim(),
      conteudo: this.dialogConteudo().trim(),
      tipoAnotacao: this.dialogTipo(),
      visivelParaJogador: this.dialogVisivelParaJogador(),
    };

    this.salvando.set(true);
    this.fichaBusinessService.criarAnotacao(this.fichaId(), dto).subscribe({
      next: (nova) => {
        this.anotacoes.update(list => [nova, ...list]);
        this.toastService.success('Anotacao criada com sucesso!');
        this.salvando.set(false);
        this.fecharDialog();
      },
      error: () => {
        this.toastService.error('Erro ao criar anotacao. Tente novamente.');
        this.salvando.set(false);
      },
    });
  }

  private salvarEdicaoAnotacao(): void {
    const id = this.anotacaoEmEdicaoId();
    if (id === null) return;

    const dto: AtualizarAnotacaoDto = {
      titulo: this.dialogTitulo().trim(),
      conteudo: this.dialogConteudo().trim(),
      visivelParaJogador: this.dialogVisivelParaJogador(),
      visivelParaTodos: this.dialogVisivelParaTodos(),
    };

    this.salvando.set(true);
    this.fichaBusinessService.editarAnotacao(this.fichaId(), id, dto).subscribe({
      next: (atualizada) => {
        this.anotacoes.update(list =>
          list.map(a => (a.id === atualizada.id ? atualizada : a))
        );
        this.toastService.success('Anotacao atualizada com sucesso!');
        this.salvando.set(false);
        this.fecharDialog();
      },
      error: () => {
        this.toastService.error('Erro ao atualizar anotacao. Tente novamente.');
        this.salvando.set(false);
      },
    });
  }

  // ===== REMOÇÃO =====

  protected deletarAnotacao(anotacaoId: number): void {
    this.fichaBusinessService.deletarAnotacao(this.fichaId(), anotacaoId).subscribe({
      next: () => {
        this.anotacoes.update(list => list.filter(a => a.id !== anotacaoId));
        this.toastService.success('Anotacao removida.');
      },
      error: () => {
        this.toastService.error('Erro ao deletar anotacao.');
      },
    });
  }

  protected podeDeletarAnotacao(anotacao: Anotacao): boolean {
    return this.userRole() === 'MESTRE' || anotacao.autorId === this.userId();
  }
}
