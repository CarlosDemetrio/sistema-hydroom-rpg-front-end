import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, distinctUntilChanged, finalize, map } from 'rxjs';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { PropostaIa } from '@core/models/proposta-ia.model';
import { PropostasIaApiService } from '@core/services/api/propostas-ia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { GrupoDeMudancas, agrupar, frase, umTipo } from './comparar-proposta';
import { FORMATO_DATA } from './situacao-proposta';

/** Até aqui os grupos já nascem abertos; acima, os títulos com a contagem servem de resumo. */
const ABERTOS_ATE = 10;

/**
 * O Mestre abre o link que a IA deu, confere e decide. Os números e o antes e depois são do servidor;
 * o que a IA escreveu vem por último e só como texto.
 */
@Component({
  selector: 'app-proposta-ia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, NgTemplateOutlet, FormsModule, RouterLink, AccordionModule, ButtonModule, CheckboxModule, MessageModule, SkeletonModule,
    TagModule, BarraAcoesComponent, EmptyStateComponent, FaixaComponent,
  ],
  template: `
    <app-faixa>
      <div titulo>
        <h1>Proposta da IA</h1>
        @if (proposta(); as p) { <p class="resumo" style="overflow-wrap: anywhere">{{ p.jogoNome }}</p> }
      </div>
      @if (historicoDaqui()) {
        <p-button acoes label="Histórico" icon="pi pi-history" severity="secondary" [outlined]="true"
          [style]="{ minHeight: '44px' }" (onClick)="abrirHistorico()" />
      }
    </app-faixa>

    <div class="p-3 md:p-4">
      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando a proposta">
          <p-skeleton height="2rem" width="70%" />
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="5rem" /> }
        </div>
      } @else if (semAcesso()) {
        <app-empty-state icon="pi pi-lock" message="Você não tem acesso a esta proposta"
          description="Ela não existe mais ou é de um jogo em que você não é Mestre."
          actionLabel="Ir ao início" (action)="irAoInicio()" />
      } @else if (falhouCarga()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar a proposta"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (proposta(); as p) {
        <div class="flex flex-column gap-3 mb-4">
          <h2 class="text-2xl font-semibold m-0">{{ frase() }}</h2>

          <div aria-live="polite" class="flex flex-column gap-3">
            @if (recusa()) {
              <p-message severity="error" icon="pi pi-times-circle">{{ recusa() }}</p-message>
            } @else {
              @switch (p.status) {
                @case ('APLICADA') {
                  <p-message severity="success" icon="pi pi-check-circle">
                    Aplicada{{ p.aplicadaPor ? ' por ' + p.aplicadaPor : '' }} em {{ p.aplicadaEm | date: formatoData }}.
                  </p-message>
                }
                @case ('DESFEITA') {
                  <p-message severity="secondary" icon="pi pi-undo">Esta proposta foi aplicada e depois desfeita.</p-message>
                }
                @case ('RECUSADA') {
                  <p-message severity="secondary" icon="pi pi-ban">Esta proposta foi recusada. Nada mudou no jogo.</p-message>
                }
                @case ('EXPIRADA') {
                  <p-message severity="warn" icon="pi pi-clock">
                    Esta proposta venceu em {{ p.expiraEm | date: formatoData }}. {{ pedirOutra() }}
                  </p-message>
                }
                @case ('FALHOU') {
                  <p-message severity="warn" icon="pi pi-exclamation-triangle">
                    O jogo mudou depois da prévia. {{ pedirOutra() }}
                  </p-message>
                }
              }
            }
            @if (erro()) { <p-message severity="error" icon="pi pi-times-circle">{{ erro() }}</p-message> }
            @if (decidivel() && p.pessoasConectadas > 0) {
              <p-message severity="warn" icon="pi pi-users">
                {{ p.pessoasConectadas === 1 ? '1 pessoa está' : p.pessoasConectadas + ' pessoas estão' }} com o jogo aberto agora
              </p-message>
            }
          </div>
        </div>

        <div class="grid">
          @if (grupos().length) {
            <section class="col-12 lg:col-8" aria-label="O que muda">
              <p-accordion [multiple]="true" [value]="abertos()">
                @for (grupo of grupos(); track grupo.tipo) {
                  <p-accordion-panel [value]="grupo.tipo">
                    <p-accordion-header>
                      <span class="flex flex-wrap align-items-baseline gap-2">
                        <span class="text-xl font-semibold">{{ grupo.titulo }}</span>
                        <span class="text-sm text-color-secondary">{{ contagem(grupo) }}</span>
                      </span>
                    </p-accordion-header>
                    <p-accordion-content>
                      <ul class="list-none p-0 m-0">
                        @for (mudanca of grupo.mudancas; track $index; let ultima = $last) {
                          <li class="py-3" [class.border-bottom-1]="!ultima" [class.surface-border]="!ultima">
                            <div class="flex align-items-center gap-2 mb-2">
                              <h3 class="text-xl font-semibold m-0 min-w-0 text-color" style="overflow-wrap: anywhere">{{ mudanca.nome }}</h3>
                              @if (mudanca.novo) { <p-tag [value]="grupo.feminino ? 'Nova' : 'Novo'" severity="success" /> }
                            </div>
                            <dl class="grid mb-0">
                              @if (mudanca.nomeAntes) {
                                <div class="col-12 md:col-6 py-1">
                                  <dt class="text-sm text-color-secondary">Nome</dt>
                                  <dd class="m-0" style="overflow-wrap: anywhere">
                                    <span class="text-color-secondary">{{ mudanca.nomeAntes }}</span>
                                    <i class="pi pi-arrow-right text-sm mx-2" role="img" aria-label="passa a ser"></i>
                                    <span class="font-semibold">{{ mudanca.nome }}</span>
                                  </dd>
                                </div>
                              }
                              @for (campo of mudanca.campos; track $index) {
                                <div class="col-12 py-1" [class.md:col-6]="!campo.lista">
                                  <dt class="text-sm text-color-secondary">{{ campo.rotulo }}</dt>
                                  <dd class="m-0" style="overflow-wrap: anywhere">
                                    @if (campo.lista; as lista) {
                                      @for (item of lista.sai; track $index) {
                                        <span class="block"><span class="text-color-secondary">Sai:</span> {{ item }}</span>
                                      }
                                      @for (item of lista.entra; track $index) {
                                        <span class="block font-semibold">
                                          @if (!mudanca.novo) { <span class="font-normal text-color-secondary">Entra:</span> }
                                          {{ item }}
                                        </span>
                                      }
                                    } @else if (mudanca.novo) {
                                      <span class="font-semibold">{{ campo.depois }}</span>
                                    } @else {
                                      <span class="text-color-secondary">{{ campo.antes }}</span>
                                      <i class="pi pi-arrow-right text-sm mx-2" role="img" aria-label="passa a ser"></i>
                                      <span class="font-semibold">{{ campo.depois }}</span>
                                    }
                                  </dd>
                                </div>
                              }
                            </dl>
                          </li>
                        }
                      </ul>
                    </p-accordion-content>
                  </p-accordion-panel>
                }
              </p-accordion>
            </section>
          }

          <div class="col-12" [class.lg:col-4]="grupos().length">
            <div class="lateral flex flex-column gap-4">
              @if (decidivel() && !tela.celular()) {
                <div class="flex flex-column gap-2">
                  @if (p.exclusoes.length) { <ng-container [ngTemplateOutlet]="confirmacao" /> }
                  <p-button label="Aplicar" icon="pi pi-check" [fluid]="true" [loading]="enviando() === 'aplicar'"
                    [disabled]="!!enviando() || !!faltaConfirmar()" (onClick)="aplicar()" />
                  <p-button label="Recusar" severity="secondary" [outlined]="true" [fluid]="true"
                    [loading]="enviando() === 'recusar'" [disabled]="!!enviando()" (onClick)="recusar()" />
                </div>
              }

              @if (p.exclusoes.length) {
                <section class="flex flex-column gap-3" aria-labelledby="titulo-exclusoes">
                  <h2 id="titulo-exclusoes" class="text-2xl font-semibold m-0">
                    {{ p.status === 'APLICADA' ? 'Excluídos' : 'Para excluir' }} ({{ p.exclusoes.length }})
                  </h2>
                  <ul class="list-none p-0 m-0">
                    @for (saindo of p.exclusoes; track $index) {
                      <li class="py-2 border-bottom-1 surface-border">
                        <span class="block font-semibold" style="overflow-wrap: anywhere">{{ saindo.nome }}</span>
                        <span class="text-sm text-color-secondary">{{ umTipo(saindo.tipo) }}</span>
                      </li>
                    }
                  </ul>
                  <ng-container [ngTemplateOutlet]="avisos" />
                  @if (decidivel() && tela.celular()) { <ng-container [ngTemplateOutlet]="confirmacao" /> }
                </section>
              } @else if (p.avisos?.length) {
                <div class="flex flex-column gap-3"><ng-container [ngTemplateOutlet]="avisos" /></div>
              }

              <section class="flex flex-column gap-2" aria-labelledby="titulo-ia">
                @if (p.resumo && !p.desfazDe) {
                  <h2 id="titulo-ia" class="text-2xl font-semibold m-0">O que a IA disse</h2>
                  <p class="m-0 line-height-3" style="overflow-wrap: anywhere; white-space: pre-line">{{ p.resumo }}</p>
                } @else if (p.desfazDe) {
                  <h2 id="titulo-ia" class="text-2xl font-semibold m-0">De onde veio</h2>
                  <p class="m-0">Volta o jogo ao que era antes de
                    <a class="text-color" [routerLink]="['/ia/propostas', p.desfazDe]">outra proposta</a>.</p>
                }
                <p class="m-0 text-sm text-color-secondary" style="overflow-wrap: anywhere">
                  {{ p.origemNome }}, a pedido de {{ p.pedidaPor }}, em {{ p.dataCriacao | date: formatoData }}.
                  @if (decidivel()) { Vale até {{ p.expiraEm | date: formatoData }}. }
                </p>
              </section>
            </div>
          </div>
        </div>
      }
    </div>

    <ng-template #avisos>
      @for (aviso of proposta()?.avisos ?? []; track $index) {
        <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso }}</p-message>
      }
    </ng-template>

    <ng-template #confirmacao>
      <label class="flex align-items-center gap-3 cursor-pointer" style="min-height: 44px" for="confirma-exclusoes">
        <p-checkbox inputId="confirma-exclusoes" [binary]="true" [ngModel]="confirmou()"
          (ngModelChange)="confirmou.set($event)" [disabled]="!!enviando()" />
        <span class="font-semibold">{{ textoDaConfirmacao() }}</span>
      </label>
    </ng-template>

    @if (decidivel() && tela.celular()) {
      <app-barra-acoes [principal]="acaoAplicar()" [secundaria]="acaoRecusar()" />
    }
  `,
  styles: `
    :host { display: block; }
    /* Com muitas mudanças, a decisão acompanha a leitura */
    @media (min-width: 992px) { .lateral { position: sticky; top: 14px; max-height: calc(100dvh - 28px); overflow-y: auto; padding: 4px; margin: -4px; } }
  `,
})
export class PropostaIaComponent {
  private readonly api = inject(PropostasIaApiService);
  private readonly router = inject(Router);
  private readonly partes = inject(PartesJogoService);
  private readonly regras = inject(RegrasJogoService);
  private readonly jogoAtual = inject(CurrentGameService).currentGameId;
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  private id = 0;
  /** Sobe a cada proposta aberta: a resposta de um envio da anterior não cai na tela da nova. */
  private vez = 0;
  private leitura?: Subscription;
  protected readonly formatoData = FORMATO_DATA;
  protected readonly umTipo = umTipo;

