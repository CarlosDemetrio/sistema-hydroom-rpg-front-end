import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { debounceTime, distinctUntilChanged, map, skip, catchError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, merge } from 'rxjs';
import { Component, inject, signal, computed, OnInit, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, finalize, forkJoin, of, switchMap } from 'rxjs';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { ParticipanteStatus, Participante, Ficha } from '@core/models';
import { JogosStore } from '@core/stores/jogos.store';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { LoadingSpinnerComponent } from '@shared/components/loading-spinner.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { ToastService } from '@services/toast.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { BonusAbertoComponent } from '../../bonus-na-linha/bonus-aberto.component';
import { BonusBotaoComponent } from '../../bonus-na-linha/bonus-botao.component';
import { BonusNaLinhaService } from '../../bonus-na-linha/bonus-na-linha.service';
import { ImportarConfiguracoesComponent } from '../jogos-list/importar-configuracoes.component';
import { exportadorDeConfiguracoes } from '../jogos-list/exportar-configuracoes';
import { servidorFora } from '../../../../interceptors/servidor-fora';

type FiltroStatus = 'TODOS' | 'PENDENTE' | 'APROVADO' | 'REJEITADO' | 'BANIDO';

const ABAS = ['participantes', 'fichas', 'sobre'] as const;
type Aba = (typeof ABAS)[number];

/**
 * Jogo Detail Component
 *
 * Pedidos de entrada, participantes e fichas de um jogo do Mestre.
 * SMART COMPONENT - usa Facades e Business Services
 */
