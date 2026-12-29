import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { FileUploadModule } from 'primeng/fileupload';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { FichaImagem, TipoImagem } from '@core/models/ficha-imagem.model';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ToastService } from '@services/toast.service';
import { BarraAcoesComponent, AcaoBarra } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { ImagemCardComponent } from '../imagem-card/imagem-card.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import {
  avisoDeTamanho,
  MAXIMO_NA_ESCOLHA_MB,
  MAXIMO_NO_ENVIO_MB,
  mensagemDeEnvio,
  passaDe,
} from '@shared/imagem/envio-de-imagem';
import { ImagemPreparada, PREPARAR_IMAGEM } from '@shared/imagem/preparar-imagem';

const LIMITE = 20;
const MOTIVO_LIMITE = `Limite de ${LIMITE} imagens. Exclua uma para enviar outra.`;

/** FichaGaleriaTabComponent — SMART: avatar, grade, envio e imagem em tela cheia. */
@Component({
  selector: 'app-ficha-galeria-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    FileUploadModule,
    InputTextModule,
    MessageModule,
    SelectButtonModule,
    SkeletonModule,
    ToggleSwitchModule,
    BarraAcoesComponent,
    EmptyStateComponent,
    ImagemCardComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="flex flex-column gap-3">
      <header class="flex align-items-center gap-3 flex-wrap">
        <div class="flex-1 min-w-0">
          <h2 class="text-2xl font-semibold m-0">Imagens</h2>
          @if (!loading() && !erroCarga()) {
            <span class="text-sm text-color-secondary">{{ totalImagens() }} de 20 imagens</span>
          }
        </div>
        @if (mostrarAdicionar() && !tela.celular()) {
          <p-button
            label="Adicionar imagem"
            icon="pi pi-plus"
            [disabled]="noLimite()"
            (onClick)="abrirAdicionar()"
          />
        }
      </header>
      @if (mostrarAdicionar() && noLimite() && !tela.celular()) {
        <span class="text-sm text-color-secondary">{{ motivoLimite }}</span>
      }

      @if (loading()) {
        <div class="grid" aria-busy="true" aria-label="Carregando imagens">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="col-6 md:col-4 lg:col-3"><p-skeleton height="10rem" /></div>
          }
        </div>
      } @else if (erroCarga()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar as imagens"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="carregarImagens()"
          />
        </div>
      } @else if (imagens().length === 0) {
        <app-empty-state
          icon="pi pi-images"
          message="Nenhuma imagem ainda"
          [description]="podeAdicionarImagem() ? 'Coloque o retrato do seu personagem.' : ''"
          [actionLabel]="tela.celular() || !podeAdicionarImagem() ? '' : 'Adicionar imagem'"
          (action)="abrirAdicionar()"
        />
      } @else {
        @if (avatar(); as retrato) {
          <section class="flex flex-column gap-2">
            <h3 class="text-xl font-semibold m-0">Retrato</h3>
            <app-imagem-card class="avatar" [imagem]="retrato" (expandir)="abrirImagem($event)" />
          </section>
        }
        @if (galeria().length) {
          <section class="flex flex-column gap-2">
            <h3 class="text-xl font-semibold m-0">Galeria</h3>
            <div class="grid">
              @for (imagem of galeria(); track imagem.id) {
                <div class="col-6 md:col-4 lg:col-3">
                  <app-imagem-card [imagem]="imagem" (expandir)="abrirImagem($event)" />
                </div>
              }
            </div>
          </section>
        }
      }
    </div>

    @if (tela.celular() && mostrarAdicionar()) {
      <app-barra-acoes [principal]="acaoAdicionar()" />
    }

    <p-confirmDialog />

    <!-- Envio -->
    <p-dialog
      header="Adicionar imagem"
      [visible]="adicionando()"
      (visibleChange)="$event || fecharAdicionar()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem' }"
    >
      <div class="flex flex-column gap-3">
        <p-fileupload
          #envio
          mode="basic"
          accept="image/jpeg,image/png,image/webp,image/gif"
          [chooseLabel]="falhaEnvio() ? 'Trocar foto' : 'Escolher foto'"
          chooseIcon="pi pi-image"
          (onSelect)="onArquivoSelecionado($event); envio.clear()"
        >
          <!-- Ocupa o lugar do "Nenhum arquivo escolhido" do PrimeNG -->
          <ng-template #filelabel>
            @if (falhaEnvio() && arquivoSelecionado(); as guardado) {
              <span class="nome-arquivo min-w-0 text-sm text-color-secondary">{{ guardado.name }}</span>
            }
          </ng-template>
        </p-fileupload>
        @if (avisoArquivo()) {
          <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ avisoArquivo() }}</p-message>
        }
        @if (previa()) {
          <img class="previa" [src]="previa()" alt="Prévia da imagem escolhida" />
        }
        <div class="flex flex-column gap-2">
          <label for="imagemTitulo" class="font-semibold">Título (opcional)</label>
          <input
            pInputText
            id="imagemTitulo"
            class="w-full"
            maxlength="200"
            autocomplete="off"
            [ngModel]="novoTitulo()"
            (ngModelChange)="novoTitulo.set($event)"
          />
        </div>
        <p-selectbutton
          ariaLabel="Tipo de imagem"
          [options]="tipoOptions"
          optionLabel="label"
          optionValue="value"
          [allowEmpty]="false"
          [ngModel]="novoTipo()"
          (ngModelChange)="novoTipo.set($event)"
        />
        @if (escolheQuemVe()) {
          <label class="flex align-items-center justify-content-between gap-3 cursor-pointer" style="min-height: 44px"
            for="enviarSoDoMestre">
            <span class="flex flex-column gap-1">
              <span class="font-semibold">Só para o Mestre</span>
              <span class="text-sm text-color-secondary">Ligado, os jogadores não veem esta imagem.</span>
            </span>
            <p-toggleswitch inputId="enviarSoDoMestre" [ngModel]="novoSoDoMestre()"
              (ngModelChange)="novoSoDoMestre.set($event)" [disabled]="uploading()" />
          </label>
        }
        @if (falhaEnvio()) {
          <p-message severity="error" icon="pi pi-exclamation-circle">
            {{ falhaEnvio() }} A foto continua aqui.
          </p-message>
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fecharAdicionar()" />
        <p-button
          [label]="falhaEnvio() ? 'Tentar de novo' : 'Enviar imagem'"
          icon="pi pi-upload"
          [loading]="uploading()"
          (onClick)="salvarImagem()"
        />
      </ng-template>
    </p-dialog>

    <!-- Imagem em tela cheia -->
    <p-dialog
      [header]="imagemExpandida()?.titulo || 'Imagem'"
      [visible]="imagemExpandida() !== null"
      (visibleChange)="$event || fecharImagem()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem' }"
    >
      @if (imagemExpandida(); as aberta) {
        <div class="flex flex-column gap-3">
          @if (falhouAbrir()) {
            <p-message severity="error" icon="pi pi-exclamation-circle">
              Não foi possível abrir a imagem agora. Feche e tente de novo.
            </p-message>
          } @else {
            <img
              class="ampliada"
              [src]="aberta.url"
              [alt]="aberta.titulo || 'Imagem do personagem'"
              (error)="falhouAbrir.set(true)"
            />
          }
          @if (aberta.tipoImagem === 'AVATAR') {
            <span class="text-sm text-color-secondary">É o retrato do personagem.</span>
          } @else if (podeAdicionarImagem()) {
            <div class="flex flex-column align-items-start gap-2">
              <p-button label="Usar como retrato" icon="pi pi-user" severity="secondary" [outlined]="true"
                [style]="{ 'min-height': '44px' }" [disabled]="aberta.soDoMestre === true"
                [loading]="trocandoRetrato()" (onClick)="usarComoRetrato()" />
              @if (aberta.soDoMestre === true) {
                <span class="text-sm text-color-secondary">Mostre aos jogadores antes.</span>
              }
            </div>
          }
          @if (escolheQuemVe()) {
            <label class="flex align-items-center justify-content-between gap-3 cursor-pointer" style="min-height: 44px"
              for="soDoMestre">
              <span class="flex flex-column gap-1">
                <span class="font-semibold">Só para o Mestre</span>
                <span class="text-sm text-color-secondary">Ligado, os jogadores não veem esta imagem.</span>
              </span>
              <p-toggleswitch inputId="soDoMestre" [ngModel]="aberta.soDoMestre === true"
                (ngModelChange)="mudarSoDoMestre($event)" [disabled]="salvandoSoDoMestre()" />
            </label>
          }
          @if (tituloEmEdicao() !== null) {
            <form class="flex flex-column gap-2" (ngSubmit)="salvarTitulo()">
              <label for="novoTituloImagem" class="font-semibold">Título</label>
              <input
                pInputText
                id="novoTituloImagem"
                name="titulo"
                class="w-full"
                maxlength="200"
                autocomplete="off"
                [ngModel]="tituloEmEdicao()"
                (ngModelChange)="tituloEmEdicao.set($event)"
              />
            </form>
          }
        </div>
      }
      <ng-template #footer>
        @if (podeAdicionarImagem()) {
          @if (tituloEmEdicao() === null) {
            <p-button label="Excluir" icon="pi pi-trash" severity="secondary" [text]="true" (onClick)="pedirExcluir()" />
            <p-button label="Editar título" icon="pi pi-pencil" severity="secondary" [outlined]="true" (onClick)="editarTitulo()" />
          } @else {
            <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="tituloEmEdicao.set(null)" />
            <p-button label="Salvar título" [loading]="salvandoTitulo()" (onClick)="salvarTitulo()" />
          }
        }
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    :host { display: block; }
    .avatar { max-width: 280px; }
    .nome-arquivo { overflow-wrap: anywhere; }
    .previa { max-width: 100%; max-height: 40dvh; object-fit: contain; align-self: center; }
    .ampliada { max-width: 100%; max-height: 80dvh; object-fit: contain; align-self: center; }
    :host ::ng-deep .p-fileupload-basic-content { justify-content: flex-start; }
    @media (max-width: 767px), (pointer: coarse) {
      :host ::ng-deep .p-togglebutton { min-height: 44px; }
    }
  `],
})
export class FichaGaleriaTabComponent implements OnInit {
  private fichaBusinessService = inject(FichaBusinessService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private preparar = inject(PREPARAR_IMAGEM);
  protected readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  userRole = input.required<'MESTRE' | 'JOGADOR'>();
  userId = input.required<number>();
  fichaJogadorId = input.required<number | null>();
  /** Em NPC, o Mestre escolhe o que os jogadores veem */
  npc = input(false);
  protected escolheQuemVe = computed(() => this.npc() && this.userRole() === 'MESTRE');

  protected imagens = signal<FichaImagem[]>([]);
  protected loading = signal(false);
  protected erroCarga = signal(false);

  // Envio
  protected adicionando = signal(false);
  protected uploading = signal(false);
  protected arquivoSelecionado = signal<File | null>(null);
  protected previa = signal('');
  protected avisoArquivo = signal('');
  /** Mensagem da última falha de envio; vazia quando não houve. */
  protected falhaEnvio = signal('');
  protected novoTipo = signal<TipoImagem>('GALERIA');
  protected novoTitulo = signal('');
  protected novoSoDoMestre = signal(false);
  /** Muda ao abrir e fechar: resposta atrasada não mexe no envio aberto depois. */
  private abertura = 0;

  // Tela cheia
  protected imagemExpandida = signal<FichaImagem | null>(null);
  protected tituloEmEdicao = signal<string | null>(null);
  protected salvandoTitulo = signal(false);
  protected falhouAbrir = signal(false);
  protected salvandoSoDoMestre = signal(false);
  protected trocandoRetrato = signal(false);

  protected avatar = computed(() => this.imagens().find((i) => i.tipoImagem === 'AVATAR') ?? null);
  protected galeria = computed(() => this.imagens().filter((i) => i.tipoImagem === 'GALERIA'));
  protected totalImagens = computed(() => this.imagens().length);
  protected noLimite = computed(() => this.totalImagens() >= LIMITE);
  protected podeAdicionarImagem = computed(
    () => this.userRole() === 'MESTRE' || this.userId() === this.fichaJogadorId(),
  );
  protected mostrarAdicionar = computed(() => this.podeAdicionarImagem() && !this.loading() && !this.erroCarga());
  protected acaoAdicionar = computed(
    (): AcaoBarra => ({
      id: 'adicionar-imagem',
      rotulo: 'Adicionar imagem',
      icone: 'pi pi-plus',
      desabilitada: this.noLimite() ? MOTIVO_LIMITE : undefined,
      executar: () => this.abrirAdicionar(),
    }),
  );

  protected readonly motivoLimite = MOTIVO_LIMITE;
  protected readonly tipoOptions: Array<{ label: string; value: TipoImagem }> = [
    { label: 'Galeria', value: 'GALERIA' },
    { label: 'Retrato', value: 'AVATAR' },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.soltarPrevia());
  }

  ngOnInit(): void {
    this.carregarImagens();
  }

  /** Outra pessoa mexeu: relê sem mostrar carregamento. */
  reler(): void {
    this.carregarImagens(true);
  }

  protected carregarImagens(silenciosa = false): void {
    if (!silenciosa) {
      this.loading.set(true);
      this.erroCarga.set(false);
    }
    this.fichaBusinessService.loadImagens(this.fichaId()).pipe(emSilencio(silenciosa)).subscribe({
      next: (imagens) => {
        this.imagens.set(imagens);
        this.loading.set(false);
      },
      error: () => {
        if (silenciosa && !this.loading()) return;
        this.erroCarga.set(true);
        this.loading.set(false);
      },
    });
  }

  // ===== ENVIO =====

  protected abrirAdicionar(): void {
    this.limparEnvio();
    this.adicionando.set(true);
  }

  protected fecharAdicionar(): void {
    this.limparEnvio();
    this.adicionando.set(false);
  }

  private limparEnvio(): void {
    this.abertura++;
    this.soltarPrevia();
    this.arquivoSelecionado.set(null);
    this.avisoArquivo.set('');
    this.falhaEnvio.set('');
    this.uploading.set(false);
    this.novoTitulo.set('');
    this.novoTipo.set('GALERIA');
    this.novoSoDoMestre.set(false);
  }

  private soltarPrevia(): void {
    if (this.previa()) URL.revokeObjectURL(this.previa());
    this.previa.set('');
  }

  protected onArquivoSelecionado(event: { files?: ArrayLike<File> }): void {
    const arquivo = event.files?.[0];
    if (!arquivo) return;
    this.soltarPrevia();
    this.falhaEnvio.set('');
    const grande = passaDe(arquivo, MAXIMO_NA_ESCOLHA_MB);
    this.avisoArquivo.set(grande ? avisoDeTamanho(MAXIMO_NA_ESCOLHA_MB) : '');
    this.arquivoSelecionado.set(grande ? null : arquivo);
    if (!grande) this.previa.set(URL.createObjectURL(arquivo));
  }

  protected async salvarImagem(): Promise<void> {
    if (this.uploading()) return;
    let arquivo = this.arquivoSelecionado();
    if (!arquivo) {
      if (!this.avisoArquivo()) this.avisoArquivo.set('Escolha uma foto para enviar.');
      return;
    }
    const abertura = this.abertura;
    this.uploading.set(true);
    this.falhaEnvio.set('');
    const fichaId = this.fichaId();
    const tipoImagem = this.novoTipo();
    const titulo = this.novoTitulo().trim() || undefined;
    const soDoMestre = (this.escolheQuemVe() && this.novoSoDoMestre()) || undefined;
    let pronta: ImagemPreparada;
    // Outra foto escolhida durante a redução: vale a última
    do {
      const escolhida: File = arquivo;
      pronta = await this.preparar(escolhida).catch(() => ({ arquivo: escolhida }));
      // Cancelou durante o preparo: nada saiu ainda, e nada sai
      if (abertura !== this.abertura) return;
      if (this.arquivoSelecionado() === escolhida) break;
      arquivo = this.arquivoSelecionado();
    } while (arquivo);
    // A última não serve: o aviso já está na tela
    if (!arquivo) {
      this.uploading.set(false);
      return;
    }
    if (passaDe(pronta.arquivo, MAXIMO_NO_ENVIO_MB)) {
      this.uploading.set(false);
      this.soltarPrevia();
      this.arquivoSelecionado.set(null);
      this.avisoArquivo.set(avisoDeTamanho(MAXIMO_NO_ENVIO_MB));
      return;
    }
    this.fichaBusinessService
      .adicionarImagem(fichaId, { ...pronta, tipoImagem, titulo, soDoMestre })
      // Sem o aviso global: o diálogo mostra o erro (401 e conta pendente continuam tratados)
      .pipe(emSilencio())
      .subscribe({
        next: (nova) => {
          this.imagens.update((lista) => [
            ...(nova.tipoImagem === 'AVATAR'
              ? lista.map((i) => (i.tipoImagem === 'AVATAR' ? { ...i, tipoImagem: 'GALERIA' as TipoImagem } : i))
              : lista),
            nova,
          ]);
          this.toastService.success('Imagem adicionada.');
          if (abertura === this.abertura) this.fecharAdicionar();
        },
        error: (erro: HttpErrorResponse) => {
          if (abertura !== this.abertura) {
            // Diálogo fechado: não há onde mostrar. No 401 o interceptor já avisou
            if (erro.status !== 401) this.toastService.error(mensagemDeEnvio(erro));
            return;
          }
          this.uploading.set(false);
          this.falhaEnvio.set(mensagemDeEnvio(erro));
        },
      });
  }

  // ===== TELA CHEIA =====

  protected abrirImagem(imagem: FichaImagem): void {
    this.tituloEmEdicao.set(null);
    this.salvandoTitulo.set(false);
    this.trocandoRetrato.set(false);
    this.falhouAbrir.set(false);
    this.imagemExpandida.set(imagem);
  }

  protected fecharImagem(): void {
    this.imagemExpandida.set(null);
    this.tituloEmEdicao.set(null);
  }

  protected editarTitulo(): void {
    this.tituloEmEdicao.set(this.imagemExpandida()?.titulo ?? '');
  }

  protected salvarTitulo(): void {
    const aberta = this.imagemExpandida();
    const titulo = this.tituloEmEdicao();
    if (!aberta || titulo === null || this.salvandoTitulo()) return;
    this.salvandoTitulo.set(true);
    this.fichaBusinessService.atualizarImagem(this.fichaId(), aberta.id, { titulo: titulo.trim() }).subscribe({
      next: (salva) => {
        this.imagens.update((lista) => lista.map((i) => (i.id === salva.id ? salva : i)));
        this.toastService.success('Título salvo.');
        if (this.imagemExpandida()?.id !== salva.id) return;
        this.abrirImagem(salva);
      },
      error: () => this.salvandoTitulo.set(false),
    });
  }

  protected usarComoRetrato(): void {
    const aberta = this.imagemExpandida();
    if (!aberta || this.trocandoRetrato()) return;
    this.trocandoRetrato.set(true);
    this.fichaBusinessService.atualizarImagem(this.fichaId(), aberta.id, { tipoImagem: 'AVATAR' }).subscribe({
      next: (salva) => {
        this.trocandoRetrato.set(false);
        // Servidor antigo ignora o tipo e devolve a imagem como estava
        if (salva.tipoImagem !== 'AVATAR') {
          this.toastService.error('Não foi possível trocar o retrato.');
          return;
        }
        this.imagens.update((lista) =>
          lista.map((i) =>
            i.id === salva.id ? salva : i.tipoImagem === 'AVATAR' ? { ...i, tipoImagem: 'GALERIA' as TipoImagem } : i,
          ),
        );
        this.toastService.success('Retrato trocado.');
        if (this.imagemExpandida()?.id === salva.id) this.imagemExpandida.set(salva);
      },
      error: () => this.trocandoRetrato.set(false),
    });
  }

  protected mudarSoDoMestre(soDoMestre: boolean): void {
    const aberta = this.imagemExpandida();
    if (!aberta || this.salvandoSoDoMestre()) return;
    this.salvandoSoDoMestre.set(true);
    this.fichaBusinessService.atualizarImagem(this.fichaId(), aberta.id, { soDoMestre }).subscribe({
      next: (salva) => {
        this.salvandoSoDoMestre.set(false);
        this.imagens.update((lista) => lista.map((i) => (i.id === salva.id ? salva : i)));
        this.toastService.success(soDoMestre ? 'Só você vê esta imagem.' : 'Os jogadores veem esta imagem.');
        if (this.imagemExpandida()?.id === salva.id) this.imagemExpandida.set(salva);
      },
      error: () => this.salvandoSoDoMestre.set(false),
    });
  }

  protected pedirExcluir(): void {
    const aberta = this.imagemExpandida();
    if (!aberta) return;
    const nome = aberta.titulo ? `a imagem '${aberta.titulo}'` : 'esta imagem';
    this.confirmationService.confirm({
      header: 'Excluir imagem',
      message: `Excluir ${nome}? Não dá para desfazer.`,
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () =>
        this.fichaBusinessService.deletarImagem(this.fichaId(), aberta.id).subscribe({
          next: () => {
            this.imagens.update((lista) => lista.filter((i) => i.id !== aberta.id));
            if (this.imagemExpandida()?.id === aberta.id) this.fecharImagem();
            this.toastService.success('Imagem excluída.');
          },
          error: () => {},
        }),
    });
  }
}
