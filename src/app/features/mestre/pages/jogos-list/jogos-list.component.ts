import { Component, ChangeDetectionStrategy, inject, computed, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { finalize } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { CardModule } from 'primeng/card';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { CurrentGameService } from '@core/services/current-game.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ToastService } from '@services/toast.service';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { JogoResumo } from '@core/models/jogo.model';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
type Jogo = JogoResumo;

/** Com mais jogos que isto, aparece a busca. */
const MINIMO_PARA_BUSCA = 8;

/**
 * Jogos List Component (Mestre)
 *
 * Jogos do Mestre, com busca.
 * SMART COMPONENT - usa JogoManagementFacadeService
 */
import { FaixaComponent } from '../../../../shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ImportarConfiguracoesComponent } from './importar-configuracoes.component';
import { exportadorDeConfiguracoes } from './exportar-configuracoes';

@Component({
  selector: 'app-jogos-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FaixaComponent, 
    FormsModule,
    ButtonModule,
    ConfirmDialogModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    CardModule,
    MenuModule,
    SkeletonModule,
    RouterLink,
    NgTemplateOutlet,
    BarraAcoesComponent,
    EmptyStateComponent,
    ImportarConfiguracoesComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="p-3 md:p-5" style="max-width: 1280px">
      <app-faixa class="block -mx-3 -mt-3 md:-mx-5 md:-mt-5 mb-3">
        <h1 titulo>Meus jogos</h1>
        @if (!tela.celular()) {
          <div acoes class="flex gap-3 align-items-center">
            @if (temBusca()) { <ng-container *ngTemplateOutlet="busca" /> }
            @if (mostraNovo()) {
              <p-button label="Novo jogo" icon="pi pi-plus" (onClick)="criarJogo()" />
            }
          </div>
        }
      </app-faixa>
      @if (tela.celular() && temBusca()) { <ng-container *ngTemplateOutlet="busca" /> }

      @if (carregando()) {
        <div aria-busy="true" aria-label="Carregando jogos">
          @if (jogoAtualId()) { <p-skeleton height="12rem" borderRadius="10px" styleClass="mb-4" /> }
          <div class="grade">
            @for (i of [1, 2, 3]; track i) { <p-skeleton height="9rem" borderRadius="10px" /> }
          </div>
        </div>
      } @else if (erroCarga()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar seus jogos"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="carregar()"
          />
        </div>
      } @else if (jogos().length === 0) {
        <app-empty-state
          icon="pi pi-book"
          message="Nenhum jogo ainda"
          description="O jogo reúne as regras, os jogadores e as fichas da sua mesa."
          [actionLabel]="tela.celular() ? '' : 'Criar jogo'"
          (action)="criarJogo()"
        />
      } @else if (jogosFiltrados().length === 0) {
        <app-empty-state
          icon="pi pi-search"
          [message]="'Nenhum jogo com “' + searchTerm().trim() + '”'"
          description="A busca olha o nome e a descrição."
          actionLabel="Limpar busca"
          (action)="limparFiltros()"
        />
      } @else {
        @if (atual(); as jogo) {
          <p-card styleClass="cartao-jogo atual">
            <ng-container *ngTemplateOutlet="cartao; context: { $implicit: jogo, atual: true }" />
          </p-card>
        }
        @if (outros().length > 0) {
          @if (atual()) { <h2 class="text-2xl font-semibold mt-4 mb-3">Outros jogos</h2> }
          <ul class="grade list-none p-0 m-0">
            @for (jogo of outros(); track jogo.id) {
              <li>
                <p-card styleClass="cartao-jogo">
                  <ng-container *ngTemplateOutlet="cartao; context: { $implicit: jogo, atual: false }" />
                </p-card>
              </li>
            }
          </ul>
        }
      }
    </div>

    <ng-template #cartao let-jogo let-atual="atual">
      @if (atual) {
        <span class="marca flex align-items-center gap-2 text-sm font-semibold"><i class="pi pi-check-circle" aria-hidden="true"></i>Jogo atual</span>
      }
      <h3 class="nome font-semibold line-height-2 m-0" [class]="atual ? 'text-5xl' : 'text-xl'">
        <a class="no-underline text-color" [routerLink]="['/mestre/jogos', jogo.id]">{{ jogo.nome }}</a><i class="pi pi-chevron-right text-color-secondary" aria-hidden="true"></i>
      </h3>
      @if (jogo.descricao) {
        <p class="descricao text-color-secondary line-height-3 m-0" [class]="atual ? 'text-base' : 'text-sm'">{{ jogo.descricao }}</p>
      }
      <p class="gente text-sm text-color-secondary m-0">
        @if (jogo.totalParticipantes) {
          <b class="text-color" [class]="atual ? 'text-5xl md:text-6xl' : 'text-base'">{{ jogo.totalParticipantes }}</b>
          {{ jogo.totalParticipantes === 1 ? 'jogador' : 'jogadores' }}
        } @else {
          Nenhum jogador ainda
        }
      </p>
      <div class="acoes">
        <p-button label="Ações" icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
          [ariaLabel]="'Ações de ' + jogo.nome" (onClick)="abrirAcoes($event, jogo, menu)" />
      </div>
    </ng-template>

    <ng-template #busca>
      <p-iconfield class="busca">
        <p-inputicon class="pi pi-search" />
        <input pInputText type="search" class="w-full" aria-label="Buscar jogo" placeholder="Buscar jogo"
          [ngModel]="searchTerm()" (ngModelChange)="searchTerm.set($event)" />
      </p-iconfield>
    </ng-template>

    <p-menu #menu [popup]="true" appendTo="body" [model]="acoes()" />
    @if (tela.celular() && mostraNovo(true)) { <app-barra-acoes [principal]="acaoNovo()" /> }
    <p-confirmDialog />

    <app-importar-configuracoes [jogo]="importando()" (fechou)="importando.set(null)" />
  `,
  styles: [`
    :host { display: block; }
    .busca { display: block; margin-bottom: 14px; }
    .grade { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); }
    .grade > li { display: grid; }

    /* O p-card é display: block; sem flex o corpo não estica até o fim do cartão */
    :host ::ng-deep .cartao-jogo { display: flex; flex-direction: column; position: relative; border: 1px solid var(--p-content-border-color); }
    :host ::ng-deep .cartao-jogo .p-card-body { flex: 1; }
    :host ::ng-deep .cartao-jogo .p-card-content {
      flex: 1; display: grid; gap: 4px 8px; align-items: center;
      grid-template: "nome acoes" "descricao descricao" 1fr "gente gente" / minmax(0, 1fr) auto;
    }
    /* O link cobre o cartão inteiro; o foco aparece no cartão, não no texto */
    :host ::ng-deep .cartao-jogo:has(a:focus-visible) { outline: 2px solid var(--p-text-color); outline-offset: 2px; }
    .nome { grid-area: nome; overflow-wrap: anywhere; }
    .nome a::after { content: ""; position: absolute; inset: 0; }
    .nome a:focus-visible { outline: 0; }
    .nome .pi { font-size: .6em; margin-left: .5em; }
    .marca { grid-area: marca; }
    .descricao {
      grid-area: descricao; align-self: start; max-width: 64ch;
      display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
    }
    .gente { grid-area: gente; }
    .acoes { grid-area: acoes; justify-self: end; position: relative; z-index: 1; margin: -10px -12px -10px 0; }

    :host ::ng-deep .atual .p-card-content {
      grid-template: "marca acoes" "nome nome" "descricao descricao" "gente gente" / minmax(0, 1fr) auto;
    }

    :host ::ng-deep .atual .descricao { -webkit-line-clamp: 3; }

    @media (min-width: 768px) {
      .busca { width: 320px; margin: 0; }
      :host ::ng-deep .cartao-jogo:hover { border-color: var(--p-text-color); }
      :host ::ng-deep .cartao-jogo:not(.atual) .p-card-content {
        grid-template: "nome nome" "descricao descricao" 1fr "gente acoes" / minmax(0, 1fr) auto;
      }
      :host ::ng-deep .atual .p-card-content {
        grid-template: "marca acoes" "nome nome" "descricao gente" / minmax(0, 1fr) auto;
      }
      :host ::ng-deep .atual .gente { align-self: end; }
    }
  `],
})
export class JogosListComponent {
  private jogoFacade = inject(JogoManagementFacadeService);
  private router = inject(Router);
  private confirmationService = inject(ConfirmationService);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  protected readonly importando = signal<Jogo | null>(null);

  searchTerm = signal('');
  erroCarga = signal(false);
  carregando = signal(false);

  /** A API traz também os jogos em que o Mestre é só jogador */
  jogos = computed(() => this.jogoFacade.jogos().filter(j => j.meuRole === 'MESTRE'));

  jogosFiltrados = computed(() => {
    const busca = this.searchTerm().trim().toLowerCase();
    const jogos = this.jogos();
    if (!busca) return jogos;
    return jogos.filter(j =>
      j.nome.toLowerCase().includes(busca) || j.descricao?.toLowerCase().includes(busca)
    );
  });

  protected readonly tela = inject(TelaCelular);
  protected readonly jogoAtualId = inject(CurrentGameService).currentGameId;
  protected readonly acoes = signal<MenuItem[]>([]);

  protected readonly atual = computed(() => this.jogosFiltrados().find(j => j.id === this.jogoAtualId()));
  protected readonly outros = computed(() => this.jogosFiltrados().filter(j => j.id !== this.jogoAtualId()));
  protected readonly temBusca = computed(() =>
    !this.carregando() && !this.erroCarga() && (this.jogos().length > MINIMO_PARA_BUSCA || !!this.searchTerm()));

  /** Vazia, a tela tem "Criar jogo" no meio; no celular ele fica na barra. */
  protected mostraNovo(naBarra = false): boolean {
    return !this.carregando() && !this.erroCarga() && (naBarra || this.jogos().length > 0);
  }

  protected readonly acaoNovo = computed<AcaoBarra>(() => ({
    id: 'novo-jogo',
    rotulo: this.jogos().length === 0 ? 'Criar jogo' : 'Novo jogo',
    icone: 'pi pi-plus',
    executar: () => this.criarJogo(),
  }));

  protected abrirAcoes(evento: Event, jogo: Jogo, menu: { toggle(evento: Event): void }): void {
    this.acoes.set([
      { label: 'Editar', icon: 'pi pi-pencil', command: () => this.editarJogo(jogo.id) },
      { label: 'Duplicar jogo', icon: 'pi pi-copy', command: () => this.duplicarJogo(jogo.id) },
      { label: 'Exportar configurações', icon: 'pi pi-download', command: () => this.exportar(jogo) },
      { label: 'Importar configurações', icon: 'pi pi-upload', command: () => this.importando.set(jogo) },
      { separator: true },
      { label: 'Excluir', icon: 'pi pi-trash', command: () => this.confirmarExclusao(jogo) },
    ]);
    menu.toggle(evento);
  }

  constructor() {
    this.carregar(true);
  }

  carregar(reaproveitar = false) {
    this.erroCarga.set(false);
    this.carregando.set(true);
    this.jogoFacade.loadJogos({ reaproveitar }).pipe(
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({ error: () => this.erroCarga.set(true) });
  }

  // Navigation methods
  criarJogo() {
    this.router.navigate(['/mestre/jogos/novo']);
  }

  editarJogo(id: number) {
    this.router.navigate(['/mestre/jogos', id, 'edit']);
  }

  /** A janela de duplicar mora dentro do jogo */
  private duplicarJogo(id: number): void {
    this.router.navigate(['/mestre/jogos', id], { queryParams: { duplicar: 1 } });
  }

  limparFiltros() {
    this.searchTerm.set('');
  }

  private readonly exportar = exportadorDeConfiguracoes();

  confirmarExclusao(jogo: Jogo) {
    this.confirmationService.confirm({
      header: 'Excluir jogo',
      message: `Excluir o jogo "${jogo.nome}"? Os jogadores perdem o acesso, e as fichas, NPCs e configurações dele deixam de aparecer. Não dá para desfazer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.excluirJogo(jogo.id),
    });
  }

  excluirJogo(id: number) {
    this.jogoFacade.deleteJogo(id).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => this.toastService.success('Jogo excluído'),
      // O erro (inclusive o 409) já aparece pelo interceptor
      error: () => undefined,
    });
  }
}