@Component({
  selector: 'app-jogo-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FotoUsuarioComponent,
    DatePipe,
    NgTemplateOutlet,
    FormsModule,
    ButtonModule,
    BonusAbertoComponent,
    BonusBotaoComponent,
    GavetaDaContaComponent,
    ConfirmDialogModule,
    DialogModule,
    InputTextModule,
    MenuModule,
    MessageModule,
    SelectModule,
    TabsModule,
    TagModule,
    AjudaComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    PageHeaderComponent,
    ImportarConfiguracoesComponent,
  ],
  providers: [ConfirmationService, BonusNaLinhaService],
  styles: `
    /* Nome sem espaços não pode alargar a página no celular */
    :host ::ng-deep app-page-header h1 {
      overflow-wrap: anywhere;
    }

    /* Toque: px, porque a fonte raiz é de 14 px. O menu vai para o body */
    ::ng-deep .menu-do-jogo .p-menu-item-link {
      min-height: 44px;
    }
  `,
  template: `
    <div class="p-3 md:p-4">
      @if (carregando()) {
        <app-loading-spinner message="Carregando jogo..." />
      } @else if (erroCarga()) {
        <div class="flex flex-column align-items-start gap-3">
          <p-message severity="error">Não foi possível carregar o jogo.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [outlined]="true" (onClick)="carregar()" />
        </div>
      } @else if (!jogo()) {
        <app-empty-state
          icon="pi pi-exclamation-triangle"
          message="Jogo não encontrado"
          description="Ele não existe ou foi excluído."
          actionLabel="Voltar aos jogos"
          (action)="voltarAosJogos()"
        />
      } @else {
        <app-page-header [title]="jogo()!.nome" backRoute="/mestre/jogos" [subtitle]="resumoParticipantes()"
          class="-mx-3 -mt-3 md:-mx-4 md:-mt-4 mb-3">
          @if (!souSoJogador()) {
          <div acoes class="flex gap-2">
            <p-button
              label="Configurar"
              icon="pi pi-cog"
              class="flex-1"
              [fluid]="true"
              (onClick)="abrirConfiguracoesDoJogo()"
            />
            <p-button
              label="Mais"
              icon="pi pi-ellipsis-v"
              severity="secondary"
              [outlined]="true"
              ariaLabel="Mais ações do jogo"
              (onClick)="menuJogo.toggle($event)"
            />
          </div>
          }
        </app-page-header>
        <p-menu #menuJogo [popup]="true" appendTo="body" styleClass="menu-do-jogo" [model]="acoesDoJogo()" />

        @if (souSoJogador()) {
          <div class="flex flex-column align-items-start gap-3">
            <p-message severity="info">Neste jogo você é jogador, não o Mestre.</p-message>
            <p-button label="Ir para a visão de jogador" icon="pi pi-arrow-right" (onClick)="abrirVisaoDeJogador()" />
          </div>
        } @else {
        <!-- No largo, as duas listas de 40rem e o que vai acima delas ficam juntos, sob o título -->
        <div [style.max-width]="tela.duasListas() ? '81rem' : null">
        @if (semJogadorAprovado()) {
          <p-message severity="info" class="block mb-3">
            <div>
              <p class="font-semibold mt-0 mb-2">Próximos passos</p>
              <ol class="m-0 pl-3 line-height-3">
                <li>Confira a configuração do jogo em "Configurar".</li>
                <li>Peça aos jogadores para abrirem Jogos e tocarem em "{{ botaoDeEntrada() }}".</li>
                <li>{{ entraDireto() ? 'Quem entrar aparece aqui.' : 'Aprove os pedidos aqui.' }}</li>
              </ol>
            </div>
          </p-message>
        }

        @if (participantesPendentes().length > 0) {
          <section class="mb-4" aria-label="Pedidos de entrada">
            <h2 class="text-lg font-semibold mt-0 mb-2">Pedidos</h2>
            @for (pedido of participantesPendentes(); track pedido.id) {
              <div class="flex flex-wrap align-items-center gap-2 py-2 border-bottom-1 surface-border">
                <app-foto-usuario class="flex-shrink-0" [nome]="pedido.nomeUsuario" [foto]="pedido.fotoUrl" />
                <div class="flex flex-column flex-1 min-w-0">
                  <span class="font-semibold" style="overflow-wrap: anywhere">{{ nomeDe(pedido) }}</span>
                  <small class="text-color-secondary">Pediu em {{ pedido.dataCriacao | date: 'dd/MM' }}</small>
                </div>
                <p-button
                  label="Aprovar"
                  icon="pi pi-check"
                  [loading]="enviando().has(pedido.id)"
                  [disabled]="enviando().has(pedido.id)"
                  (onClick)="aprovarParticipante(pedido.id)"
                />
                <p-button
                  label="Recusar"
                  severity="danger"
                  [outlined]="true"
                  [disabled]="enviando().has(pedido.id)"
                  (onClick)="rejeitarParticipante(pedido.id)"
                />
              </div>
            }
          </section>
        }

        @if (tela.duasListas()) {
          @if (jogo()!.descricao) {
            <section class="mb-4" aria-labelledby="jogo-sobre">
              <h2 id="jogo-sobre" class="text-lg font-semibold mt-0 mb-2">Sobre</h2>
              <ng-container [ngTemplateOutlet]="sobre" />
            </section>
          }
          <div class="grid">
            <section class="col-6" style="max-width: 40rem" aria-labelledby="jogo-participantes">
              <h2 id="jogo-participantes" class="text-lg font-semibold mt-0 mb-2">Participantes</h2>
              <ng-container [ngTemplateOutlet]="listaParticipantes" />
            </section>
            <section class="col-6" style="max-width: 40rem" aria-labelledby="jogo-fichas">
              <h2 id="jogo-fichas" class="text-lg font-semibold mt-0 mb-2">Fichas</h2>
              <ng-container [ngTemplateOutlet]="listaFichas" />
            </section>
          </div>
        } @else {
          <p-tabs [value]="aba()" [scrollable]="true" (valueChange)="mudarAba($event)">
            <p-tablist>
              <p-tab value="participantes">Participantes</p-tab>
              <p-tab value="fichas">Fichas</p-tab>
              <p-tab value="sobre">Sobre</p-tab>
            </p-tablist>

            <p-tabpanels>
              <p-tabpanel value="participantes"><ng-container [ngTemplateOutlet]="listaParticipantes" /></p-tabpanel>
              <p-tabpanel value="fichas"><ng-container [ngTemplateOutlet]="listaFichas" /></p-tabpanel>
              <p-tabpanel value="sobre"><ng-container [ngTemplateOutlet]="sobre" /></p-tabpanel>
            </p-tabpanels>
          </p-tabs>
        }

        <ng-template #listaParticipantes>
          <div class="flex align-items-center gap-2 mb-2">
            <p-select
              class="flex-1 md:flex-none md:w-15rem"
              ariaLabel="Filtrar participantes por situação"
              [options]="opcoesFiltro"
              [ngModel]="filtroStatus()"
              (ngModelChange)="filtroStatus.set($event)"
              optionLabel="label"
              optionValue="value"
            />
            <app-ajuda chave="jogo.participantes" />
          </div>

          @for (participante of participantesNaLista(); track participante.id) {
            <div class="flex align-items-center gap-2 py-2 border-bottom-1 surface-border">
              <app-foto-usuario class="flex-shrink-0" [nome]="participante.nomeUsuario" [foto]="participante.fotoUrl" />
              <span class="font-semibold flex-1 min-w-0" style="overflow-wrap: anywhere">
                {{ nomeDe(participante) }}
              </span>
              <p-tag
                [value]="getParticipanteStatusLabel(participante.status)"
                [severity]="getParticipanteStatusSeverity(participante.status)"
              />
              @if (acoesDe(participante).length > 0) {
                <p-button
                  label="Ações"
                  icon="pi pi-ellipsis-v"
                  severity="secondary"
                  [text]="true"
                  [ariaLabel]="'Ações de ' + nomeDe(participante)"
                  (onClick)="abrirAcoes($event, participante, menuParticipante)"
                />
              }
            </div>
          } @empty {
            <p class="text-color-secondary">
              @if (filtroStatus() !== 'TODOS') {
                Ninguém nesta situação.
              } @else if (participantesPendentes().length === 0) {
                {{ entraDireto() ? 'Ninguém entrou ainda.' : 'Ninguém pediu para entrar ainda.' }}
                Peça aos jogadores para abrirem Jogos e tocarem em "{{ botaoDeEntrada() }}".
              }
            </p>
          }
          <p-menu #menuParticipante [popup]="true" appendTo="body" styleClass="menu-do-jogo" [model]="acoesDoParticipante()" />
        </ng-template>

        <ng-template #listaFichas>
          <p-button
            label="Ver NPCs deste jogo"
            icon="pi pi-users"
            severity="secondary"
            [outlined]="true"
            styleClass="mb-2"
            (onClick)="abrirNpcs()"
          />
          @for (ficha of fichasDoJogo(); track ficha.id) {
            <div class="border-bottom-1 surface-border">
              <div class="flex align-items-center gap-2">
                <button
                  type="button"
                  class="flex align-items-center gap-2 flex-1 min-w-0 py-3 px-0 bg-transparent border-none cursor-pointer text-left text-color"
                  (click)="verFicha(ficha.id)"
                >
                  <span class="flex flex-column flex-1 min-w-0">
                    <span class="font-semibold" style="overflow-wrap: anywhere">{{ ficha.nome }}</span>
                    @if (ficha.titulo) {
                      <small class="text-color-secondary" style="overflow-wrap: anywhere">{{ ficha.titulo }}</small>
                    }
                    <small class="text-color-secondary">{{ resumoFicha(ficha) }}</small>
                  </span>
                  <i class="pi pi-chevron-right" aria-hidden="true"></i>
                </button>
                <app-bonus-botao [ficha]="ficha" [jogoId]="jogoId()!" />
              </div>
              <div [id]="'painel-bonus-' + ficha.id">
                @if (bonus.abertas().has(ficha.id)) {
                  <div class="py-2">
                    <app-bonus-aberto [ficha]="ficha" [jogoId]="jogoId()!" [resumo]="bonus.resumos()[ficha.id]?.resumo"
                      [falhou]="!!bonus.resumos()[ficha.id]?.falhou" />
                  </div>
                }
              </div>
            </div>
          } @empty {
            <app-empty-state
              icon="pi pi-id-card"
              message="Nenhuma ficha"
              description="As fichas dos jogadores deste jogo aparecem aqui. Os NPCs ficam na tela de NPCs."
            />
          }
        </ng-template>

        <ng-template #sobre>
          <p class="m-0" style="white-space: pre-line; overflow-wrap: anywhere">
            {{ jogo()!.descricao || 'Este jogo não tem descrição. Use "Editar" para escrever uma.' }}
          </p>
        </ng-template>
        </div>
        }
      }
    </div>

    <p-confirmDialog />

    @if (importacaoUsada()) {
      <app-importar-configuracoes [jogo]="importando()" (fechou)="importando.set(null)" />
    }

    @if (bonus.jaAbriu()) {
      <app-gaveta-da-conta [comLigacao]="bonus.comLigacao()" [conta]="bonus.conta()" [dado]="bonus.dado()" [de]="bonus.de()" [daFicha]="bonus.daFicha()" [jogoId]="bonus.jogoId()" (fechar)="bonus.fecharConta()" />
    }

    <p-dialog #janelaDaCopia header="Duplicar jogo" [visible]="copiaAberta()" (visibleChange)="aoMudarCopia($event, janelaDaCopia)"
      [modal]="true" [draggable]="false" [resizable]="false" [closable]="!copiando()" [closeOnEscape]="!copiando()"
      [style]="{ width: '38rem', maxWidth: '95vw' }" (onHide)="aoFecharCopia()">
      <form id="duplicar-jogo" class="flex flex-column gap-3" (ngSubmit)="duplicar()">
        <div class="flex flex-column gap-2">
          <label for="nome-da-copia" class="font-semibold">Nome do novo jogo *</label>
          <input pInputText id="nome-da-copia" name="nomeDaCopia" class="w-full" maxlength="200" autocomplete="off"
            [ngModel]="nomeDaCopia()" (ngModelChange)="nomeDaCopia.set($event)" />
        </div>
        <p class="m-0">
          Vão as configurações: regras, atributos, aptidões, raças, classes, vantagens, itens, moedas,
          condições e dificuldades de NPC.
        </p>
        <p class="m-0 font-semibold">Fichas, NPCs e participantes não vão.</p>
        @if (erroDaCopia()) {
          <p-message severity="error" role="alert">{{ erroDaCopia() }}</p-message>
        }
      </form>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [outlined]="true" [disabled]="copiando()"
          (onClick)="copiaAberta.set(false)" />
        @if (copiaIncerta()) {
          <p-button label="Ir para Meus jogos" (onClick)="irParaMeusJogos()" />
        } @else {
          <p-button label="Duplicar jogo" type="submit" [loading]="copiando()" [disabled]="copiando()"
            (onClick)="duplicar()" />
        }
      </ng-template>
    </p-dialog>
  `
})
export class JogoDetailComponent implements OnInit {
  private readonly partesJogo = inject(PartesJogoService);
  protected readonly tela = inject(TelaCelular);
  jogoFacade = inject(JogoManagementFacadeService); // público para template
  private participanteService = inject(ParticipanteBusinessService);
  private fichaService = inject(FichaBusinessService);
  private jogosStore = inject(JogosStore);
  private currentGameService = inject(CurrentGameService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private confirmationService = inject(ConfirmationService);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  private voltar = inject(VoltarFechaService);
  protected bonus = inject(BonusNaLinhaService);
  private duplicarAoCarregar = false;
  /** Para onde ir quando o diálogo da cópia terminar de fechar */
  private depoisDaCopia: unknown[] | null = null;

  readonly opcoesFiltro: { label: string; value: FiltroStatus }[] = [
    { label: 'Todos', value: 'TODOS' },
    { label: 'Aprovados', value: 'APROVADO' },
    { label: 'Recusados', value: 'REJEITADO' },
    { label: 'Banidos', value: 'BANIDO' },
  ];

  jogoId = signal<number | null>(null);
  aba = signal<Aba>('participantes');
  filtroStatus = signal<FiltroStatus>('TODOS');
  erroCarga = signal(false);
  carregando = signal(false);
  /** Participantes com Aprovar ou Desbanir a caminho */
  enviando = signal<ReadonlySet<number>>(new Set<number>());
  private participanteDoMenu = signal<Participante | null>(null);

  copiaAberta = signal(false);
  nomeDaCopia = signal('');
  copiando = signal(false);
  erroDaCopia = signal('');
  /** O envio ficou sem resposta: o jogo pode existir, e repetir criaria outro */
  copiaIncerta = signal(false);

  jogo = computed(() => {
    const id = this.jogoId();
    if (!id) return null;
    return this.jogoFacade.jogos().find(j => j.id === id) || null;
  });

  isCurrentGame = computed(() => this.currentGameService.currentGameId() === this.jogoId());

  /** Jogo aberto por link em que o usuário não é o Mestre */
  souSoJogador = computed(() => this.jogo()?.meuRole === 'JOGADOR');

  /** O Mestre também é participante na API, mas não é jogador */
  participantes = computed<Participante[]>(() => {
    const id = this.jogoId();
    if (!id) return [];
    return this.jogosStore.getParticipantes(id).filter(p => p.role !== 'MESTRE');
  });

  participantesFiltrados = computed<Participante[]>(() => {
    const todos = this.participantes();
    const filtro = this.filtroStatus();
    if (filtro === 'TODOS') return todos;
    return todos.filter(p => p.status === filtro);
  });

  /** Os pendentes já aparecem em "Pedidos", no topo */
  participantesNaLista = computed(() =>
    this.participantesFiltrados().filter(p => p.status !== 'PENDENTE')
  );

  participantesAprovados = computed(() =>
    this.participantes().filter(p => p.status === 'APROVADO')
  );

  participantesPendentes = computed(() =>
    this.participantes().filter(p => p.status === 'PENDENTE')
  );

  resumoParticipantes = computed(() => {
    const jogadores = this.participantesAprovados().length;
    const pedidos = this.participantesPendentes().length;
    const texto = `${jogadores} ${jogadores === 1 ? 'jogador' : 'jogadores'}`;
    return pedidos ? `${texto} · ${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'}` : texto;
  });

  semJogadorAprovado = computed(() => this.participantesAprovados().length === 0);

  private readonly exportar = exportadorDeConfiguracoes();
  protected readonly importando = signal<{ id: number; nome: string } | null>(null);
  /** A janela só nasce no primeiro uso */
  protected readonly importacaoUsada = signal(false);
  /** "Aprovar quem entra" lido das regras; sem resposta, vale o que veio com o jogo */
  private readonly regraDeEntrada = signal<boolean | undefined>(undefined);
  protected readonly entraDireto = computed(
    () => (this.regraDeEntrada() ?? this.jogo()?.entradaComAprovacao) === false);
  protected readonly botaoDeEntrada = computed(() => (this.entraDireto() ? 'Entrar no jogo' : 'Pedir para entrar'));

  acoesDoJogo = computed<MenuItem[]>(() => [
    ...(this.isCurrentGame()
      ? []
      : [{ label: 'Usar como atual', icon: 'pi pi-compass', command: () => this.definirJogoAtual() }]),
    { label: 'Editar', icon: 'pi pi-pencil', command: () => this.editarJogo() },
    { label: 'Duplicar jogo', icon: 'pi pi-copy', command: () => this.abrirDuplicacao() },
    { label: 'Exportar configurações', icon: 'pi pi-download', command: () => this.exportar(this.jogo()!) },
    { label: 'Importar configurações', icon: 'pi pi-upload', command: () => this.abrirImportacao() },
    { separator: true },
    { label: 'Excluir', icon: 'pi pi-trash', command: () => this.confirmarExclusao() },
  ]);

  acoesDoParticipante = computed<MenuItem[]>(() => {
    const participante = this.participanteDoMenu();
    return participante ? this.acoesDe(participante) : [];
  });

  fichasDoJogo = computed(() => {
    const id = this.jogoId();
    if (!id) return [];
    return this.fichaService.fichas().filter(f => f.jogoId === id);
  });

  constructor() {
    const tempo = inject(TempoRealService);
    toObservable(this.jogoId)
      .pipe(
        switchMap((id) =>
          id ? merge(tempo.doJogo('participantes', id), tempo.fichasDoJogo(id), tempo.doJogo('jogo', id)) : EMPTY,
        ),
        debounceTime(100),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.carregar(true);
        // Linha aberta continua aberta, com os números novos
        this.bonus.abertas().forEach((id) => this.bonus.lerResumo(id));
      });
  }

