import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem, TreeNode } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { EditorModule } from 'primeng/editor';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TreeModule } from 'primeng/tree';
import { Anotacao, AtualizarAnotacaoDto, CriarAnotacaoDto, TipoAnotacao } from '@models/anotacao.model';
import { AnotacaoPasta } from '@models/anotacao-pasta.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ToastService } from '@services/toast.service';
import { BarraAcoesComponent, AcaoBarra } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { MarkdownPipe } from '@shared/pipes/markdown.pipe';
import { AnotacaoCardComponent } from '../anotacao-card/anotacao-card.component';
import { ESTILOS_TEXTO, quemVe } from '../anotacao-card/anotacao-texto';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type ModoDialog = 'criar' | 'editar';

interface PastaPlana {
  pasta: AnotacaoPasta;
  nivel: number;
}

const NIVEL_MAXIMO = 3;
const TODAS = 0;

function achatar(pastas: AnotacaoPasta[], nivel = 1): PastaPlana[] {
  return pastas.flatMap((pasta) => [{ pasta, nivel }, ...achatar(pasta.subPastas ?? [], nivel + 1)]);
}

/** Texto visível, sem a formatação: `<p><br></p>` é vazio. */
function textoPuro(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').trim();
}

/** FichaAnotacoesTabComponent — SMART: lista, leitura, editor e pastas das anotações. */
@Component({
  selector: 'app-ficha-anotacoes-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  // F5, fechar a aba e voltar para fora do sistema não passam pela guarda da rota
  host: { '(window:beforeunload)': 'avisarAoSair($event)' },
  imports: [
    VOLTAR_FECHA,
    DatePipe,
    FormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    EditorModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MenuModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    ToggleSwitchModule,
    TreeModule,
    MarkdownPipe,
    BarraAcoesComponent,
    EmptyStateComponent,
    AnotacaoCardComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="flex flex-column gap-3">
      <header class="flex align-items-center gap-2 flex-wrap">
        <div class="flex-1 min-w-0">
          <!-- o seletor logo acima já diz "Anotações"; o título fica para o leitor de tela -->
          <h2 class="p-hidden-accessible">Anotações</h2>
          @if (!loading() && !erroCarga()) {
            <span class="text-sm text-color-secondary">{{ contagem() }}</span>
          }
        </div>
        <p-button
          label="Pastas"
          icon="pi pi-folder"
          severity="secondary"
          [text]="true"
          ariaLabel="Ações de pasta"
          (onClick)="menuPastas.toggle($event)"
        />
        <p-menu #menuPastas [popup]="true" appendTo="body" [model]="acoesDePasta()" />
        @if (!tela.celular()) {
          <p-button label="Nova anotação" icon="pi pi-plus" (onClick)="abrirDialogCriar()" />
        }
      </header>

      <div class="flex flex-column lg:flex-row gap-3">
        @if (pastas().length) {
          <div class="lg:hidden">
            <p-select
              ariaLabel="Pasta"
              [options]="opcoesDePasta()"
              [ngModel]="pastaSelecionadaId()"
              (ngModelChange)="selecionarPasta($event)"
              [fluid]="true"
            />
          </div>
          <nav class="hidden lg:flex flex-column gap-2 pastas-lado" aria-label="Pastas">
            <p-button
              label="Todas as anotações"
              icon="pi pi-inbox"
              severity="secondary"
              [text]="pastaSelecionadaId() !== 0"
              [outlined]="pastaSelecionadaId() === 0"
              [fluid]="true"
              (onClick)="selecionarPasta(0)"
            />
            <p-tree
              [value]="pastaTreeNodes()"
              selectionMode="single"
              [selection]="pastaSelecionadaNode()"
              (onNodeSelect)="selecionarPasta($event.node.data.id)"
              (onNodeUnselect)="selecionarPasta(0)"
            />
          </nav>
        }

        <div class="flex-1 min-w-0 flex flex-column gap-3">
          @if (mostrarBusca()) {
            <p-iconfield class="busca">
              <p-inputicon class="pi pi-search" />
              <input
                pInputText
                type="search"
                class="w-full"
                placeholder="Buscar anotação"
                aria-label="Buscar anotação"
                [ngModel]="busca()"
                (ngModelChange)="busca.set($event)"
              />
            </p-iconfield>
          }

          @if (loading()) {
            <div class="flex flex-column gap-3" aria-busy="true">
              @for (i of [1, 2, 3]; track i) {
                <p-skeleton height="7rem" />
              }
            </div>
          } @else if (erroCarga()) {
            <div role="alert">
              <app-empty-state
                icon="pi pi-exclamation-circle"
                message="Não foi possível carregar as anotações"
                description="Confira a conexão e tente de novo."
                actionLabel="Tentar novamente"
                (action)="recarregar()"
              />
            </div>
          } @else if (anotacoes().length === 0) {
            <app-empty-state
              icon="pi pi-book"
              [message]="pastaSelecionadaId() ? 'Nada nesta pasta.' : 'Nenhuma anotação ainda'"
              [description]="pastaSelecionadaId() ? '' : 'Guarde aqui pistas, dívidas e promessas.'"
              [actionLabel]="tela.celular() || pastaSelecionadaId() ? '' : 'Escrever a primeira'"
              (action)="abrirDialogCriar()"
            />
          } @else if (anotacoesVisiveis().length === 0) {
            <app-empty-state
              icon="pi pi-search"
              [message]="'Nenhuma anotação com “' + busca() + '”'"
              actionLabel="Limpar busca"
              (action)="busca.set('')"
            />
          } @else {
            <ul class="grade list-none p-0 m-0">
              @for (anotacao of anotacoesVisiveis(); track anotacao.id) {
                <li>
                  <app-anotacao-card
                    [anotacao]="anotacao"
                    [podeDeletar]="podeDeletarAnotacao(anotacao)"
                    [userRole]="userRole()"
                    [userId]="userId()"
                    (abrir)="lendo.set($event)"
                    (abrirEdicao)="onAbrirEdicao($event)"
                    (deletar)="deletarAnotacao($event)"
                  />
                </li>
              }
            </ul>
          }
        </div>
      </div>
    </div>

    @if (tela.celular()) {
      <app-barra-acoes [principal]="acaoNova" />
    }

    <p-confirmDialog />

    <!-- Leitura -->
    <p-dialog
      [visible]="lendo() !== null"
      (visibleChange)="$event || lendo.set(null)"
      [header]="lendo()?.titulo ?? ''"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem' }"
      styleClass="anotacao-dialog"
    >
      @if (lendo(); as nota) {
        <p class="text-sm text-color-secondary mt-0">
          {{ nota.autorNome }} · {{ nota.dataCriacao | date: 'dd/MM/yyyy' }}
          @if (quemVe(nota)) {
            · {{ quemVe(nota) }}
          }
        </p>
        <div class="texto-anotacao text-base" [innerHTML]="nota.conteudo | markdown"></div>
      }
      <ng-template #footer>
        <p-button label="Fechar" severity="secondary" [text]="true" (onClick)="lendo.set(null)" />
        @if (lendo(); as nota) {
          @if (podeEditarAnotacao(nota)) {
            <p-button label="Editar anotação" icon="pi pi-pencil" (onClick)="onAbrirEdicao(nota)" />
          }
        }
      </ng-template>
    </p-dialog>

    <!-- Editor. Fecha só por pedirFechar(), para não perder texto. -->
    <p-dialog
      [visible]="dialogVisivel()"
      [modal]="true"
      [closable]="false"
      [closeOnEscape]="false"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem' }"
      styleClass="anotacao-dialog"
    >
      <ng-template #header let-ariaLabelledBy="ariaLabelledBy">
        <h2 [id]="ariaLabelledBy" class="flex-1 min-w-0 text-2xl font-semibold m-0">
          {{ modoDialog() === 'criar' ? 'Nova anotação' : 'Editar anotação' }}
        </h2>
        <p-button
          icon="pi pi-times"
          ariaLabel="Fechar"
          severity="secondary"
          [text]="true"
          [rounded]="true"
          (onClick)="pedirFechar()"
        />
      </ng-template>

      <div class="flex flex-column gap-3" (keydown.escape)="pedirFechar()">
        <div class="flex flex-column gap-2">
          <label for="anotacaoTitulo" class="font-semibold">Título *</label>
          <input
            pInputText
            id="anotacaoTitulo"
            class="w-full"
            maxlength="200"
            autocomplete="off"
            [ngModel]="dialogTitulo()"
            (ngModelChange)="dialogTitulo.set($event)"
          />
          @if (erroTitulo()) {
            <small class="erro" role="alert">Dê um título à anotação.</small>
          }
        </div>

        <div class="flex flex-column gap-2">
          <span class="font-semibold" id="anotacaoTexto">Texto *</span>
          <p-editor
            aria-labelledby="anotacaoTexto"
            placeholder="Escreva aqui…"
            [ngModel]="dialogConteudo()"
            (ngModelChange)="aoEscrever($event)"
            [style]="{ height: tela.celular() ? '40dvh' : '18rem' }"
          >
            <ng-template #header>
              <span class="ql-formats">
                <button type="button" class="ql-bold" aria-label="Negrito"></button>
                <button type="button" class="ql-italic" aria-label="Itálico"></button>
                <button type="button" class="ql-strike" aria-label="Tachado"></button>
                <button type="button" class="ql-header" value="2" aria-label="Título"></button>
                <button type="button" class="ql-list" value="bullet" aria-label="Lista com marcadores"></button>
                <button type="button" class="ql-list" value="ordered" aria-label="Lista numerada"></button>
                <button type="button" class="ql-blockquote" aria-label="Citação"></button>
              </span>
            </ng-template>
          </p-editor>
          @if (erroConteudo()) {
            <small class="erro" role="alert">Escreva alguma coisa antes de salvar.</small>
          }
        </div>

        @if (userRole() === 'MESTRE') {
          <div class="flex flex-column md:flex-row md:align-items-center gap-3">
            @if (modoDialog() === 'criar') {
              <div class="flex align-items-center gap-2">
                <span class="font-semibold" id="anotacaoTipo">Tipo</span>
                <p-selectbutton
                  ariaLabelledBy="anotacaoTipo"
                  [options]="tipoOptions"
                  optionLabel="label"
                  optionValue="value"
                  [allowEmpty]="false"
                  [ngModel]="dialogTipo()"
                  (ngModelChange)="dialogTipo.set($event)"
                />
              </div>
            } @else {
              <span class="text-sm text-color-secondary">
                Tipo: {{ dialogTipo() === 'MESTRE' ? 'Mestre' : 'Jogador' }} (não muda depois de criada)
              </span>
            }
            @if (dialogTipo() === 'MESTRE') {
              <div class="flex align-items-center gap-2 linha-toque">
                <p-toggleswitch
                  inputId="anotacaoVisivel"
                  [ngModel]="dialogVisivelParaJogador()"
                  (ngModelChange)="dialogVisivelParaJogador.set($event)"
                />
                <label for="anotacaoVisivel" class="linha-toque flex align-items-center">
                  O jogador da ficha pode ler
                </label>
              </div>
            }
          </div>
        }
      </div>

      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="pedirFechar()" />
        <p-button
          [label]="modoDialog() === 'criar' ? 'Criar anotação' : 'Salvar anotação'"
          icon="pi pi-check"
          [loading]="salvando()"
          (onClick)="confirmarDialog()"
        />
      </ng-template>
    </p-dialog>

    <!-- Nome da pasta -->
    <p-dialog
      [visible]="pastaDialog() !== null"
      (visibleChange)="$event || fecharPasta()"
      [header]="pastaDialog()?.titulo ?? ''"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '28rem' }"
    >
      <form class="flex flex-column gap-2" (ngSubmit)="salvarPasta()">
        <label for="nomePasta" class="font-semibold">Nome da pasta *</label>
        <input
          pInputText
          id="nomePasta"
          name="nomePasta"
          class="w-full"
          maxlength="100"
          autocomplete="off"
          [ngModel]="nomePasta()"
          (ngModelChange)="nomePasta.set($event)"
        />
        @if (erroNomePasta()) {
          <small class="erro" role="alert">Dê um nome à pasta.</small>
        }
      </form>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fecharPasta()" />
        <p-button [label]="pastaDialog()?.botao ?? ''" [loading]="salvandoPasta()" (onClick)="salvarPasta()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [
    ESTILOS_TEXTO,
    `
      :host { display: block; }
      .grade {
        display: grid;
        gap: 14px;
        grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
      }
      .pastas-lado { width: 240px; flex-shrink: 0; }
      .busca { display: block; max-width: 320px; }
      @media (max-width: 767px) { .busca { max-width: none; } }
      .erro { font-size: 0.875rem; color: var(--app-perda); }
      .linha-toque { min-height: 44px; }
      :host ::ng-deep .anotacao-dialog .p-dialog-title { overflow-wrap: anywhere; min-width: 0; }
      :host ::ng-deep .anotacao-dialog .p-editor-toolbar.ql-toolbar { padding: 2px; }
      :host ::ng-deep .anotacao-dialog .p-editor-toolbar .ql-formats { display: flex; margin: 0; }
      :host ::ng-deep .anotacao-dialog .p-editor-toolbar .ql-formats button {
        width: 44px;
        height: 44px;
        padding: 12px;
      }
      :host ::ng-deep .anotacao-dialog .ql-editor { font-size: 16px; }
    `,
  ],
})
export class FichaAnotacoesTabComponent {
  fichaId = input.required<number>();
  userRole = input.required<'MESTRE' | 'JOGADOR'>();
  userId = input.required<number>();

