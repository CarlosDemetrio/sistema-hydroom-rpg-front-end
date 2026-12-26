import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { debounceTime } from 'rxjs';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { merge } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterRenderEffect,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { JogoResumo } from '@core/models/jogo.model';
import { StatusParticipante } from '@core/models/participante.model';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '../../../../shared/ajuda';
import { JogoPublico, JogosPublicosService } from './jogos-publicos.service';

/** Com mais jogos abertos que isto, aparece a busca. */
const MINIMO_PARA_BUSCA = 8;
import { FaixaComponent } from '../../../../shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

@Component({
  selector: 'app-jogos-disponiveis',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FaixaComponent, 
    AjudaComponent,
    ButtonModule,
    ConfirmDialogModule,
    InputTextModule,
    MessageModule,
    NgTemplateOutlet,
    SkeletonModule,
    TagModule,
  ],
  providers: [ConfirmationService],
  host: {
    // Quem espera a aprovação volta ao aplicativo e já vê a resposta
    '(window:focus)': 'carregar()',
    '(window:online)': 'online.set(true); carregar()',
    '(window:offline)': 'online.set(false)',
  },
  styles: `
    .linha {
      min-height: 56px;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .nome {
      overflow-wrap: anywhere;
    }

    .apoio {
      color: var(--p-text-muted-color);
    }
  `,
  template: `
    <div class="p-3 md:p-4">
      <app-faixa class="block -mx-3 -mt-3 md:-mx-4 md:-mt-4 mb-3">
        <div titulo class="flex align-items-center gap-1">
          <h1>Jogos</h1>
          <app-ajuda chave="jogador.jogos" />
        </div>
        <p-button
          canto
          icon="pi pi-refresh"
          ariaLabel="Atualizar"
          severity="secondary"
          [rounded]="true"
          [text]="true"
          [style]="{ 'min-width': '44px', 'min-height': '44px' }"
          [loading]="atualizando()"
          [disabled]="!online()"
          (onClick)="carregar()"
        />
      </app-faixa>

      @if (!online()) {
        <p class="apoio mt-0" role="status"><i class="pi pi-wifi mr-2" aria-hidden="true"></i>Sem conexão</p>
      }

      @if (avisoDePerda(); as aviso) {
        <p-message severity="warn" icon="pi pi-exclamation-triangle" role="alert" class="block mb-3">{{ aviso }}</p-message>
      }

      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (item of [1, 2, 3]; track item) {
            <p-skeleton height="4.5rem" />
          }
        </div>
      } @else if (erro()) {
        <div class="flex flex-column align-items-center text-center gap-3 py-5">
          <p class="m-0">Não foi possível carregar os jogos.</p>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [style]="toque" (onClick)="carregar()" />
        </div>
      } @else {
        @if (naoAtualizou()) {
          <div role="alert" class="flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <span>Não foi possível atualizar os jogos.</span>
            <p-button label="Tentar novamente" [style]="toque" [outlined]="true" (onClick)="carregar()" />
          </div>
        }
        <div class="grid">
          <section class="col-12 lg:col-6" aria-labelledby="meus-jogos">
            <h2 id="meus-jogos" class="text-sm font-semibold uppercase apoio m-0">Meus jogos</h2>

            @if (jogos().length === 0) {
              <p>Você ainda não participa de nenhum jogo.</p>
            }

            <ul class="list-none p-0 m-0">
              @for (jogo of jogos(); track jogo.id) {
                <li class="linha flex flex-column gap-2 py-3" tabindex="-1" [id]="'meu-jogo-' + jogo.id">
                  <div class="flex align-items-start justify-content-between flex-wrap gap-2">
                    <div class="flex-1 min-w-0">
                      <h3 class="nome text-lg font-semibold line-height-2 m-0">{{ jogo.nome }}</h3>
                      <p class="apoio text-sm mt-1 mb-0">{{ resumo(jogo.id, jogo.totalParticipantes) }}</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      @if (!jogo.ativo) {
                        <p-tag severity="secondary" value="Inativo" />
                      }
                      @if (jogo.meuRole === 'MESTRE') {
                        <p-tag severity="info" icon="pi pi-crown" value="Mestre" />
                      }
                      @if (jogandoAqui(jogo)) {
                        <p-tag severity="success" icon="pi pi-check" value="Jogando aqui" />
                      }
                    </div>
                  </div>

                  @if (jogo.meuRole === 'MESTRE') {
                    <div class="flex flex-column sm:flex-row justify-content-end gap-2">
                      <p-button
                        label="Gerenciar"
                        icon="pi pi-cog"
                        class="block"
                        [style]="toque"
                        [outlined]="true"
                        [fluid]="true"
                        (onClick)="irParaJogo(jogo)"
                      />
                    </div>
                  } @else if (falhou(jogo.id)) {
                    <div class="flex flex-column sm:flex-row sm:align-items-center justify-content-between gap-2">
                      <span class="apoio">Não deu para ver sua situação.</span>
                      <p-button
                        label="Tentar de novo"
                        [style]="toque"
                        class="block"
                        [outlined]="true"
                        [fluid]="true"
                        (onClick)="consultarStatus(jogo.id)"
                      />
                    </div>
                  } @else {
                    @switch (statusDe(jogo.id)) {
                      @case (undefined) {
                        <p-skeleton height="2.75rem" />
                      }
                      @case ('APROVADO') {
                        @if (jogo.ativo) {
                          <div class="flex flex-column sm:flex-row justify-content-end gap-2">
                            <p-button
                              label="Entrar"
                              icon="pi pi-play"
                              class="block"
                              [style]="toque"
                              [fluid]="true"
                              (onClick)="selecionarJogo(jogo)"
                            />
                          </div>
                        }
                      }
                      @case ('PENDENTE') {
                        <ng-container *ngTemplateOutlet="aguardando; context: { id: jogo.id, direta: entradaDireta(jogo), ativo: jogo.ativo }" />
                      }
                      @case ('BANIDO') {
                        <div class="flex flex-column align-items-start gap-2">
                          <p-tag severity="danger" icon="pi pi-ban" value="Banido" />
                          <span class="apoio">O Mestre não permite mais sua entrada.</span>
                        </div>
                      }
                      @default {
                        <div class="flex flex-column sm:flex-row sm:align-items-center justify-content-between gap-2">
                          <div>
                            @if (statusDe(jogo.id) === 'REJEITADO') {
                              <p-tag severity="danger" icon="pi pi-times" value="Pedido recusado" />
                              @if (!entradaDireta(jogo)) {
                                <p class="apoio text-sm mt-1 mb-0">Fale com o Mestre e peça de novo.</p>
                              }
                            } @else {
                              <p-tag severity="secondary" value="Sem participação" />
                            }
                          </div>
                          @if (jogo.ativo) {
                            <p-button
                              [label]="entradaDireta(jogo) ? 'Entrar no jogo' : statusDe(jogo.id) === 'REJEITADO' ? 'Pedir de novo' : 'Pedir para entrar'"
                              [icon]="entradaDireta(jogo) ? 'pi pi-play' : 'pi pi-send'"
                              class="block"
                              [style]="toque"
                              [fluid]="true"
                              [loading]="solicitando().has(jogo.id)"
                              [disabled]="!online()"
                              (onClick)="solicitarEntrada(jogo.id)"
                            />
                          }
                        </div>
                      }
                    }
                  }
                </li>
              }
            </ul>
          </section>

          <section class="col-12 lg:col-6" aria-labelledby="jogos-abertos">
            <h2 id="jogos-abertos" class="text-sm font-semibold uppercase apoio m-0">Jogos abertos</h2>

            @if (erroAbertos()) {
              <div class="flex flex-column align-items-start gap-2 py-3">
                <span>Não foi possível carregar os jogos abertos.</span>
                <p-button label="Tentar novamente" [style]="toque" [outlined]="true" (onClick)="carregar()" />
              </div>
            } @else {
              @if (disponiveis().length > minimoParaBusca || busca()) {
                <input
                  pInputText
                  type="search"
                  class="w-full mt-2"
                  aria-label="Buscar jogo"
                  placeholder="Buscar jogo"
                  [value]="busca()"
                  (input)="buscar($event)"
                />
              }

              @if (disponiveis().length === 0) {
                <p>
                  {{ temPendente() ? 'Não há outros jogos abertos.' : 'Nenhum jogo aberto. Peça ao Mestre para criar um.' }}
                </p>
              } @else if (abertosFiltrados().length === 0) {
                <p>Nenhum jogo com esse nome.</p>
              }

              <ul class="list-none p-0 m-0">
                @for (jogo of abertosFiltrados(); track jogo.id) {
                  <li class="linha flex flex-column gap-2 py-3">
                    <div>
                      <h3 class="nome text-lg font-semibold line-height-2 m-0">{{ jogo.nome }}</h3>
                      <p class="apoio text-sm mt-1 mb-0">{{ resumo(jogo.id, jogo.totalJogadores) }}</p>
                      @if (jogo.descricao) {
                        <p class="nome text-sm mt-1 mb-0">{{ jogo.descricao }}</p>
                      }
                    </div>
                    @if (statusDe(jogo.id) === 'PENDENTE') {
                      <ng-container *ngTemplateOutlet="aguardando; context: { id: jogo.id, direta: entradaDireta(jogo), ativo: true }" />
                    } @else {
                      <div class="flex flex-column sm:flex-row justify-content-end gap-2">
                        <p-button
                          [label]="entradaDireta(jogo) ? 'Entrar no jogo' : 'Pedir para entrar'"
                          [icon]="entradaDireta(jogo) ? 'pi pi-play' : 'pi pi-send'"
                          class="block"
                          [style]="toque"
                          [fluid]="true"
                          [loading]="solicitando().has(jogo.id)"
                          [disabled]="!online()"
                          (onClick)="solicitarEntrada(jogo.id)"
                        />
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      }
    </div>

    <ng-template #aguardando let-id="id" let-direta="direta" let-ativo="ativo">
      <div class="flex flex-column sm:flex-row sm:align-items-center justify-content-between gap-2">
        @if (!direta || !ativo) {
          <div role="status">
            <p-tag severity="warn" icon="pi pi-clock" value="Aguardando o Mestre" />
            <p class="apoio text-sm mt-1 mb-0">Quando o Mestre aprovar, o botão Entrar aparece aqui.</p>
          </div>
        }
        <p-button
          label="Cancelar pedido"
          class="block"
          [style]="toque"
          severity="secondary"
          [outlined]="true"
          [fluid]="true"
          [disabled]="!online()"
          (onClick)="confirmarCancelamento(id)"
        />
        @if (direta && ativo) {
          <p-button
            label="Entrar no jogo"
            icon="pi pi-play"
            class="block"
            [style]="toque"
            [fluid]="true"
            [loading]="solicitando().has(id)"
            [disabled]="!online()"
            (onClick)="solicitarEntrada(id)"
          />
        }
      </div>
    </ng-template>

    <p-confirmDialog [style]="{ width: '30rem' }" [breakpoints]="{ '768px': '95vw' }" />
  `,
})
export class JogosDisponiveisComponent implements OnInit {
  /** Alvo de toque de 44 px */
  protected readonly toque = { 'min-height': '2.75rem' };
  private jogosApi = inject(JogosApiService);
  private jogoService = inject(JogoBusinessService);
  private publicosApi = inject(JogosPublicosService);
  private participanteService = inject(ParticipanteBusinessService);
  private contextService = inject(ContextService);
  private currentGameService = inject(CurrentGameService);
  private confirmationService = inject(ConfirmationService);
  private toastService = inject(ToastService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly minimoParaBusca = MINIMO_PARA_BUSCA;

  protected jogos = signal<JogoResumo[]>([]);
  protected abertos = signal<JogoPublico[]>([]);
  protected carregando = signal(true);
  protected atualizando = signal(false);
  protected erro = signal(false);
  /** O toque em "Atualizar" falhou: a lista continua, com o caminho para tentar de novo */
  protected naoAtualizou = signal(false);
  protected erroAbertos = signal(false);
  protected busca = signal('');
  protected online = signal(navigator.onLine);
  protected solicitando = signal<ReadonlySet<number>>(new Set());
  /** Jogo recém-pedido, à espera de aparecer em Meus jogos. */
  private irPara = signal<number | null>(null);

  /** Sem a chave, ainda consultando; `null`, sem participação. */
  private statusPorJogo = signal<ReadonlyMap<number, StatusParticipante | null>>(new Map());
  private falhas = signal<ReadonlySet<number>>(new Set());
  /** Só a lista de jogos abertos traz o nome do Mestre: guardado para quando o jogo muda de bloco. */
  private mestres = new Map<number, string>();
  private carga?: Subscription;
  private consultas = new Map<number, Subscription>();
  private carregado = false;

  /** Se a lista de abertos ficou velha, o jogo que já é meu não aparece duas vezes. */
  protected disponiveis = computed(() => {
    const meus = new Set(this.jogos().map((j) => j.id));
    return this.abertos().filter((j) => !meus.has(j.id));
  });

  protected abertosFiltrados = computed(() => {
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    return this.disponiveis().filter((j) => j.nome.toLocaleLowerCase('pt-BR').includes(termo));
  });

  /** Só quando a participação é que mudou: jogo apenas desativado não é perda de acesso */
  protected avisoDePerda = computed(() => {
    const id = this.currentGameService.jogoPerdido();
    if (id === null || this.carregando() || this.erro()) return null;
    const meu = this.jogos().find((j) => j.id === id);
    const status = this.statusDe(id);
    if (meu && (meu.meuRole === 'MESTRE' || status === undefined || status === 'APROVADO')) return null;
    const nome = meu?.nome ?? this.abertos().find((j) => j.id === id)?.nome ?? 'o jogo que estava aberto';
    if (status === 'PENDENTE') {
      // O pedido ficou de antes de o jogo abrir a porta: o cartão já oferece entrar
      return meu?.ativo && this.entradaDireta(meu)
        ? `Você ainda não entrou em ${nome}. Toque em "Entrar no jogo".`
        : `Sua entrada em ${nome} está aguardando o Mestre.`;
    }
    const em = meu || this.abertos().some((j) => j.id === id) ? `de ${nome}` : 'do jogo que estava aberto';
    const motivo = status === 'BANIDO' ? ' O Mestre não permite mais sua entrada.' : '';
    return `Você não participa mais ${em}.${motivo}`;
  });

  protected temPendente = computed(() => this.jogos().some((j) => this.statusDe(j.id) === 'PENDENTE'));

  constructor() {
    // A explicação vale para esta visita
    this.destroyRef.onDestroy(() => this.currentGameService.jogoPerdido?.set(null));
    const tempo = inject(TempoRealService);
    merge(tempo.doJogo('participantes'), tempo.doJogo('jogo'))
      .pipe(debounceTime(100), takeUntilDestroyed())
      .subscribe(() => this.carregar(true));
    // O cartão do pedido muda de bloco: leva a pessoa até ele assim que aparece
    afterRenderEffect(() => {
      const id = this.irPara();
      this.jogos();
      if (id === null) return;
      const cartao = this.host.nativeElement.querySelector<HTMLElement>(`#meu-jogo-${id}`);
      if (!cartao) return;
      this.irPara.set(null);
      const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      cartao.scrollIntoView({ behavior: parado ? 'auto' : 'smooth', block: 'center' });
      cartao.focus({ preventScroll: true });
    });
  }

  ngOnInit(): void {
    this.carregar(false, true);
  }

  /** Depois da primeira carga, relê sem esconder a tela; se falhar, fica o que estava. */
  protected carregar(calada = false, reaproveitar = false): void {
    this.carga?.unsubscribe();
    if (!this.carregado) this.carregando.set(true);
    this.erro.set(false);
    this.naoAtualizou.set(false);
    this.atualizando.set(true);

    this.carga = forkJoin([
      reaproveitar ? this.jogoService.loadJogos({ reaproveitar }) : this.jogosApi.listJogos(),
      this.publicosApi.listar().pipe(catchError(() => of(null))),
    ])
      .pipe(emSilencio(calada), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([jogos, abertos]) => {
          this.carregado = true;
          this.carregando.set(false);
          this.atualizando.set(false);
          this.jogos.set(jogos);
          this.erroAbertos.set(abertos === null && this.abertos().length === 0);
          if (abertos) this.guardarAbertos(abertos);
          jogos.filter((j) => j.meuRole === 'JOGADOR').forEach((j) => this.consultarStatus(j.id));
        },
        error: () => {
          this.carregando.set(false);
          this.atualizando.set(false);
          this.erro.set(!this.carregado);
          this.naoAtualizou.set(this.carregado && !calada);
          this.irPara.set(null);
        },
      });
  }