  ngOnInit() {
    // A tela é reaproveitada quando o endereço troca de jogo (a cópia recém-criada, o "voltar")
    this.route.paramMap.pipe(
      map((p) => Number(p.get('id'))),
      distinctUntilChanged(),
      skip(1),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((novo) => {
      this.bonus.limpar();
      this.regraDeEntrada.set(undefined);
      this.jogoId.set(novo);
      this.aba.set('participantes');
      this.filtroStatus.set('TODOS');
      this.carregar();
    });
    const id = this.route.snapshot.paramMap.get('id');
    const aba = this.route.snapshot.queryParamMap?.get('aba') as Aba | null;
    if (aba && ABAS.includes(aba)) this.aba.set(aba);
    // "Duplicar jogo" de Meus jogos
    this.duplicarAoCarregar = this.route.snapshot.queryParamMap?.get('duplicar') === '1';
    if (id) {
      this.jogoId.set(Number(id));
      this.carregar(false, true);
    }
  }

  carregar(silenciosa = false, reaproveitar = false) {
    const id = this.jogoId();
    if (!id) return;
    if (!silenciosa) {
      this.erroCarga.set(false);
      this.carregando.set(true);
    }
    // Primeiro os jogos: participantes e fichas a API só entrega ao Mestre
    this.jogoFacade.loadJogos({ reaproveitar }).pipe(
      switchMap(() => this.souSoJogador()
        ? of(null)
        : forkJoin([
            this.participanteService.loadParticipantes(id),
            this.fichaService.loadFichas(id),
          ]).pipe(emSilencio(silenciosa))),
      emSilencio(silenciosa),
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => {
        this.erroCarga.set(false);
        // Quem saiu da lista fecha, e a gaveta dele também
        this.bonus.manter(new Set(this.fichasDoJogo().map((f) => f.id)));
        this.lerRegraDeEntrada(id);
        this.duplicarSePedido();
      },
      error: (erro: { status?: number }) => {
        if (!silenciosa || erro.status === 403 || erro.status === 404) this.erroCarga.set(true);
      },
    });
  }

