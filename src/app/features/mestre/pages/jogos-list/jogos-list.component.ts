import { Component, ChangeDetectionStrategy, inject, computed, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { finalize } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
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
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { ArquivoLido, lerConfiguracoes, oQueEntra, paraEnviar } from './configuracoes-arquivo';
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

@Component({
  selector: 'app-jogos-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FaixaComponent, 
    FormsModule,
    ButtonModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    MessageModule,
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

    <p-dialog [visible]="importando() !== null" (visibleChange)="$event || fecharImportacao()"
      [header]="'Importar em ' + (importando()?.nome ?? '')" [modal]="true" [draggable]="false" [resizable]="false"
      [closable]="!enviando()" [closeOnEscape]="!enviando()" [style]="{ width: '38rem', maxWidth: '95vw' }">
      <div class="flex flex-column gap-3">
        @if (avisos().length) {
          <p class="m-0 font-semibold" role="status">Configurações importadas. Confira:</p>
          @for (aviso of avisos(); track aviso) { <p class="m-0">{{ aviso }}</p> }
        } @else {
          <p class="m-0">Escolha o arquivo exportado de outro jogo. Nada entra antes de você conferir.</p>
          <input #campo type="file" accept=".json,application/json" hidden (change)="lerArquivo(campo)" />
          <p-button class="align-self-start" label="Escolher arquivo" icon="pi pi-upload" severity="secondary"
            [outlined]="true" [disabled]="enviando()" [style]="{ minHeight: '44px' }" (onClick)="campo.click()" />
          @if (arquivoRecusado()) {
            <p class="m-0" role="alert">“{{ nomeDoArquivo() }}” não é um arquivo de configurações exportado daqui.</p>
          }
          @if (arquivo(); as a) {
            <h2 class="text-2xl font-semibold m-0">O que vai entrar</h2>
            <p class="m-0 text-sm text-color-secondary">{{ nomeDoArquivo() }}</p>
            <ul class="m-0 pl-3 flex flex-column gap-2">
              @for (linha of entram(); track linha) { <li>{{ linha }}</li> } @empty { <li>Nenhum cadastro.</li> }
            </ul>
            <p class="m-0">Cadastros que já existem não são apagados. O que tem o mesmo nome fica como está, e o que você
              tinha excluído e está no arquivo volta.</p>
            @if (a.regrasOuMoedas) {
              <div class="flex align-items-center gap-2" style="min-height: 44px">
                <p-checkbox inputId="importar-completo" [binary]="true" [disabled]="enviando()"
                  [ngModel]="completo()" (ngModelChange)="completo.set($event)" />
                <label for="importar-completo" class="flex-1 cursor-pointer py-2">Trazer também as regras do jogo e as moedas</label>
              </div>
              <p class="m-0 text-sm text-color-secondary">Substitui as regras deste jogo (partes ligadas, renascimento, carga,
                tabela de NPC e influência) pelas do arquivo. As moedas padrão que você não mudou podem dar lugar às do
                arquivo, e os preços dos itens podem ser convertidos.</p>
            }
            @if (!completo() && a.itensComPreco) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">Os itens novos entram com o mesmo número do arquivo, sem conversão. Se as moedas deste jogo forem outras, confira os preços.</p-message>
            }
            @if (!completo() && a.dinheiroInicial) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">No dinheiro inicial de classes e raças novas, moeda que este jogo não tem fica de fora.</p-message>
            }
          }
        }
      </div>
      <ng-template #footer>
        <p-button [label]="avisos().length ? 'Fechar' : 'Cancelar'" severity="secondary" [text]="true"
          [disabled]="enviando()" (onClick)="fecharImportacao()" />
        @if (arquivo() && !avisos().length) {
          <p-button label="Importar neste jogo" [loading]="enviando()" (onClick)="importar()" />
        }
      </ng-template>
    </p-dialog>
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
  private jogosApi = inject(JogosApiService);

  protected readonly importando = signal<Jogo | null>(null);
  protected readonly arquivo = signal<ArquivoLido | null>(null);
  protected readonly arquivoRecusado = signal(false);
  protected readonly nomeDoArquivo = signal('');
  protected readonly enviando = signal(false);
  protected readonly avisos = signal<string[]>([]);
  /** Desligado: o uso de todo dia é levar cadastros novos a um jogo em andamento */
  protected readonly completo = signal(false);
  private readonly pedido = computed(() => {
    const arquivo = this.arquivo();
    return arquivo ? paraEnviar(arquivo, this.completo()) : null;
  });
  protected readonly entram = computed(() => oQueEntra(this.pedido() ?? {}));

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
      { label: 'Exportar configurações', icon: 'pi pi-download', command: () => this.exportar(jogo) },
      { label: 'Importar configurações', icon: 'pi pi-upload', command: () => this.abrirImportacao(jogo) },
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

  limparFiltros() {
    this.searchTerm.set('');
  }

  private exportar(jogo: Jogo): void {
    this.jogosApi.exportarConfig(jogo.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (config) => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
        link.download = `configuracoes-${jogo.nome.replace(/[\\/:*?"<>|]+/g, '-')}.json`;
        link.click();
        URL.revokeObjectURL(link.href);
        this.toastService.success('Arquivo de configurações baixado');
      },
      // O erro já aparece pelo interceptor
      error: () => undefined,
    });
  }

  private abrirImportacao(jogo: Jogo): void {
    this.completo.set(false);
    this.arquivo.set(null);
    this.arquivoRecusado.set(false);
    this.avisos.set([]);
    this.enviando.set(false);
    this.importando.set(jogo);
  }

  protected fecharImportacao(): void {
    if (!this.enviando()) this.importando.set(null);
  }

  protected async lerArquivo(campo: HTMLInputElement): Promise<void> {
    const escolhido = campo.files?.[0];
    if (!escolhido) return;
    const lido = lerConfiguracoes(await escolhido.text());
    // Escolher o mesmo arquivo de novo, já corrigido, precisa disparar outra vez
    campo.value = '';
    this.completo.set(false);
    this.nomeDoArquivo.set(escolhido.name);
    this.arquivo.set(lido);
    this.arquivoRecusado.set(!lido);
  }

  protected importar(): void {
    const jogo = this.importando();
    const pedido = this.pedido();
    if (!jogo || !pedido || this.enviando()) return;
    this.enviando.set(true);
    this.jogosApi.importarConfig(jogo.id, pedido).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resposta) => {
        this.enviando.set(false);
        this.toastService.success('Configurações importadas');
        if (resposta?.avisos?.length) this.avisos.set(resposta.avisos);
        else this.importando.set(null);
      },
      // O erro já aparece pelo interceptor; o arquivo escolhido continua na tela
      error: () => this.enviando.set(false),
    });
  }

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
