import { ChangeDetectionStrategy, Component, DestroyRef, Input, OnChanges, SimpleChanges, computed, inject, signal } from '@angular/core';
import { ConfirmationService, MessageService, ToastMessageOptions } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { ToastModule } from 'primeng/toast';
import { Subscription } from 'rxjs';

import { SessaoApiService, SessaoDoJogo } from '@core/services/api/sessao-api.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const CHAVE = 'painel-sessao';

type Falha = { error?: { message?: string } };

/** Aviso com "Desfazer": o id é a sessão que acabou de ser encerrada */
interface Aviso {
  texto: string;
  id: number | null;
}

/** Encerrar a sessão da mesa: só as prospecções ganhas com o 20 mudam. O diálogo é a confirmação. */
@Component({
  selector: 'app-painel-sessao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, AjudaComponent, ButtonModule, ConfirmDialogModule, DialogModule, SkeletonModule, ToastModule],
  providers: [ConfirmationService],
  host: {
    '(window:online)': 'online.set(true)',
    '(window:offline)': 'online.set(false)',
  },
  template: `
    <p-dialog [visible]="aberto()" (visibleChange)="$event || fechar()" [modal]="true" [draggable]="false"
      [resizable]="false" [focusOnShow]="false" [position]="celular() ? 'bottom' : 'center'"
      [style]="celular() ? { width: '100vw', margin: '0' } : { width: '28rem' }">
      <ng-template #header>
        <div class="flex align-items-center gap-1">
          <h2 class="m-0 text-xl font-semibold">Encerrar sessão</h2>
          <app-ajuda chave="painel.encerrarSessao" />
        </div>
      </ng-template>

      <div class="flex flex-column gap-3">
        @if (sessao(); as s) {
          @if (!s.perdeNoFim) {
            <p class="m-0">Nada se perde neste jogo. A conta de quantas cada um ganhou volta a zero.</p>
          } @else if (!sobras().length) {
            <p class="m-0">Ninguém tem prospecção sobrando. A conta de quantas cada um ganhou volta a zero.</p>
          } @else {
            <div>
              <p class="m-0 mb-2">Estas prospecções se perdem:</p>
              <ul class="lista">
                @for (p of sobras(); track p.fichaId) {
                  <li><span class="nome">{{ p.nome }}</span><span>{{ p.dados }}</span></li>
                }
              </ul>
            </div>
            <p class="m-0 apoio">O que você deu à mão continua com eles.</p>
          }
        } @else if (falhou()) {
          <p class="m-0" role="alert">Não foi possível carregar a sessão.</p>
          <button pButton type="button" class="alvo align-self-start" severity="secondary" (click)="ler()">
            Tentar novamente
          </button>
        } @else {
          <p-skeleton height="4rem" />
        }

        @if (erro()) {
          <p class="m-0" role="alert">{{ erro() }}</p>
        }
        @if (!online()) {
          <p class="m-0 apoio">Sem conexão</p>
        }
      </div>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <div class="flex flex-wrap gap-2 justify-content-end">
            <button pButton type="button" class="alvo" [disabled]="!sessao() || !online() || enviando()"
              (click)="encerrar()">
              Encerrar sessão
            </button>
            <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="fechar()">
              Cancelar
            </button>
          </div>
          @if (sessao()?.ultima; as u) {
            <div class="flex flex-wrap align-items-center gap-2">
              <span class="apoio">Última encerrada: {{ quando(u.criadoEm) }}.</span>
              <button pButton type="button" class="alvo" [text]="true" [disabled]="!online() || enviando()"
                (click)="pedirReabertura(u)">
                Desfazer
              </button>
            </div>
          }
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmdialog key="sessao" [style]="{ width: 'min(28rem, 92vw)' }" />

    <p-toast [key]="chave" class="toast-rodape" position="top-right" [baseZIndex]="9999"
      [breakpoints]="{ '640px': { width: 'calc(100vw - 40px)' } }">
      <ng-template let-mensagem #message>
        <div class="flex flex-1 flex-wrap align-items-center gap-2 min-w-0">
          <span class="flex-1 font-semibold" style="min-width: 8rem">{{ mensagem.data.texto }}</span>
          @if (mensagem.data.id !== null) {
            <!-- No toque o aviso deixa o dedo passar: o botão precisa pedir o toque de volta -->
            <p-button label="Desfazer" severity="secondary" [outlined]="true"
              [disabled]="!online() || enviando()" [style]="{ minHeight: '44px', pointerEvents: 'auto' }"
              (onClick)="reabrir(mensagem.data.id)" />
          }
        </div>
      </ng-template>
    </p-toast>
  `,
  styles: [`
    .alvo { min-height: 44px; min-width: 44px; justify-content: center; touch-action: manipulation; }
    .apoio { color: var(--app-text-secondary); }
    .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    .lista li { display: flex; gap: 0.75rem; justify-content: space-between; }
    .nome { min-width: 0; overflow-wrap: anywhere; font-weight: 600; }
  `],
})
export class PainelSessaoComponent implements OnChanges {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogoId!: number;

  private readonly api = inject(SessaoApiService);
  private readonly mensagens = inject(MessageService);
  private readonly confirmacao = inject(ConfirmationService);
  protected readonly celular = inject(TelaCelular).celular;