  protected readonly carregando = signal(true);
  protected readonly falhouCarga = signal(false);
  protected readonly semAcesso = signal(false);
  protected readonly proposta = signal<PropostaIa | null>(null);
  protected readonly confirmou = signal(false);
  protected readonly enviando = signal<'aplicar' | 'recusar' | null>(null);
  /** O servidor não aceita mais esta proposta: os botões saem. */
  protected readonly recusa = signal('');
  /** Falha que se pode tentar de novo. */
  protected readonly erro = signal('');

  protected readonly grupos = computed(() => {
    const p = this.proposta();
    return p ? agrupar(p) : [];
  });
  protected readonly frase = computed(() =>
    // Recusada pelo servidor: "ia mudar", e não "vai mudar"
    frase({ ...this.proposta()!, status: this.recusa() ? 'FALHOU' : this.proposta()!.status }, this.grupos()));
  protected readonly abertos = computed(() => {
    const total = this.grupos().reduce((soma, g) => soma + g.mudancas.length, 0);
    return total <= ABERTOS_ATE ? this.grupos().map((g) => g.tipo) : [];
  });
  protected readonly decidivel = computed(() => this.proposta()?.status === 'PENDENTE' && !this.recusa());
  protected readonly textoDaConfirmacao = computed(() => {
    const n = this.proposta()?.exclusoes.length ?? 0;
    return n === 1 ? 'Entendo que 1 registro será excluído' : `Entendo que ${n} registros serão excluídos`;
  });
  protected readonly faltaConfirmar = computed(() =>
    this.proposta()?.exclusoes.length && !this.confirmou() ? 'Para aplicar, marque que entende as exclusões.' : '');
  protected readonly pedirOutra = computed(() => this.proposta()?.desfazDe
    ? 'Para desfazer, comece de novo pelo histórico.' : 'Peça uma nova proposta à IA.');
  /** O histórico é o do jogo atual: numa proposta de outro jogo levaria à lista errada. */
  protected readonly historicoDaqui = computed(() => !!this.proposta() && this.proposta()!.jogoId === this.jogoAtual());

