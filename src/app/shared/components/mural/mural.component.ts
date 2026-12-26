import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Input, afterEveryRender, computed, effect, inject, signal,
  untracked,
} from '@angular/core';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { Aviso } from '@models/aviso.model';
import { MuralApiService } from '@core/services/api/mural.service';
import { MuralNovosService } from '@core/services/business/mural-novos.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { ToastService } from '@services/toast.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EditorTextoComponent } from '@shared/components/editor-texto/editor-texto.component';
import { textoParaCopiar, textoPuro } from '@shared/components/editor-texto/texto-puro';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { MarkdownPipe } from '@shared/pipes/markdown.pipe';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ESTILOS_TEXTO } from '../../../features/jogador/pages/ficha-detail/components/anotacao-card/anotacao-texto';
import { RecargaDeConta } from '@core/services/dono-da-aba';

/** Durante este tempo de envio não se sai; depois a pessoa decide (a gravação não é cortada). */
const ESPERA_DO_ENVIO_MS = 20_000;

/** Avisos do Mestre para a mesa: a lista para todos; escrever, só onde `podeEscrever`. */
@Component({
  selector: 'app-mural',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FotoUsuarioComponent, DatePipe, FormsModule, ButtonModule, CardModule, CheckboxModule, ConfirmDialogModule, DialogModule,
    MenuModule, SkeletonModule, TagModule, BarraAcoesComponent, EditorTextoComponent, EmptyStateComponent, MarkdownPipe,
  ],
  providers: [ConfirmationService],
  host: {
    '(document:visibilitychange)': 'aoMudarVisibilidade()',
    '(window:beforeunload)': 'avisarAoSair($event)',
  },
  template: `
    <div class="mural flex flex-column gap-3">
      @if (podeEscrever && !tela.celular()) {
        <div class="flex justify-content-end">
          <p-button label="Novo aviso" icon="pi pi-plus" (onClick)="abrirNovo()" />
        </div>
      }

      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="7rem" />
          }
        </div>
      } @else if (erro()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar o mural"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="carregar()"
          />
        </div>
      } @else if (avisos().length === 0) {
        <app-empty-state
          icon="pi pi-megaphone"
          [message]="podeEscrever
            ? 'Nenhum aviso ainda. Publique o que o grupo precisa saber.'
            : 'O Mestre ainda não publicou nada.'"
        />
      } @else {
        <ul class="list-none p-0 m-0 flex flex-column gap-3">
          @for (aviso of avisos(); track aviso.id) {
            <li>
              <p-card>
                <div class="flex align-items-start gap-2">
                  <div class="flex-1 min-w-0">
                    <h3 class="titulo text-xl font-semibold m-0">{{ aviso.titulo }}</h3>
                    <div class="flex align-items-center flex-wrap gap-2 mt-2 text-sm text-color-secondary">
                      @if (novos().has(aviso.id)) {
                        <p-tag value="Novo" severity="warn" />
                      }
                      <div class="corte">
                        <div class="assinatura">
                          @if (aviso.fixado) {
                            <span><i class="pi pi-thumbtack" aria-hidden="true"></i> Fixado</span>
                          }
                          <span class="flex align-items-center gap-2">
                            <app-foto-usuario [nome]="aviso.autorNome" />
                            {{ aviso.autorNome }}, {{ aviso.publicadoEm | date: 'dd/MM' }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  @if (podeEscrever) {
                    <p-button
                      label="Ações"
                      icon="pi pi-ellipsis-v"
                      severity="secondary"
                      [text]="true"
                      [ariaLabel]="'Ações de ' + aviso.titulo"
                      (onClick)="abrirAcoes($event, aviso); menu.toggle($event)"
                    />
                  }
                </div>
                <div
                  class="texto-anotacao text-base mt-3"
                  [class.cortado]="!abertos().has(aviso.id)"
                  [attr.data-aviso]="aviso.id"
                  [innerHTML]="aviso.conteudo | markdown"
                ></div>
                @if (longos().has(aviso.id) && !abertos().has(aviso.id)) {
                  <p-button label="Ler tudo" severity="secondary" [text]="true" (onClick)="lerTudo(aviso.id)" />
                }
              </p-card>
            </li>
          }
        </ul>
      }
    </div>

    @if (podeEscrever && tela.celular()) {
      <app-barra-acoes [principal]="acaoNovo" />
    }

    <p-menu #menu [popup]="true" appendTo="body" [model]="acoes()" />
    <p-confirmDialog />

    <!-- Fecha só por pedirFechar(), para não perder texto. -->
    <p-dialog
      [visible]="aberto()"
      [modal]="true"
      [closable]="false"
      [closeOnEscape]="false"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem' }"
    >
      <ng-template #header let-ariaLabelledBy="ariaLabelledBy">
        <h2 [id]="ariaLabelledBy" class="flex-1 min-w-0 text-2xl font-semibold m-0">
          {{ editando() === null ? 'Novo aviso' : 'Editar aviso' }}
        </h2>
        <p-button
          icon="pi pi-times"
          ariaLabel="Fechar"
          severity="secondary"
          [text]="true"
          [rounded]="true"
          [disabled]="salvando()"
          (onClick)="pedirFechar()"
        />
      </ng-template>

      @if (aberto()) {
        <div class="flex flex-column gap-3" (keydown.escape)="pedirFechar()">
          @if (editando() !== null) {
            <p class="m-0 text-sm text-color-secondary">Se mudar o texto, os jogadores verão como novo.</p>
          }
          <app-editor-texto
            id="aviso"
            [titulo]="titulo()"
            (tituloChange)="titulo.set($event)"
            [conteudo]="conteudo()"
            (conteudoChange)="conteudo.set($event)"
            [erroTitulo]="tentou() && !titulo().trim() ? 'Dê um título ao aviso.' : null"
            [erroConteudo]="tentou() && semTexto()"
          />
          @if (editando() === null) {
            <div class="linha-toque flex align-items-center gap-2">
              <p-checkbox inputId="avisoFixado" [binary]="true" [ngModel]="fixarNovo()" (ngModelChange)="fixarNovo.set($event)" />
              <label for="avisoFixado" class="linha-toque flex align-items-center">Fixar no topo</label>
            </div>
          }
        </div>
      }

      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="salvando()" (onClick)="pedirFechar()" />
        <p-button
          [label]="editando() === null ? 'Publicar aviso' : 'Salvar aviso'"
          [loading]="salvando()"
          (onClick)="salvar()"
        />
      </ng-template>
    </p-dialog>
  `,
  styles: [
    ESTILOS_TEXTO,
    `
      :host { display: block; }
      .mural { max-width: 736px; }
      .titulo { overflow-wrap: anywhere; }
      /* O ponto fica no recuo de cada item; o primeiro de cada linha cai fora do corte */
      .corte { overflow: hidden; }
      .assinatura { display: flex; flex-wrap: wrap; align-items: center; row-gap: 0.5rem; margin-left: -1rem; }
      .assinatura > span { position: relative; padding-left: 1rem; }
      .assinatura > span + span::before { content: '·' / ''; position: absolute; left: 0.375rem; }
      /* oito linhas de 1,5 */
      .cortado { max-height: 12em; overflow: hidden; }
      .linha-toque { min-height: 44px; }
    `,
  ],
})
export class MuralComponent {
  private readonly recarga = inject(RecargaDeConta);
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) set jogoId(valor: number) {
    this.jogo.set(valor);
  }
  @Input() podeEscrever = false;
  /** Falso quando está montado mas escondido (outra aba da ficha): o que não se vê não é lido. */
  @Input() set ativo(valor: boolean) {
    this.visivel.set(valor);
  }

  private readonly api = inject(MuralApiService);
  private readonly contagem = inject(MuralNovosService);
  private readonly toast = inject(ToastService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly router = inject(Router);
  private readonly raiz: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly tela = inject(TelaCelular);

  private readonly jogo = signal<number | null>(null);
  private readonly visivel = signal(true);

  protected readonly avisos = signal<Aviso[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  /** As etiquetas "Novo" ficam até sair da tela, mesmo depois de marcado como lido. */
  protected readonly novos = signal<ReadonlySet<number>>(new Set());
  protected readonly longos = signal<ReadonlySet<number>>(new Set());
  protected readonly abertos = signal<ReadonlySet<number>>(new Set());
  protected readonly acoes = signal<MenuItem[]>([]);
  private pedido?: Subscription;

  // ===== EDITOR =====
  protected readonly aberto = signal(false);
  protected readonly editando = signal<number | null>(null);
  protected readonly titulo = signal('');
  protected readonly conteudo = signal('');
  protected readonly fixarNovo = signal(false);
  protected readonly salvando = signal(false);
  protected readonly tentou = signal(false);
  protected readonly semTexto = computed(() => !textoPuro(this.conteudo()));
  private original = '';
  private desistirDaSaida: (() => void) | null = null;
  private enviadoEm = 0;

  protected readonly acaoNovo: AcaoBarra = {
    id: 'novo-aviso',
    rotulo: 'Novo aviso',
    icone: 'pi pi-plus',
    executar: () => this.abrirNovo(),
  };

  constructor() {
    // Resposta que chega depois de sair não pode marcar como lido
    inject(DestroyRef).onDestroy(() => this.pedido?.unsubscribe());

    effect(() => {
      if (this.jogo() === null) return;
      untracked(() => {
        this.aberto.set(false);
        this.avisos.set([]);
        this.novos.set(new Set());
        this.carregar();
      });
    });

    // Voltar para o mural relê; as etiquetas da visita anterior saem
    let antes = true;
    effect(() => {
      const visivel = this.visivel();
      untracked(() => {
        if (visivel && !antes) {
          this.novos.set(new Set());
          this.carregar(true);
        }
        antes = visivel;
      });
    });

    const tempo = inject(TempoRealService);
    effect((limpar) => {
      const jogoId = this.jogo();
      if (jogoId === null) return;
      const assinatura = untracked(() => tempo.mural(jogoId).subscribe(() => this.carregar(true)));
      limpar(() => assinatura.unsubscribe());
    });

    afterEveryRender(() => this.medirTextos());
  }

  protected carregar(silenciosa = false): void {
    const jogoId = this.jogo();
    if (jogoId === null) return;
    this.pedido?.unsubscribe();
    const calada = silenciosa && !this.erro() && !this.carregando();
    if (!calada) {
      this.carregando.set(true);
      this.erro.set(false);
    }
    this.pedido = this.api.listar(jogoId).pipe(emSilencio(calada)).subscribe({
      next: (avisos) => {
        this.avisos.set(avisos);
        this.carregando.set(false);
        this.erro.set(false);
        this.marcarLido(jogoId, avisos);
      },
      error: (erro: { status?: number }) => {
        // Na releitura o que está na tela continua valendo, a não ser que o acesso tenha acabado
        if (calada && erro.status !== 403 && erro.status !== 404) return;
        this.avisos.set([]);
        this.carregando.set(false);
        this.erro.set(true);
      },
    });
  }

  private marcarLido(jogoId: number, avisos: Aviso[]): void {
    const naoLidos = avisos.filter((a) => a.novo);
    if (naoLidos.length) this.novos.update((ids) => new Set([...ids, ...naoLidos.map((a) => a.id)]));
    if (!naoLidos.length || !this.visivel() || document.visibilityState === 'hidden') return;
    // Mesmo formato do servidor, sem fuso: a ordem do texto é a ordem do tempo
    const ate = avisos.reduce((maior, a) => (a.publicadoEm > maior ? a.publicadoEm : maior), '');
    this.api.marcarLido(jogoId, ate).pipe(emSilencio()).subscribe({
      next: () => this.contagem.zerar(jogoId),
      error: () => undefined,
    });
  }

  protected aoMudarVisibilidade(): void {
    if (document.visibilityState !== 'hidden' && this.visivel()) this.carregar(true);
  }

  private medirTextos(): void {
    const novos: number[] = [];
    this.raiz.querySelectorAll<HTMLElement>('.cortado[data-aviso]').forEach((texto) => {
      const id = Number(texto.dataset['aviso']);
      if (texto.scrollHeight > texto.clientHeight + 1 && !this.longos().has(id)) novos.push(id);
    });
    if (novos.length) this.longos.update((ids) => new Set([...ids, ...novos]));
  }

  protected lerTudo(id: number): void {
    this.abertos.update((ids) => new Set([...ids, id]));
  }

  // ===== AÇÕES DO MESTRE =====

  protected abrirAcoes(_evento: Event, aviso: Aviso): void {
    this.acoes.set([
      { label: 'Editar', icon: 'pi pi-pencil', command: () => this.abrirEditor(aviso) },
      {
        label: aviso.fixado ? 'Desafixar' : 'Fixar',
        icon: 'pi pi-thumbtack',
        command: () => this.fixar(aviso),
      },
      { separator: true },
      { label: 'Apagar', icon: 'pi pi-trash', command: () => this.apagar(aviso) },
    ]);
  }

  private fixar(aviso: Aviso): void {
    this.api.fixar(this.jogo()!, aviso.id, !aviso.fixado).subscribe({
      next: () => {
        this.toast.success(aviso.fixado ? 'Aviso desafixado.' : 'Aviso fixado.');
        this.carregar(true);
      },
      error: () => this.carregar(true),
    });
  }

  private apagar(aviso: Aviso): void {
    this.confirmar('Apagar aviso', `Apagar o aviso '${aviso.titulo}'? Não dá para desfazer.`, 'Apagar', () => {
      this.api.apagar(this.jogo()!, aviso.id).subscribe({
        next: () => {
          this.avisos.update((lista) => lista.filter((a) => a.id !== aviso.id));
          this.toast.success('Aviso apagado.');
        },
        error: () => this.carregar(true),
      });
    });
  }

  // ===== EDITOR =====

  protected abrirNovo(): void {
    this.abrirEditor(null);
  }

  private abrirEditor(aviso: Aviso | null): void {
    this.editando.set(aviso?.id ?? null);
    this.titulo.set(aviso?.titulo ?? '');
    this.conteudo.set(aviso?.conteudo ?? '');
    this.fixarNovo.set(false);
    this.tentou.set(false);
    this.salvando.set(false);
    this.original = this.retrato();
    this.aberto.set(true);
  }

  protected salvar(): void {
    if (this.salvando()) return;
    this.tentou.set(true);
    if (!this.titulo().trim() || this.semTexto()) return;

    const id = this.editando();
    const texto = { titulo: this.titulo().trim(), conteudo: this.conteudo().trim() };
    const pedido = id === null
      ? this.api.publicar(this.jogo()!, { ...texto, fixado: this.fixarNovo() })
      : this.api.editar(this.jogo()!, id, texto);

    this.salvando.set(true);
    this.enviadoEm = Date.now();
    pedido.subscribe({
      next: () => {
        this.salvando.set(false);
        this.aberto.set(false);
        this.toast.success(id === null ? 'Aviso publicado.' : 'Aviso salvo.');
        this.carregar(true);
      },
      // O aviso do erro vem do interceptor; o diálogo fica com o texto
      error: () => this.salvando.set(false),
    });
  }

  /** Com o envio em curso não fecha: descartar ali ainda gravaria. */
  protected pedirFechar(): void {
    if (this.salvando()) return;
    if (this.retrato() === this.original) {
      this.aberto.set(false);
      return;
    }
    this.confirmar('Descartar aviso', 'Descartar o que você escreveu?', 'Descartar',
      () => this.aberto.set(false), 'Continuar escrevendo');
  }

  /** Para a rota: sair com texto não salvo pergunta antes */
  podeSair(): boolean | Promise<boolean> {
    // Com a pergunta aberta, outro "voltar" só a fecha; o roteador devolve o histórico
    if (this.router.currentNavigation?.()?.trigger === 'popstate' && this.desistirDaSaida) {
      this.confirmacao.close();
      this.desistirDaSaida();
      return false;
    }
    // Enviando, "Descartar" enganaria: o aviso seria publicado do mesmo jeito
    const enviando = this.salvando();
    if (enviando && Date.now() - this.enviadoEm < ESPERA_DO_ENVIO_MS) return false;
    if (!this.temTextoNaoSalvo()) return true;
    return new Promise((resolver) => {
      const responder = (sair: boolean) => {
        this.desistirDaSaida = null;
        resolver(sair);
      };
      this.desistirDaSaida = () => responder(false);
      this.confirmar(
        enviando ? 'Envio demorando' : 'Descartar aviso',
        enviando
          ? 'O aviso ainda pode ser publicado. Se sair e o envio falhar, o texto se perde.'
          : 'Descartar o que você escreveu?',
        enviando ? 'Sair' : 'Descartar',
        () => {
          this.aberto.set(false);
          responder(true);
        },
        enviando ? 'Esperar' : 'Continuar escrevendo',
        () => responder(false),
      );
    });
  }

  /** O que está no editor e ainda não foi salvo, em texto corrido, para a pessoa poder levar */
  textoNaoSalvo(): string | null {
    return this.temTextoNaoSalvo() ? textoParaCopiar(this.titulo(), this.conteudo()) : null;
  }

  protected avisarAoSair(evento: Event): void {
    if (!this.recarga.emCurso && this.temTextoNaoSalvo()) evento.preventDefault();
  }

  private temTextoNaoSalvo(): boolean {
    return this.aberto() && this.retrato() !== this.original;
  }

  private retrato(): string {
    return JSON.stringify([this.titulo(), this.conteudo(), this.fixarNovo()]);
  }

  private confirmar(
    header: string, message: string, aceitar: string, accept: () => void, recusar = 'Cancelar', reject?: () => void,
  ): void {
    this.confirmacao.confirm({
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
}