  protected readonly chave = CHAVE;
  protected readonly aberto = signal(false);
  protected readonly sessao = signal<SessaoDoJogo | null>(null);
  protected readonly falhou = signal(false);
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  protected readonly online = signal(navigator.onLine);
  /** Muda a cada abertura e troca de jogo: resposta atrasada não mexe no diálogo de outro */
  private abertura = 0;
  /** Só a última leitura vale: a anterior pode chegar depois */
  private pedido = 0;
  private readonly tempo = inject(TempoRealService);
  private aviso: ToastMessageOptions | null = null;
  /** Ligado só com o diálogo aberto */
  private canal?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.canal?.unsubscribe());
  }

  /** Uma linha por personagem: "1 d4 e 1 d6" */
  protected readonly sobras = computed(() => {
    const porFicha = new Map<number, { nome: string; dados: string[] }>();
    for (const s of this.sessao()?.sobras ?? []) {
      const linha = porFicha.get(s.fichaId) ?? { nome: s.nome, dados: [] };
      linha.dados.push(`${s.quantidade} ${s.dadoNome}`);
      porFicha.set(s.fichaId, linha);
    }
    return [...porFicha].map(([fichaId, { nome, dados }]) => ({
      fichaId,
      nome,
      dados: dados.length > 1 ? `${dados.slice(0, -1).join(', ')} e ${dados.at(-1)}` : dados[0],
    }));
  });

  ngOnChanges(mudancas: SimpleChanges): void {
    if (!mudancas['jogoId'] || mudancas['jogoId'].firstChange) return;
    this.abertura++;
    this.fechar();
    this.enviando.set(false);
    this.confirmacao.close();
    this.mensagens.clear(CHAVE);
  }

  abrir(): void {
    this.abertura++;
    this.sessao.set(null);
    this.erro.set('');
    this.enviando.set(false);
    this.aberto.set(true);
    this.ler();
    this.canal?.unsubscribe();
    // Um 20 ganho ou usado na mesa muda o que se perde
    this.canal = this.tempo.fichasDoJogo(this.jogoId).subscribe(() => this.ler());
  }

  protected fechar(): void {
    this.canal?.unsubscribe();
    this.aberto.set(false);
  }

  protected ler(): void {
    const abertura = this.abertura;
    const pedido = ++this.pedido;
    const vale = () => abertura === this.abertura && pedido === this.pedido;
    this.falhou.set(false);
    this.api.buscar(this.jogoId).subscribe({
      next: (s) => vale() && this.sessao.set(s),
      // Releitura que falha deixa à vista o que já tinha
      error: () => vale() && !this.sessao() && this.falhou.set(true),
    });
  }

  protected encerrar(): void {
    const sessao = this.sessao();
    if (!sessao || this.enviando() || !this.online()) return;
    const abertura = this.abertura;
    this.enviando.set(true);
    this.erro.set('');
    this.api.encerrar(this.jogoId, sessao.atual).subscribe({
      // Já encerrada por outro toque também volta com sucesso: o efeito é o mesmo
      next: (resposta) => {
        if (abertura !== this.abertura) return;
        this.enviando.set(false);
        // Os ids só crescem: sem um maior, outro aparelho desfez a última e nada foi encerrado
        if (resposta.atual <= sessao.atual) {
          this.sessao.set(resposta);
          this.recusar('A sessão mudou em outro aparelho. Confira e encerre de novo.');
          return;
        }
        this.fechar();
        this.avisar({ texto: 'Sessão encerrada.', id: resposta.ultima?.id ?? null });
      },
      error: (falha: Falha) => {
        if (abertura !== this.abertura) return;
        this.enviando.set(false);
        this.recusar(falha.error?.message ?? 'Não foi possível encerrar. Tente de novo.');
      },
    });
  }

  protected pedirReabertura(ultima: { id: number; criadoEm: string }): void {
    this.confirmacao.confirm({
      key: 'sessao',
      header: 'Reabrir sessão',
      message: `Reabrir a sessão de ${this.quando(ultima.criadoEm).slice(0, 5)}? As prospecções daquele dia voltam e somam com as de agora.`,
      acceptLabel: 'Reabrir',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => this.reabrir(ultima.id),
    });
  }

  protected reabrir(id: number): void {
    if (this.enviando() || !this.online()) return;
    const abertura = this.abertura;
    this.enviando.set(true);
    this.erro.set('');
    this.api.reabrir(this.jogoId, id).subscribe({
      next: (sessao) => {
        if (abertura !== this.abertura) return;
        this.enviando.set(false);
        this.sessao.set(sessao);
        this.avisar({ texto: 'Sessão reaberta.', id: null });
      },
      error: (falha: Falha) => {
        if (abertura !== this.abertura) return;
        this.enviando.set(false);
        this.recusar(falha.error?.message ?? 'Não foi possível reabrir. Tente de novo.');
        // "Última encerrada" pode ter ficado velha
        if (this.aberto()) this.ler();
      },
    });
  }

  protected quando(iso: string): string {
    const data = new Date(iso);
    const dia = data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `${dia} ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  /** Com o diálogo fechado, a falha não pode ficar muda: vai para o aviso */
  private recusar(mensagem: string): void {
    this.erro.set(mensagem);
    if (!this.aberto()) this.avisar({ texto: mensagem, id: null }, 'error');
  }

  private avisar(data: Aviso, severity: 'success' | 'error' = 'success'): void {
    // Ao sair, o aviso desliza para longe do mouse e o p-toast rearma o tempo, trazendo-o de volta; fixo, não rearma
    if (this.aviso) this.aviso.sticky = true;
    this.mensagens.clear(CHAVE);
    this.aviso = { key: CHAVE, severity, life: 10_000, data };
    this.mensagens.add(this.aviso);
  }
}