  protected readonly acaoAplicar = computed<AcaoBarra>(() => ({
    id: 'aplicar-proposta', rotulo: 'Aplicar', icone: 'pi pi-check', executar: () => this.aplicar(),
    desabilitada: this.faltaConfirmar() || undefined, carregando: !!this.enviando(),
  }));
  protected readonly acaoRecusar = computed<AcaoBarra>(() => ({
    id: 'recusar-proposta', rotulo: 'Recusar', icone: 'pi pi-times', executar: () => this.recusar(),
    carregando: !!this.enviando(),
  }));

  constructor() {
    // Entre duas propostas o Angular reaproveita o componente
    inject(ActivatedRoute).paramMap.pipe(
      map((parametros) => Number(parametros.get('id'))),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    ).subscribe((id) => this.abrir(id));
  }

  private abrir(id: number): void {
    this.leitura?.unsubscribe();
    this.id = id;
    this.vez++;
    this.proposta.set(null);
    this.confirmou.set(false);
    this.enviando.set(null);
    this.recusa.set('');
    this.erro.set('');
    this.semAcesso.set(false);
    this.carregar();
  }

  /** "8 novas, 22 mudam" */
  protected contagem({ novos, mudancas, feminino }: GrupoDeMudancas): string {
    const mudam = mudancas.length - novos;
    const nova = feminino ? 'nova' : 'novo';
    return [novos && `${novos} ${novos === 1 ? nova : nova + 's'}`, mudam && `${mudam} ${mudam === 1 ? 'muda' : 'mudam'}`]
      .filter(Boolean).join(', ');
  }

