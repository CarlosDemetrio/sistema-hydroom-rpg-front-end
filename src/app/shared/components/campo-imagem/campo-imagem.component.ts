import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FileUploadModule } from 'primeng/fileupload';
import { MessageModule } from 'primeng/message';
import { CadastroComImagem, ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { ToastService } from '@services/toast.service';
import {
  avisoDeTamanho,
  MAXIMO_NA_ESCOLHA_MB,
  MAXIMO_NO_ENVIO_MB,
  mensagemDeEnvio,
  passaDe,
} from '@shared/imagem/envio-de-imagem';
import { PREPARAR_IMAGEM } from '@shared/imagem/preparar-imagem';

/**
 * Imagem de um cadastro já salvo: escolher envia na hora, sem passar pelo formulário da tela.
 * A confirmação de tirar usa o ConfirmationService e o p-confirmDialog de quem hospeda.
 */
@Component({
  selector: 'app-campo-imagem',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, FileUploadModule, MessageModule],
  styles: `
    :host { display: block; }
    .situacao:empty { position: absolute; }
    img { display: block; max-width: 100%; max-height: 40dvh; object-fit: contain; align-self: center; }
    .nome-arquivo { overflow-wrap: anywhere; }
    :host ::ng-deep .p-fileupload-basic-content { justify-content: flex-start; }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
  template: `
    <div class="flex flex-column gap-2">
      @if (!imagem()) {
        <span class="font-semibold">Imagem (opcional)</span>
      }
      @if (mostrarPrevia()) {
        <img [src]="previa()" alt="Prévia da imagem escolhida" />
      } @else if (imagem(); as atual) {
        <img [src]="atual.url" [alt]="nome()" />
      }
      <div class="flex flex-wrap align-items-center gap-2">
        <p-fileupload
          #envio
          mode="basic"
          accept="image/jpeg,image/png,image/webp,image/gif"
          [chooseLabel]="imagem() ? 'Trocar imagem' : 'Escolher imagem'"
          chooseIcon="pi pi-image"
          [chooseButtonProps]="{ severity: 'secondary', outlined: true }"
          [disabled]="enviando() || tirando()"
          (onSelect)="aoEscolher($event); envio.clear()"
        >
          <!-- Ocupa o lugar do "Nenhum arquivo escolhido" do PrimeNG -->
          <ng-template #filelabel>
            @if (falha() && foto(); as guardada) {
              <span class="nome-arquivo min-w-0 text-sm text-color-secondary">{{ guardada.name }}</span>
            }
          </ng-template>
        </p-fileupload>
        @if (imagem()) {
          <p-button
            label="Tirar imagem"
            icon="pi pi-trash"
            severity="secondary"
            [text]="true"
            [loading]="tirando()"
            [disabled]="enviando()"
            (onClick)="pedirTirar()"
          />
        }
      </div>
      <!-- Sempre na tela: leitor de tela não lê região que nasce já com o texto -->
      <span class="situacao text-sm text-color-secondary" role="status">{{ enviando() ? 'Enviando imagem...' : '' }}</span>
      @if (aviso()) {
        <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso() }}</p-message>
      }
      @if (falha()) {
        <p-message severity="error" icon="pi pi-exclamation-circle">
          {{ falha() }} A foto continua aqui.
        </p-message>
        <p-button
          class="align-self-start"
          label="Tentar de novo"
          icon="pi pi-upload"
          severity="secondary"
          [outlined]="true"
          (onClick)="enviar()"
        />
      }
    </div>
  `,
})
export class CampoImagemComponent {
  private api = inject(ConfigApiService);
  private confirmationService = inject(ConfirmationService);
  private preparar = inject(PREPARAR_IMAGEM);
  private toast = inject(ToastService);

  cadastro = input.required<CadastroComImagem>();
  idDoCadastro = input.required<number>();
  nome = input('');
  imagem = input<ImagemCadastro | null | undefined>(null);
  mudou = output<ImagemCadastro | null>();
  /** O que termina com o campo já fechado: o output não emite mais, então vai por aqui */
  entregarDepois = input<(id: number, imagem: ImagemCadastro | null) => void>();

  protected foto = signal<File | null>(null);
  protected previa = signal('');
  protected enviando = signal(false);
  protected tirando = signal(false);
  protected aviso = signal('');
  protected falha = signal('');
  private destruido = false;

  /** Depois da falha volta a imagem salva: é a que "Tirar imagem" apaga */
  protected mostrarPrevia(): boolean {
    return !!this.previa() && !(this.falha() && this.imagem());
  }

  constructor() {
    effect(() => {
      this.idDoCadastro();
      untracked(() => this.limpar());
    });
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      this.soltarPrevia();
    });
  }

  protected aoEscolher(event: { files?: ArrayLike<File> }): void {
    const arquivo = event.files?.[0];
    if (!arquivo) return;
    this.limpar();
    if (passaDe(arquivo, MAXIMO_NA_ESCOLHA_MB)) {
      this.aviso.set(avisoDeTamanho(MAXIMO_NA_ESCOLHA_MB));
      return;
    }
    this.foto.set(arquivo);
    this.previa.set(URL.createObjectURL(arquivo));
    void this.enviar();
  }

  protected async enviar(): Promise<void> {
    const escolhida = this.foto();
    if (!escolhida || this.enviando()) return;
    const id = this.idDoCadastro();
    const cadastro = this.cadastro();
    const entregarDepois = this.entregarDepois();
    // Com o campo fechado, o aviso precisa dizer de quem é a imagem
    const nome = this.nome();
    const comNome = (mensagem: string) => (nome ? `${nome}: ${mensagem}` : mensagem);
    this.enviando.set(true);
    this.falha.set('');
    const pronta = await this.preparar(escolhida).catch(() => ({ arquivo: escolhida }));
    // Passou a outro cadastro durante o preparo: nada sai. Só fechar o diálogo não cancela
    if (this.idDoCadastro() !== id) return;
    if (passaDe(pronta.arquivo, MAXIMO_NO_ENVIO_MB)) {
      if (this.destruido) {
        this.toast.error(comNome(avisoDeTamanho(MAXIMO_NO_ENVIO_MB)));
        return;
      }
      this.limpar();
      this.aviso.set(avisoDeTamanho(MAXIMO_NO_ENVIO_MB));
      return;
    }
    this.api
      .enviarImagem(cadastro, id, pronta)
      // Sem o aviso global: o campo mostra o erro
      .pipe(emSilencio())
      .subscribe({
        next: (imagem) => {
          if (this.saiuDe(id)) {
            entregarDepois?.(id, imagem);
            return;
          }
          this.limpar();
          this.mudou.emit(imagem);
        },
        error: (erro: HttpErrorResponse) => {
          if (this.saiuDe(id)) {
            // 401 já leva à tela de entrar
            if (erro.status !== 401) this.toast.error(comNome(mensagemDeEnvio(erro)));
            return;
          }
          this.enviando.set(false);
          this.falha.set(mensagemDeEnvio(erro));
        },
      });
  }

  protected pedirTirar(): void {
    const id = this.idDoCadastro();
    const cadastro = this.cadastro();
    const entregarDepois = this.entregarDepois();
    this.confirmationService.confirm({
      header: 'Tirar imagem',
      message: `Tirar a imagem de ${this.nome()}?`,
      acceptLabel: 'Tirar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        this.tirando.set(true);
        this.api.tirarImagem(cadastro, id).subscribe({
          next: () => {
            if (this.saiuDe(id)) {
              entregarDepois?.(id, null);
              return;
            }
            this.limpar();
            this.mudou.emit(null);
          },
          // O aviso global já diz o que houve
          error: () => {
            if (!this.saiuDe(id)) this.tirando.set(false);
          },
        });
      },
    });
  }

  private saiuDe(id: number): boolean {
    return this.destruido || this.idDoCadastro() !== id;
  }

  private limpar(): void {
    this.soltarPrevia();
    this.foto.set(null);
    this.enviando.set(false);
    this.tirando.set(false);
    this.aviso.set('');
    this.falha.set('');
  }

  private soltarPrevia(): void {
    if (this.previa()) URL.revokeObjectURL(this.previa());
    this.previa.set('');
  }
}