  private fichaBusinessService = inject(FichaBusinessService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private readonly router = inject(Router);
  /** Há uma saída esperando resposta; chamar responde que fica. */
  private desistirDaSaida: (() => void) | null = null;
  protected readonly tela = inject(TelaCelular);

  // ===== LISTA =====
  protected anotacoes = signal<Anotacao[]>([]);
  protected loading = signal(false);
  protected erroCarga = signal(false);
  protected busca = signal('');
  protected lendo = signal<Anotacao | null>(null);
  private pedidoDaLista = 0;

  protected mostrarBusca = computed(() => this.anotacoes().length > 8);
  protected anotacoesVisiveis = computed(() => {
    const termo = this.mostrarBusca() ? this.busca().trim().toLowerCase() : '';
    if (!termo) return this.anotacoes();
    return this.anotacoes().filter((a) => `${a.titulo} ${textoPuro(a.conteudo)}`.toLowerCase().includes(termo));
  });
  protected contagem = computed(() => {
    const total = this.anotacoes().length;
    return total === 1 ? '1 anotação' : `${total} anotações`;
  });

  // ===== PASTAS =====
  protected pastas = signal<AnotacaoPasta[]>([]);
  protected pastaSelecionadaId = signal<number>(TODAS);
  private pastasPlanas = computed(() => achatar(this.pastas()));
  private pastaAtual = computed(
    () => this.pastasPlanas().find((p) => p.pasta.id === this.pastaSelecionadaId()) ?? null,
  );
  protected pastaTreeNodes = computed(() => this.converterParaTreeNode(this.pastas()));
  protected pastaSelecionadaNode = computed(() => this.acharNo(this.pastaTreeNodes(), this.pastaSelecionadaId()));
  protected opcoesDePasta = computed(() => [
    { label: 'Pasta: Todas', value: TODAS },
    ...this.pastasPlanas().map(({ pasta, nivel }) => ({
      label: '\u00a0\u00a0\u00a0'.repeat(nivel - 1) + pasta.nome,
      value: pasta.id,
    })),
  ]);
  protected acoesDePasta = computed((): MenuItem[] => {
    const atual = this.pastaAtual();
    if (!atual) {
      return [{ label: 'Nova pasta', icon: 'pi pi-plus', command: () => this.abrirNovaPasta(null) }];
    }
    const noLimite = atual.nivel >= NIVEL_MAXIMO;
    return [
      {
        label: noLimite ? 'Nova pasta (limite de 3 níveis)' : 'Nova pasta dentro desta',
        icon: 'pi pi-plus',
        disabled: noLimite,
        command: () => this.abrirNovaPasta(atual.pasta),
      },
      { label: 'Renomear pasta', icon: 'pi pi-pencil', command: () => this.abrirRenomear(atual.pasta) },
      { separator: true },
      { label: 'Excluir pasta', icon: 'pi pi-trash', command: () => this.excluirPasta(atual.pasta) },
    ];
  });

  protected pastaDialog = signal<{ titulo: string; botao: string; pai: number | null; id: number | null } | null>(null);
  protected nomePasta = signal('');
  protected erroNomePasta = signal(false);
  protected salvandoPasta = signal(false);

  // ===== EDITOR =====
  protected dialogVisivel = signal(false);
  protected modoDialog = signal<ModoDialog>('criar');
  protected anotacaoEmEdicaoId = signal<number | null>(null);
  protected dialogTitulo = signal('');
  protected dialogConteudo = signal('');
  protected dialogTipo = signal<TipoAnotacao>('JOGADOR');
  protected dialogVisivelParaJogador = signal(false);
  protected salvando = signal(false);
  private tentouSalvar = signal(false);
  protected erroTitulo = computed(() => this.tentouSalvar() && !this.dialogTitulo().trim());
  protected erroConteudo = computed(() => this.tentouSalvar() && !textoPuro(this.dialogConteudo()));
  /** Muda ao abrir e fechar: resposta atrasada não mexe no diálogo aberto depois. */
  private abertura = 0;
  private original = '';

  protected readonly tipoOptions: Array<{ label: string; value: TipoAnotacao }> = [
    { label: 'Jogador', value: 'JOGADOR' },
    { label: 'Mestre', value: 'MESTRE' },
  ];

  protected readonly acaoNova: AcaoBarra = {
    id: 'nova-anotacao',
    rotulo: 'Nova anotação',
    icone: 'pi pi-plus',
    executar: () => this.abrirDialogCriar(),
  };

  constructor() {
    effect(() => {
      const id = this.fichaId();
      untracked(() => {
        this.pastaSelecionadaId.set(TODAS);
        this.lendo.set(null);
        this.fecharDialog();
        this.carregarAnotacoes();
        if (id) this.carregarPastas();
      });
    });
  }

  // ===== CARREGAMENTO =====

  /** Outra pessoa mexeu: relê sem mostrar carregamento. */
  reler(): void {
    this.carregarAnotacoes(true);
    this.carregarPastas(true);
  }

  private carregarAnotacoes(silenciosa = false): void {
    const pedido = ++this.pedidoDaLista;
    const pasta = this.pastaSelecionadaId() || undefined;
    if (!silenciosa) {
      this.loading.set(true);
      this.erroCarga.set(false);
    }
    this.fichaBusinessService.listarAnotacoes(this.fichaId(), pasta).pipe(emSilencio(silenciosa)).subscribe({
      next: (anotacoes) => {
        if (pedido !== this.pedidoDaLista) return;
        this.anotacoes.set(anotacoes);
        this.loading.set(false);
      },
      error: () => {
        if (pedido !== this.pedidoDaLista) return;
        // Na releitura o que está na tela continua valendo
        if (silenciosa && !this.loading()) return;
        this.anotacoes.set([]);
        this.erroCarga.set(true);
        this.loading.set(false);
      },
    });
  }

  private carregarPastas(silenciosa = false): void {
    const ficha = this.fichaId();
    this.fichaBusinessService.listarPastas(ficha).pipe(emSilencio(silenciosa)).subscribe({
      next: (pastas) => {
        if (ficha === this.fichaId()) this.pastas.set(pastas);
      },
      // Pastas são um filtro a mais: sem elas a lista continua valendo.
      error: () => {},
    });
  }

  protected recarregar(): void {
    this.carregarAnotacoes();
    this.carregarPastas();
  }

  // ===== PASTAS =====

  protected converterParaTreeNode(pastas: AnotacaoPasta[]): TreeNode[] {
    return pastas.map((p) => ({
      key: p.id.toString(),
      label: p.nome,
      data: p,
      icon: 'pi pi-folder',
      expanded: true,
      children: this.converterParaTreeNode(p.subPastas ?? []),
    }));
  }

  private acharNo(nos: TreeNode[], id: number): TreeNode | null {
    for (const no of nos) {
      const achado = no.data.id === id ? no : this.acharNo(no.children ?? [], id);
      if (achado) return achado;
    }
    return null;
  }

  protected selecionarPasta(id: number): void {
    this.pastaSelecionadaId.set(id);
    this.busca.set('');
    this.carregarAnotacoes();
  }

  private abrirNovaPasta(pai: AnotacaoPasta | null): void {
    this.nomePasta.set('');
    this.erroNomePasta.set(false);
    this.pastaDialog.set({
      titulo: pai ? `Nova pasta em “${pai.nome}”` : 'Nova pasta',
      botao: 'Criar pasta',
      pai: pai?.id ?? null,
      id: null,
    });
  }

  private abrirRenomear(pasta: AnotacaoPasta): void {
    this.nomePasta.set(pasta.nome);
    this.erroNomePasta.set(false);
    this.pastaDialog.set({ titulo: 'Renomear pasta', botao: 'Salvar nome', pai: null, id: pasta.id });
  }

  protected fecharPasta(): void {
    this.pastaDialog.set(null);
    this.salvandoPasta.set(false);
  }

  protected salvarPasta(): void {
    const dialogo = this.pastaDialog();
    if (!dialogo || this.salvandoPasta()) return;
    const nome = this.nomePasta().trim();
    this.erroNomePasta.set(!nome);
    if (!nome) return;

    const ficha = this.fichaId();
    const pedido =
      dialogo.id !== null
        ? this.fichaBusinessService.atualizarPasta(ficha, dialogo.id, { nome })
        : this.fichaBusinessService.criarPasta(ficha, dialogo.pai ? { nome, pastaPaiId: dialogo.pai } : { nome });

    this.salvandoPasta.set(true);
    pedido.subscribe({
      next: () => {
        if (ficha !== this.fichaId()) return;
        if (this.pastaDialog() === dialogo) this.fecharPasta();
        this.toastService.success(dialogo.id !== null ? 'Pasta renomeada.' : 'Pasta criada.');
        this.carregarPastas();
      },
      error: () => {
        if (this.pastaDialog() === dialogo) this.salvandoPasta.set(false);
      },
    });
  }

  private excluirPasta(pasta: AnotacaoPasta): void {
    const ficha = this.fichaId();
    this.confirmar(
      'Excluir pasta',
      `Excluir a pasta '${pasta.nome}'? As anotações e subpastas dela saem da pasta. Nada é apagado.`,
      'Excluir',
      () =>
        this.fichaBusinessService.deletarPasta(ficha, pasta.id).subscribe({
          next: () => {
            if (ficha !== this.fichaId()) return;
            this.toastService.success('Pasta excluída.');
            this.carregarPastas();
            this.selecionarPasta(TODAS);
          },
          error: () => {},
        }),
    );
  }

  // ===== EDITOR: ABRIR E FECHAR =====

  protected abrirDialogCriar(): void {
    this.abrirEditor('criar', null);
  }

  protected onAbrirEdicao(anotacao: Anotacao): void {
    this.lendo.set(null);
    this.abrirEditor('editar', anotacao);
  }

  private abrirEditor(modo: ModoDialog, anotacao: Anotacao | null): void {
    this.abertura++;
    this.modoDialog.set(modo);
    this.anotacaoEmEdicaoId.set(anotacao?.id ?? null);
    this.dialogTitulo.set(anotacao?.titulo ?? '');
    this.dialogConteudo.set(anotacao?.conteudo ?? '');
    this.dialogTipo.set(anotacao?.tipoAnotacao ?? 'JOGADOR');
    this.dialogVisivelParaJogador.set(anotacao?.visivelParaJogador ?? false);
    this.tentouSalvar.set(false);
    this.salvando.set(false);
    this.original = this.retrato();
    this.dialogVisivel.set(true);
  }

  protected fecharDialog(): void {
    this.abertura++;
    this.dialogVisivel.set(false);
    this.salvando.set(false);
  }

  protected pedirFechar(): void {
    if (this.retrato() === this.original) {
      this.fecharDialog();
      return;
    }
    this.confirmar('Descartar anotação', 'Descartar o que você escreveu?', 'Descartar', () => this.fecharDialog(), 'Continuar escrevendo');
  }

  /** Para a rota: sair com texto não salvo pergunta antes */
  podeSair(): boolean | Promise<boolean> {
    // Com a pergunta aberta, outro "voltar" só a fecha; o roteador devolve o histórico
    if (this.router.currentNavigation?.()?.trigger === 'popstate' && this.desistirDaSaida) {
      this.confirmationService.close();
      this.desistirDaSaida();
      return false;
    }
    if (!this.temTextoNaoSalvo()) return true;
    return new Promise((resolver) => {
      const responder = (sair: boolean) => {
        this.desistirDaSaida = null;
        resolver(sair);
      };
      this.desistirDaSaida = () => responder(false);
      this.confirmar('Descartar anotação', 'Descartar o que você escreveu?', 'Descartar', () => {
        this.fecharDialog();
        responder(true);
      }, 'Continuar escrevendo', () => responder(false));
    });
  }

  /** O que está no editor e ainda não foi salvo, em texto corrido, para a pessoa poder levar */
  textoNaoSalvo(): string | null {
    if (!this.temTextoNaoSalvo()) return null;
    const html = this.dialogConteudo().replace(/<\/(p|li|h2|blockquote)>|<br\s*\/?>/g, '$&\n');
    const corpo = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
    return [this.dialogTitulo().trim(), corpo.trim()].filter(Boolean).join('\n\n') || null;
  }

  protected avisarAoSair(evento: Event): void {
    if (this.temTextoNaoSalvo()) evento.preventDefault();
  }

  private temTextoNaoSalvo(): boolean {
    return this.dialogVisivel() && this.retrato() !== this.original;
  }

  private retrato(): string {
    return JSON.stringify([
      this.dialogTitulo(),
      this.dialogConteudo(),
      this.dialogTipo(),
      this.dialogVisivelParaJogador(),
    ]);
  }

  /** O editor emite `null` quando fica vazio. */
  protected aoEscrever(html: string | null): void {
    this.dialogConteudo.set(html ?? '');
  }

  // ===== SALVAR =====

  protected confirmarDialog(): void {
    if (this.salvando()) return;
    this.tentouSalvar.set(true);
    if (this.erroTitulo() || this.erroConteudo()) return;

    const ficha = this.fichaId();
    const abertura = this.abertura;
    const id = this.anotacaoEmEdicaoId();
    const texto = { titulo: this.dialogTitulo().trim(), conteudo: this.dialogConteudo().trim() };
    // Só a nota do Mestre tem essa escolha. `visivelParaTodos` não vai: o back grava mas não usa.
    const visibilidade =
      this.userRole() === 'MESTRE' && this.dialogTipo() === 'MESTRE'
        ? { visivelParaJogador: this.dialogVisivelParaJogador() }
        : {};
    const pasta = this.pastaSelecionadaId();

    const pedido =
      id === null
        ? this.fichaBusinessService.criarAnotacao(ficha, {
            ...texto,
            ...visibilidade,
            tipoAnotacao: this.dialogTipo(),
            ...(pasta ? { pastaPaiId: pasta } : {}),
          } satisfies CriarAnotacaoDto)
        : this.fichaBusinessService.editarAnotacao(ficha, id, {
            ...texto,
            ...visibilidade,
          } satisfies AtualizarAnotacaoDto);

    this.salvando.set(true);
    pedido.subscribe({
      next: (salva) => {
        if (ficha !== this.fichaId()) return;
        if (id !== null) {
          this.anotacoes.update((lista) => lista.map((a) => (a.id === salva.id ? salva : a)));
        } else if (pasta === this.pastaSelecionadaId()) {
          this.anotacoes.update((lista) => [salva, ...lista]);
        }
        this.toastService.success(id === null ? 'Anotação criada.' : 'Anotação salva.');
        if (abertura === this.abertura) this.fecharDialog();
      },
      // O aviso vem do interceptor; o diálogo fica com o texto.
      error: () => {
        if (abertura === this.abertura) this.salvando.set(false);
      },
    });
  }

  // ===== EXCLUIR =====

  protected deletarAnotacao(anotacaoId: number): void {
    const anotacao = this.anotacoes().find((a) => a.id === anotacaoId);
    if (!anotacao) return;
    const ficha = this.fichaId();
    this.confirmar(
      'Excluir anotação',
      `Excluir a anotação '${anotacao.titulo}'? Não dá para desfazer.`,
      'Excluir',
      () =>
        this.fichaBusinessService.deletarAnotacao(ficha, anotacaoId).subscribe({
          next: () => {
            this.anotacoes.update((lista) => lista.filter((a) => a.id !== anotacaoId));
            this.toastService.success('Anotação excluída.');
          },
          error: () => {},
        }),
    );
  }

  private confirmar(
    header: string, message: string, aceitar: string, accept: () => void, recusar = 'Cancelar', reject?: () => void,
  ): void {
    this.confirmationService.confirm({
      header,
      message,
      acceptLabel: aceitar,
      rejectLabel: recusar,
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept,
      reject,
    });
  }

  // ===== PERMISSÕES =====

  protected podeDeletarAnotacao(anotacao: Anotacao): boolean {
    return this.userRole() === 'MESTRE' || anotacao.autorId === this.userId();
  }

  protected podeEditarAnotacao(anotacao: Anotacao): boolean {
    return this.podeDeletarAnotacao(anotacao);
  }

  protected quemVe(anotacao: Anotacao): string {
    return quemVe(anotacao, this.userRole());
  }
}