  private lerRegraDeEntrada(id: number): void {
    if (this.souSoJogador()) return;
    this.partesJogo.ler(id).pipe(
      catchError(() => of(undefined)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((regras) => {
      if (id === this.jogoId()) this.regraDeEntrada.set(regras?.entradaComAprovacao);
    });
  }

  private duplicarSePedido(): void {
    if (!this.duplicarAoCarregar || this.souSoJogador() || !this.jogo()) return;
    this.duplicarAoCarregar = false;
    // Limpa o endereço antes de abrir: a janela guarda a própria entrada no "voltar"
    void Promise.resolve(this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { duplicar: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })).then(() => this.abrirDuplicacao());
  }

  private abrirImportacao(): void {
    this.importacaoUsada.set(true);
    this.importando.set(this.jogo());
  }

  mudarAba(valor: string | number | undefined) {
    const aba = valor as Aba;
    if (!ABAS.includes(aba)) return;
    this.aba.set(aba);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { aba },
      replaceUrl: true,
    });
  }

  voltarAosJogos() {
    this.router.navigate(['/mestre/jogos']);
  }

  nomeDe(participante: Participante): string {
    return participante.nomeUsuario || 'Jogador #' + participante.usuarioId;
  }

  acoesDe(participante: Participante): MenuItem[] {
    switch (participante.status) {
      case 'APROVADO':
        return [
          { label: 'Banir', icon: 'pi pi-ban', command: () => this.banirParticipante(participante.id) },
          { label: 'Remover', icon: 'pi pi-trash', command: () => this.removerParticipante(participante.id) },
        ];
      case 'BANIDO':
        return [
          {
            label: 'Desbanir',
            icon: 'pi pi-check-circle',
            disabled: this.enviando().has(participante.id),
            command: () => this.desbanirParticipante(participante.id),
          },
        ];
      default:
        return [];
    }
  }

  abrirAcoes(evento: Event, participante: Participante, menu: { toggle: (e: Event) => void }) {
    this.participanteDoMenu.set(participante);
    menu.toggle(evento);
  }

  resumoFicha(ficha: Ficha): string {
    const jogador = this.participantes().find(p => p.usuarioId === ficha.jogadorId);
    const dono = ficha.isNpc ? 'NPC' : (jogador ? this.nomeDe(jogador) : null);
    return [dono, `Nível ${ficha.nivel}`].filter(Boolean).join(' · ');
  }

  abrirVisaoDeJogador() {
    this.router.navigate(['/jogador/jogos']);
  }

  abrirNpcs() {
    const jogoId = this.jogoId();
    if (!jogoId) return;
    this.currentGameService.selectGame(jogoId);
    this.router.navigate(['/mestre/npcs']);
  }

  editarJogo() {
    this.router.navigate(['/mestre/jogos', this.jogoId(), 'edit']);
  }

  definirJogoAtual() {
    const jogoId = this.jogoId();
    if (!jogoId) {
      return;
    }

    this.currentGameService.selectGame(jogoId);
    this.toastService.success('Agora você está gerenciando este jogo');
  }

  abrirConfiguracoesDoJogo() {
    const jogoId = this.jogoId();
    if (!jogoId) {
      return;
    }

    this.currentGameService.selectGame(jogoId);
    this.router.navigate(['/mestre/config']);
  }

  abrirDuplicacao() {
    const sufixo = ' (cópia)';
    this.nomeDaCopia.set((this.jogo()?.nome ?? '').slice(0, 200 - sufixo.length) + sufixo);
    this.erroDaCopia.set('');
    this.copiaIncerta.set(false);
    this.copiaAberta.set(true);
  }

  /** O p-dialog liga o Esc só ao abrir, não relê o closeOnEscape e fecha por conta própria: desfaz */
  protected aoMudarCopia(visivel: boolean, janela: Dialog): void {
    if (!visivel && this.copiando()) janela.visible = true;
    else this.copiaAberta.set(visivel);
  }

  duplicar() {
    if (this.copiando() || this.copiaIncerta()) return;
    const novoNome = this.nomeDaCopia().trim();
    if (novoNome.length < 3) {
      this.erroDaCopia.set('O nome precisa ter pelo menos 3 letras.');
      return;
    }
    this.erroDaCopia.set('');
    this.copiando.set(true);
    this.jogoFacade.duplicarJogo(this.jogoId()!, { novoNome }).pipe(
      finalize(() => this.copiando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (novo) => {
        this.depoisDaCopia = ['/mestre/jogos', novo.jogoId];
        this.copiaAberta.set(false);
        this.toastService.success('Jogo duplicado');
      },
      error: (erro: HttpErrorResponse) => this.falhaNaCopia(erro),
    });
  }

  private falhaNaCopia(erro: HttpErrorResponse) {
    // 503 com Retry-After: o pedido nem chegou ao servidor
    const semResposta = (erro.status === 0 || servidorFora(erro.status))
      && !(erro.status === 503 && erro.headers.has('retry-after'));
    this.copiaIncerta.set(semResposta);
    const campos = Object.values((erro.error?.errors ?? {}) as Record<string, string>).join('; ');
    this.erroDaCopia.set(semResposta
      ? 'Sem resposta do servidor. O jogo pode ter sido criado: confira em "Meus jogos" antes de repetir.'
      : campos || erro.error?.message || 'Não foi possível duplicar o jogo. Tente de novo.');
  }

  irParaMeusJogos() {
    // Se a cópia existe, o seletor do topo já a mostra
    this.jogoFacade.recarregar().subscribe();
    this.depoisDaCopia = ['/mestre/jogos'];
    this.copiaAberta.set(false);
  }

  /** O fechamento devolve a entrada do "voltar": navegar antes disso é cancelado por ela */
  aoFecharCopia() {
    const destino = this.depoisDaCopia;
    this.depoisDaCopia = null;
    if (destino) this.voltar.depois(() => this.router.navigate(destino));
  }

  confirmarExclusao() {
    this.confirmationService.confirm({
      header: 'Excluir jogo',
      message: `Excluir o jogo "${this.jogo()?.nome}"? Os jogadores perdem o acesso, e as fichas, NPCs e configurações dele deixam de aparecer. Não dá para desfazer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      // Os erros (inclusive o 409) aparecem pelo interceptor
      accept: () => {
        this.jogoFacade.deleteJogo(this.jogoId()!).pipe(
          takeUntilDestroyed(this.destroyRef)
        ).subscribe({
          next: () => {
            this.toastService.success('Jogo excluído');
            this.router.navigate(['/mestre/jogos']);
          },
          error: () => undefined,
        });
      }
    });
  }

  aprovarParticipante(participanteId: number) {
    this.enviar(
      participanteId,
      () => this.participanteService.aprovarParticipante(this.jogoId()!, participanteId),
      'Participante aprovado',
    );
  }

  rejeitarParticipante(participanteId: number) {
    this.confirmarSobre(participanteId, {
      header: 'Recusar pedido',
      message: (nome) => `Recusar o pedido de ${nome}?`,
      acao: 'Recusar',
      executar: () => this.participanteService.rejeitarParticipante(this.jogoId()!, participanteId),
      sucesso: 'Pedido recusado',
    });
  }

  removerParticipante(participanteId: number) {
    // Lido na hora: a chave pode ter mudado nas configurações
    this.partesJogo.ler(this.jogoId()!).pipe(
      map((regras) => regras.entradaComAprovacao),
      catchError(() => of(undefined)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((comAprovacao) => this.confirmarSobre(participanteId, {
      header: 'Remover do jogo',
      message: (nome) => comAprovacao === false
        ? `Remover ${nome} do jogo? Esta pessoa pode entrar de novo. Para impedir, use Banir.`
        : `Remover ${nome} do jogo? Pode pedir para entrar de novo.`,
      acao: 'Remover',
      executar: () => this.participanteService.removerParticipante(this.jogoId()!, participanteId),
      sucesso: 'Participante removido',
    }));
  }

  banirParticipante(participanteId: number) {
    this.confirmarSobre(participanteId, {
      header: 'Banir do jogo',
      message: (nome) => `Banir ${nome}? Não poderá pedir de novo até ser desbanido.`,
      acao: 'Banir',
      executar: () => this.participanteService.banirParticipante(this.jogoId()!, participanteId),
      sucesso: 'Participante banido do jogo',
    });
  }

  desbanirParticipante(participanteId: number) {
    this.enviar(
      participanteId,
      () => this.participanteService.desbanirParticipante(this.jogoId()!, participanteId),
      'Participante desbanido',
    );
  }

  private enviar(participanteId: number, pedido: () => Observable<unknown>, sucesso: string) {
    if (this.enviando().has(participanteId)) return;
    this.enviando.update(ids => new Set(ids).add(participanteId));
    pedido().pipe(
      finalize(() => this.enviando.update(ids => new Set([...ids].filter(i => i !== participanteId)))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => this.toastService.success(sucesso),
      // O aviso vem do interceptor
      error: () => undefined,
    });
  }

  private confirmarSobre(
    participanteId: number,
    pedido: {
      header: string;
      message: (nome: string) => string;
      acao: string;
      executar: () => Observable<unknown>;
      sucesso: string;
    },
  ) {
    const participante = this.participantes().find(p => p.id === participanteId);
    this.confirmationService.confirm({
      header: pedido.header,
      message: pedido.message(participante ? this.nomeDe(participante) : 'este participante'),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: pedido.acao,
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        pedido.executar().pipe(
          takeUntilDestroyed(this.destroyRef)
        ).subscribe({
          next: () => this.toastService.success(pedido.sucesso),
          error: () => undefined,
        });
      }
    });
  }

  verFicha(fichaId: number) {
    this.router.navigate(['/mestre/fichas', fichaId]);
  }

  getParticipanteStatusLabel(status: ParticipanteStatus): string {
    const labels: Record<ParticipanteStatus, string> = {
      PENDENTE: 'Pendente',
      APROVADO: 'Aprovado',
      REJEITADO: 'Recusado',
      BANIDO: 'Banido'
    };
    return labels[status] ?? status;
  }

  getParticipanteStatusSeverity(status: ParticipanteStatus): 'success' | 'warn' | 'danger' | 'secondary' {
    const severities: Record<ParticipanteStatus, 'success' | 'warn' | 'danger' | 'secondary'> = {
      PENDENTE: 'warn',
      APROVADO: 'success',
      REJEITADO: 'danger',
      BANIDO: 'danger'
    };
    return severities[status] ?? 'secondary';
  }
}