  protected carregar(): void {
    this.falhouCarga.set(false);
    this.leitura?.unsubscribe();
    this.carregando.set(true);
    this.leitura = this.api.buscar(this.id).pipe(
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (p) => this.proposta.set(p),
      error: (e: HttpErrorResponse) => ([400, 403, 404].includes(e.status) ? this.semAcesso : this.falhouCarga).set(true),
    });
  }

  protected aplicar(): void {
    if (this.faltaConfirmar()) return;
    this.decidir('aplicar');
  }

  protected recusar(): void {
    this.decidir('recusar');
  }

  protected abrirHistorico(): void {
    this.router.navigate(['/ia/propostas']);
  }

  protected irAoInicio(): void {
    this.router.navigate(['/dashboard']);
  }

  private decidir(acao: 'aplicar' | 'recusar'): void {
    if (this.enviando() || !this.decidivel()) return;
    this.enviando.set(acao);
    this.erro.set('');
    // Sem takeUntilDestroyed: sair da tela não desfaz o que o servidor já recebeu, e as regras precisam ser relidas
    const { id, vez } = this;
    (acao === 'aplicar' ? this.api.aplicar(id, this.confirmou()) : this.api.recusar(id)).subscribe({
      next: (p) => this.terminou(p, vez),
      error: (e: HttpErrorResponse) => this.naoDeu(e, id, vez),
    });
  }

  private terminou(p: PropostaIa, vez: number): void {
    // As regras mudaram no servidor mesmo que a tela já seja de outra proposta
    if (p.status === 'APLICADA') this.atualizarRegras(p.jogoId);
    if (vez !== this.vez) return;
    this.enviando.set(null);
    this.proposta.set(p);
    window.scrollTo?.({ top: 0 });
  }

  private naoDeu(e: HttpErrorResponse, id: number, vez: number): void {
    // A recusa de uma proposta que já saiu da tela não interessa a esta
    if (vez !== this.vez && e.status >= 400 && e.status < 500) return;
    if (e.status === 409) {
      this.enviando.set(null);
      this.recusa.set(e.error?.message ?? `O jogo mudou depois da prévia. ${this.pedirOutra()}`);
      window.scrollTo?.({ top: 0 });
    } else if (e.status === 403 || e.status === 404) {
      this.enviando.set(null);
      this.semAcesso.set(true);
    } else if (e.status >= 400 && e.status < 500) {
      this.falhou(e.error?.message ?? 'Não deu para concluir. Tente de novo.');
    } else {
      this.conferirNoServidor(id, vez);
    }
  }

  /** Sem resposta, a proposta pode ter sido aplicada: só o servidor sabe. */
  private conferirNoServidor(id: number, vez: number): void {
    this.api.buscar(id).subscribe({
      next: (p) => {
        if (p.status !== 'PENDENTE') this.terminou(p, vez);
        else if (vez === this.vez) this.falhou('O servidor não respondeu, e a proposta ainda está aguardando. Tente de novo em alguns segundos.');
      },
      error: () => {
        if (vez === this.vez) this.falhou('Sem resposta do servidor. Recarregue a tela para ver a situação antes de tentar de novo.');
      },
    });
  }

  private falhou(mensagem: string): void {
    this.enviando.set(null);
    this.erro.set(mensagem);
    window.scrollTo?.({ top: 0 });
  }

  /** O aviso de regra nova não volta para o aparelho que a causou: ele mesmo confere a versão. */
  private atualizarRegras(jogoId: number): void {
    if (this.partes.guardada(jogoId)) this.partes.reler(jogoId);
    if (this.jogoAtual() === jogoId) this.regras.conferir(jogoId).subscribe();
  }
}