  protected consultarStatus(jogoId: number): void {
    this.cancelarConsulta(jogoId);
    this.marcarFalha(jogoId, false);
    this.consultas.set(
      jogoId,
      this.participanteService
        .meuStatus(jogoId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (participante) => this.definirStatus(jogoId, participante?.status ?? null),
          error: () => this.marcarFalha(jogoId, true),
        }),
    );
  }

  protected statusDe(jogoId: number): StatusParticipante | null | undefined {
    return this.statusPorJogo().get(jogoId);
  }

  protected falhou(jogoId: number): boolean {
    return this.falhas().has(jogoId);
  }

  protected jogandoAqui(jogo: JogoResumo): boolean {
    return (
      this.currentGameService.currentGameId() === jogo.id && this.statusDe(jogo.id) === 'APROVADO'
    );
  }

  protected resumo(jogoId: number, jogadores: number): string {
    const mestre = this.mestres.get(jogoId);
    const total = `${jogadores} ${jogadores === 1 ? 'jogador' : 'jogadores'}`;
    return mestre ? `Mestre ${mestre} · ${total}` : total;
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  /** Só com o `false` do servidor: sem o campo, é o pedido de sempre. */
  protected entradaDireta(jogo: { entradaComAprovacao?: boolean }): boolean {
    return jogo.entradaComAprovacao === false;
  }

  protected solicitarEntrada(jogoId: number): void {
    if (this.solicitando().has(jogoId)) return;
    this.marcarSolicitando(jogoId, true);
    this.participanteService
      .solicitarParticipacao(jogoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // Quem decide é a resposta, não a chave que a tela leu antes
        next: (participante) => {
          if (participante?.status === 'APROVADO') {
            this.entrar(jogoId);
            return;
          }
          this.marcarSolicitando(jogoId, false);
          const mestre = this.mestres.get(jogoId);
          const para = mestre ? `ao Mestre ${mestre}` : 'ao Mestre';
          this.toastService.success(`Pedido enviado ${para}.`, undefined, undefined, 'rodape');
          this.busca.set('');
          this.irPara.set(jogoId);
          this.relerDepoisDaAcao(jogoId, 'PENDENTE');
        },
        // O aviso do erro sai pelo interceptor; a tela estava velha, então relê
        error: () => {
          this.marcarSolicitando(jogoId, false);
          this.relerDepoisDaAcao(jogoId);
        },
      });
  }

  /** Os jogos da pessoa e o seletor do cabeçalho primeiro: sem eles o guard não deixa abrir. */
  private entrar(jogoId: number): void {
    this.jogoService
      .recarregar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.marcarSolicitando(jogoId, false);
        const opcao = this.contextService.contextOptions().find((o) => o.key === `${jogoId}-JOGADOR`);
        if (opcao) this.contextService.selecionar(opcao);
        else this.currentGameService.selectGame(jogoId);
        this.router.navigate(['/jogador/fichas']);
      });
  }

  protected confirmarCancelamento(jogoId: number): void {
    this.confirmationService.confirm({
      header: 'Cancelar pedido',
      message: 'O Mestre deixa de ver o seu pedido. Você pode pedir de novo depois.',
      acceptLabel: 'Sim, cancelar',
      rejectLabel: 'Voltar',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => this.cancelarSolicitacao(jogoId),
    });
  }

  protected selecionarJogo(jogo: JogoResumo): void {
    this.currentGameService.selectGame(jogo.id);
    this.toastService.success(`Jogo "${jogo.nome}" selecionado!`);
    this.router.navigate(['/jogador/fichas']);
  }

  protected irParaJogo(jogo: JogoResumo): void {
    this.router.navigate(['/mestre/jogos', jogo.id]);
  }

  private cancelarSolicitacao(jogoId: number): void {
    this.participanteService
      .cancelarSolicitacao(jogoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success('Pedido cancelado.');
          this.relerDepoisDaAcao(jogoId, null);
        },
        error: () => this.relerDepoisDaAcao(jogoId),
      });
  }

  /** O que foi lido antes da ação não vale mais: cancela, mostra o novo estado e relê. */
  private relerDepoisDaAcao(jogoId: number, status?: StatusParticipante | null): void {
    this.cancelarConsulta(jogoId);
    if (status !== undefined) this.definirStatus(jogoId, status);
    this.carregar();
  }

  private cancelarConsulta(jogoId: number): void {
    this.consultas.get(jogoId)?.unsubscribe();
  }

  private marcarSolicitando(jogoId: number, solicitando: boolean): void {
    this.solicitando.update((atual) => {
      const novo = new Set(atual);
      if (solicitando) novo.add(jogoId);
      else novo.delete(jogoId);
      return novo;
    });
  }

  private guardarAbertos(abertos: JogoPublico[]): void {
    abertos.forEach((j) => {
      if (j.nomeMestre) this.mestres.set(j.id, j.nomeMestre);
    });
    // Jogo que voltou a ser aberto não carrega a situação antiga
    this.statusPorJogo.update((mapa) => {
      const novo = new Map(mapa);
      abertos.forEach((j) => novo.delete(j.id));
      return novo;
    });
    this.abertos.set(abertos);
  }

  private definirStatus(jogoId: number, status: StatusParticipante | null): void {
    this.statusPorJogo.update((mapa) => new Map(mapa).set(jogoId, status));
  }

  private marcarFalha(jogoId: number, falhou: boolean): void {
    this.falhas.update((atual) => {
      const novo = new Set(atual);
      if (falhou) novo.add(jogoId);
      else novo.delete(jogoId);
      return novo;
    });
  }
}
