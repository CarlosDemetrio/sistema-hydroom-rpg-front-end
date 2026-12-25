import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { FileUploadModule } from 'primeng/fileupload';
import { MessageModule } from 'primeng/message';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { environment } from '@env/environment';
import { AuthService, UserInfo } from '@services/auth.service';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import {
  avisoDeTamanho,
  MAXIMO_NA_ESCOLHA_MB,
  MAXIMO_NO_ENVIO_MB,
  mensagemDeEnvio,
  passaDe,
} from '@shared/imagem/envio-de-imagem';
import { ImagemPreparada, PREPARAR_FOTO } from '@shared/imagem/preparar-imagem';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

export interface FotoAtual {
  fotoPerfil?: string;
  fotoPropria: boolean;
}

/** Foto do perfil: escolher mostra a prévia, e só "Salvar foto" envia. */
@Component({
  selector: 'app-trocar-foto',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [VOLTAR_FECHA, ButtonModule, ConfirmDialogModule, FileUploadModule, MessageModule, FotoUsuarioComponent],
  styles: `
    :host { display: block; }
    .situacao:empty { position: absolute; }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
  template: `
    <p-confirmDialog key="foto" />
    <div class="flex flex-column align-items-center gap-2">
      <app-foto-usuario tamanho="grande" [nome]="nome()" [foto]="previa() || foto()" />
      @if (previa()) {
        <span class="text-sm text-color-secondary text-center">Prévia: a foto é cortada em quadrado, pelo centro.</span>
      } @else if (foto()) {
        <span class="text-sm text-color-secondary">{{ propria() ? 'Foto enviada por você' : 'Foto da sua conta Google' }}</span>
      }

      <div class="flex flex-wrap justify-content-center gap-2">
        @if (pronta()) {
          <p-button label="Salvar foto" icon="pi pi-check" [loading]="enviando()" (onClick)="salvar()" />
          <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="enviando()" (onClick)="limpar()" />
        } @else {
          <!-- image/* para o celular oferecer também a câmera -->
          <p-fileupload
            #envio
            mode="basic"
            accept="image/*"
            chooseLabel="Trocar foto"
            chooseIcon="pi pi-camera"
            [chooseButtonProps]="{ severity: 'secondary', outlined: true }"
            [disabled]="preparando() || tirando()"
            (onSelect)="aoEscolher($event); envio.clear()"
          >
            <ng-template #filelabel></ng-template>
          </p-fileupload>
          @if (propria()) {
            <p-button
              label="Usar a do Google"
              severity="secondary"
              [text]="true"
              [loading]="tirando()"
              [disabled]="preparando()"
              (onClick)="pedirTirar()"
            />
          }
        }
      </div>

      <!-- Sempre na tela: leitor de tela não lê região que nasce já com o texto -->
      <span class="situacao text-sm text-color-secondary" role="status">{{ situacao() }}</span>
      @if (aviso()) {
        <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso() }}</p-message>
      }
      @if (falha()) {
        <p-message severity="error" icon="pi pi-exclamation-circle">{{ falha() }}</p-message>
      }
    </div>
  `,
})
export class TrocarFotoComponent {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private confirmacao = inject(ConfirmationService);
  private preparar = inject(PREPARAR_FOTO);
  private url = `${environment.apiUrl}/usuarios/me/foto`;

  nome = input<string | null | undefined>();
  foto = input<string | null | undefined>();
  propria = input(false);
  mudou = output<FotoAtual>();

  protected pronta = signal<ImagemPreparada | null>(null);
  protected previa = signal('');
  protected preparando = signal(false);
  protected enviando = signal(false);
  protected tirando = signal(false);
  protected aviso = signal('');
  protected falha = signal('');
  private destruido = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      this.soltarPrevia();
    });
  }

  protected situacao(): string {
    if (this.preparando()) return 'Preparando a foto...';
    return this.enviando() ? 'Enviando a foto...' : '';
  }

  protected async aoEscolher(event: { files?: ArrayLike<File> }): Promise<void> {
    const arquivo = event.files?.[0];
    if (!arquivo || this.preparando()) return;
    this.limpar();
    if (passaDe(arquivo, MAXIMO_NA_ESCOLHA_MB)) {
      this.aviso.set(avisoDeTamanho(MAXIMO_NA_ESCOLHA_MB));
      return;
    }
    this.preparando.set(true);
    // Sem o desenho novo nada sai: o original pode levar a localização de onde foi tirado
    const pronta = await this.preparar(arquivo).catch(() => null);
    if (this.destruido) return;
    this.preparando.set(false);
    if (!pronta) {
      this.aviso.set('Não foi possível abrir essa imagem. Escolha uma foto em JPG ou PNG.');
      return;
    }
    if (passaDe(pronta.arquivo, MAXIMO_NO_ENVIO_MB)) {
      this.aviso.set(avisoDeTamanho(MAXIMO_NO_ENVIO_MB));
      return;
    }
    this.pronta.set(pronta);
    this.previa.set(URL.createObjectURL(pronta.arquivo));
  }

  protected salvar(): void {
    const pronta = this.pronta();
    if (!pronta || this.enviando()) return;
    const corpo = new FormData();
    corpo.append('arquivo', pronta.arquivo);
    if (pronta.miniatura) corpo.append('miniatura', pronta.miniatura);
    this.enviando.set(true);
    this.falha.set('');
    this.http
      .post<{ url: string }>(this.url, corpo)
      // Sem o aviso global: o erro aparece embaixo da foto
      .pipe(emSilencio())
      .subscribe({
        next: ({ url }) => {
          // Mesmo com a tela já fechada, o cabeçalho troca
          this.trocarNoCabecalho(url);
          if (this.destruido) return;
          this.limpar();
          this.mudou.emit({ fotoPerfil: url, fotoPropria: true });
        },
        error: (erro: HttpErrorResponse) => {
          this.enviando.set(false);
          this.falha.set(mensagemDeEnvio(erro));
        },
      });
  }

  protected pedirTirar(): void {
    this.confirmacao.confirm({
      key: 'foto',
      header: 'Usar a do Google',
      message: 'Apagar a foto que você enviou e voltar à da conta Google?',
      acceptLabel: 'Usar a do Google',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.tirar(),
    });
  }

  protected limpar(): void {
    this.soltarPrevia();
    this.pronta.set(null);
    this.enviando.set(false);
    this.aviso.set('');
    this.falha.set('');
  }

  private tirar(): void {
    this.tirando.set(true);
    this.http.delete<void>(this.url, {}).subscribe({
      next: () => {
        // Só o servidor sabe qual é a foto do Google
        this.auth.getUserInfo().subscribe({
          next: (eu: UserInfo) => this.voltou(eu.imagemUrl ?? undefined),
          error: () => {
            this.trocarNoCabecalho(null);
            this.voltou(undefined);
          },
        });
      },
      // O aviso global já diz o que houve
      error: () => this.tirando.set(false),
    });
  }

  private voltou(fotoPerfil: string | undefined): void {
    if (this.destruido) return;
    this.tirando.set(false);
    this.mudou.emit({ fotoPerfil, fotoPropria: false });
  }

  private trocarNoCabecalho(imagemUrl: string | null): void {
    const eu = this.auth.currentUser();
    if (eu) this.auth.setCurrentUser({ ...eu, imagemUrl });
  }

  private soltarPrevia(): void {
    if (this.previa()) URL.revokeObjectURL(this.previa());
    this.previa.set('');
  }
}
