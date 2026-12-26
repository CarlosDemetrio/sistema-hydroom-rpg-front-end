import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { Observable } from 'rxjs';

import { Conflito, Participante } from '@core/models/conflito.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { mesmosLados, quando, rodadas, titulo } from './conflito.textos';
import { SEM_RESPOSTA } from './novo-conflito.component';
import { RelatoConflitoComponent } from './relato-conflito.component';

/** O resultado de uma luta. A vida das fichas só muda em "Aplicar". */
@Component({
  selector: 'app-conflito',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [VOLTAR_FECHA, ButtonModule, ConfirmDialogModule, MenuModule, MessageModule, SkeletonModule,
    EmptyStateComponent, PageHeaderComponent, RelatoConflitoComponent],
  template: `
    <app-page-header [title]="conflito() ? conflito()!.nomeA + ' x ' + conflito()!.nomeB : 'Conflito'"
      backRoute="/mestre/conflitos">
      @if (conflito()) {
        <p-button acoes label="Mais" icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
          (onClick)="opcoes.toggle($event)" />
      }
    </app-page-header>
    <p-menu #opcoes [popup]="true" appendTo="body" [model]="opcoesDoMenu" />

    <div class="p-3 md:p-5" style="max-width: 720px">
      @if (erro()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar o conflito"
            [description]="erro()" actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (!conflito()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="4rem" /> }
        </div>
      } @else {
        @let c = conflito()!;
        <h2 class="text-3xl font-bold m-0">{{ destaque() }}</h2>
        @if (refeita() === c.id) {
          <p role="status" class="mt-2 mb-0">Luta nova, desde a rodada 1 e com a vida que está nas fichas.</p>
        }
        @if (c.peloLimite) {
          <p class="mb-0">Acabou no limite de {{ limite() }}. Vence quem ficou com a maior parte da vida.</p>
        }
        @if (c.naoMudaram.length) {
          <p-message class="block mt-3" severity="warn" icon="pi pi-exclamation-triangle">
            <span>
              Não mudaram:
              @for (n of c.naoMudaram; track $index) { <span class="block">{{ n.nome }}: {{ n.motivo }}</span> }
            </span>
          </p-message>
        }

        @for (grupo of grupos(); track grupo.nome) {
          @if (grupo.lista.length) {
            <section class="mt-4">
              <h3 class="text-2xl font-semibold m-0 mb-1">{{ grupo.nome }}</h3>
              <ul class="list-none p-0 m-0">
                @for (p of grupo.lista; track p.fichaId) {
                  <li class="flex align-items-center gap-3 py-2 border-bottom-1 surface-border">
                    <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">
                      <span class="block font-semibold">{{ p.nome }}</span>
                      <span class="block text-sm text-color-secondary">{{ ladoDe(p) }}</span>
                    </span>
                    <span class="text-right">
                      Vida {{ p.vidaAntes }} → {{ p.vidaDepois }}@if (p.vidaDepois > 0) { de {{ p.vidaTotal }} }
                    </span>
                  </li>
                }
              </ul>
            </section>
          }
        }

        <div class="flex flex-column md:flex-row flex-wrap gap-2 mt-4">
          @if (c.estado === 'APLICADO') {
            <p class="m-0 w-full">Aplicado por {{ c.aplicadoPor }} em {{ data(c.aplicadoEm) }}</p>
            <p-button label="Desfazer" icon="pi pi-undo" severity="secondary" [outlined]="true" [disabled]="enviando()"
              (onClick)="pedirDesfazer()" />
          } @else if (c.estado === 'DESFEITO') {
            <p class="m-0 w-full">Desfeito em {{ data(c.desfeitoEm) }}</p>
          } @else {
            <p-button label="Aplicar nas fichas" icon="pi pi-check" [disabled]="enviando()" (onClick)="pedirAplicar()" />
          }
          <p-button label="Refazer a luta" icon="pi pi-refresh" severity="secondary" [outlined]="true"
            [disabled]="enviando()" (onClick)="rolar()" />
          @if (c.estado === 'NAO_APLICADO') {
            <p-button label="Descartar" severity="secondary" [text]="true" [disabled]="enviando()"
              (onClick)="voltarParaLista()" />
          }
        </div>
        @if (c.estado === 'NAO_APLICADO') {
          <p class="text-sm text-color-secondary mt-2 mb-0">
            Descartar: nada mudou nas fichas. O conflito fica no histórico.
          </p>
        }
        @if (aviso()) {
          <p role="alert" style="color: var(--app-perda)">{{ aviso() }}</p>
        }

        <div class="mt-4">
          @for (id of [c.id]; track id) {
            <app-relato-conflito [jogoId]="jogoId()!" [conflitoId]="id" [participantes]="c.participantes" />
          }
        </div>
      }
    </div>

    <p-confirmdialog key="conflito" [style]="{ width: 'min(28rem, 92vw)' }"
      [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
})
export class ConflitoComponent {
  private readonly api = inject(ConflitoApiService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly router = inject(Router);
  protected readonly tela = inject(TelaCelular);
  protected readonly jogoId = inject(CurrentGameService).currentGameId;

  protected readonly id = signal<number | null>(null);
  protected readonly conflito = signal<Conflito | null>(null);
  protected readonly erro = signal('');
  protected readonly aviso = signal('');
  protected readonly enviando = signal(false);
  protected readonly data = quando;
  /** A luta que acabou de ser refeita: o resultado pode sair igual, e o aviso diz que é outra */
  protected readonly refeita = signal<number | null>(null);

  protected readonly opcoesDoMenu: MenuItem[] = [
    { label: 'Apagar do histórico', icon: 'pi pi-trash', command: () => this.pedirApagar() },
  ];

  protected readonly destaque = computed(() => titulo(this.conflito()!));
  protected readonly limite = computed(() => rodadas(this.conflito()!.rodadas));
  /** Primeiro o lado que venceu, nos dois blocos */
  protected readonly grupos = computed(() => {
    const c = this.conflito()!;
    const primeiro = c.vencedor === 'B' ? 'B' : 'A';
    const todos = [...c.participantes].sort((a, b) => Number(a.lado !== primeiro) - Number(b.lado !== primeiro));
    return [
      { nome: 'De pé', lista: todos.filter((p) => p.vidaDepois > 0) },
      { nome: 'Caíram', lista: todos.filter((p) => p.vidaDepois <= 0) },
    ];
  });

  private jogoDaTela = this.jogoId();

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.id.set(Number(params.get('id')));
      this.conflito.set(null);
      this.aviso.set('');
      this.enviando.set(false);
      this.carregar();
    });
    // O conflito é de um jogo só: trocando, volta para a lista do novo
    effect(() => {
      const jogoId = this.jogoId();
      untracked(() => {
        if (jogoId === this.jogoDaTela) return;
        this.jogoDaTela = jogoId;
        this.voltarParaLista();
      });
    });
  }

  protected carregar(): void {
    const jogoId = this.jogoId();
    const id = this.id();
    if (!jogoId || !id) return;
    this.erro.set('');
    this.api.buscar(jogoId, id).subscribe({
      next: (c) => this.ehDaTela(jogoId, id) && this.conflito.set(c),
      error: (e: HttpErrorResponse) => this.ehDaTela(jogoId, id)
        && this.erro.set(e.status === 404 ? 'Ele não está mais no histórico.' : 'Confira a conexão e tente de novo.'),
    });
  }

  protected ladoDe(p: Participante): string {
    const c = this.conflito()!;
    return p.lado === 'A' ? c.nomeA : c.nomeB;
  }

  protected voltarParaLista(): void {
    void this.router.navigate(['/mestre/conflitos']);
  }

  protected pedirAplicar(): void {
    this.perguntar('Aplicar nas fichas', 'Tirar de cada NPC a vida perdida nesta luta?', 'Aplicar',
      () => this.mudar(this.api.aplicar(this.jogoId()!, this.id()!)));
  }

  protected pedirDesfazer(): void {
    this.perguntar('Desfazer', 'Devolver a cada NPC a vida que esta luta tirou?', 'Desfazer',
      () => this.mudar(this.api.desfazer(this.jogoId()!, this.id()!)));
  }

  protected pedirApagar(): void {
    const aplicado = this.conflito()!.estado === 'APLICADO';
    this.perguntar('Apagar do histórico',
      aplicado ? 'A vida tirada não volta. Para devolver, desfaça antes.' : 'As fichas não mudam.', 'Apagar', () => {
        this.enviando.set(true);
        this.api.apagar(this.jogoId()!, this.id()!).subscribe({
          next: () => this.voltarParaLista(),
          error: (e: HttpErrorResponse) => this.falhar(e, 'Não foi possível apagar. Tente de novo.'),
        });
      }, true);
  }

  /** Os mesmos lados desta luta, numa luta nova: esta continua no histórico */
  protected rolar(): void {
    this.enviando.set(true);
    this.aviso.set('');
    this.api.lutar(this.jogoId()!, mesmosLados(this.conflito()!)).subscribe({
      next: (novo) => {
        this.refeita.set(novo.id);
        void this.router.navigate(['/mestre/conflitos', novo.id], { replaceUrl: true });
      },
      error: (e: HttpErrorResponse) => this.falhar(e, SEM_RESPOSTA),
    });
  }

  private mudar(pedido: Observable<Conflito>): void {
    const jogoId = this.jogoId()!;
    const id = this.id()!;
    this.enviando.set(true);
    this.aviso.set('');
    pedido.subscribe({
      next: (c) => {
        if (!this.ehDaTela(jogoId, id)) return;
        this.conflito.set(c);
        this.enviando.set(false);
      },
      error: (e: HttpErrorResponse) => {
        if (!this.ehDaTela(jogoId, id)) return;
        this.falhar(e, 'Sem resposta do servidor. Confira o conflito antes de repetir.');
        // Pode ter sido feito: mostra o estado que o servidor tem
        this.carregar();
      },
    });
  }

  private falhar(erro: HttpErrorResponse, semResposta: string): void {
    this.enviando.set(false);
    this.aviso.set(erro.status === 0 || erro.status >= 500
      ? semResposta : erro.error?.message ?? 'Não foi possível concluir.');
  }

  private ehDaTela(jogoId: number, id: number): boolean {
    return jogoId === this.jogoId() && id === this.id();
  }

  private perguntar(header: string, message: string, aceitar: string, accept: () => void, perigo = false): void {
    this.confirmacao.confirm({
      key: 'conflito',
      header,
      message,
      acceptButtonProps: { label: aceitar, ...(perigo ? { severity: 'danger' } : {}) },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept,
    });
  }
}
