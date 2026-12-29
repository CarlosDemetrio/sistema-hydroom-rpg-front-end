import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { FieldsetModule } from 'primeng/fieldset';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { Observable, Subscription, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { DadoProspeccaoConfig } from '@core/models/config.models';
import { FichaResumo, FichaStatus, ProspeccaoUsoResponse, ProspeccaoUsoStatus } from '@core/models/ficha.model';
import { EscadaApiService } from '@core/services/api/escada-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ProspeccaoApiService, ProspeccaoGanho, ProspeccaoSaldo } from '@core/services/api/prospeccao.api.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { novoId } from '../ficha-sessao-tab/fila-sessao.service';
import { SESSAO_ACABOU } from './prospeccao.textos';

type Falha = { status?: number; error?: { message?: string } };

const ESTADOS: Record<ProspeccaoUsoStatus, { rotulo: string; cor: 'warn' | 'success' | 'secondary' }> = {
  PENDENTE: { rotulo: 'Aguardando o Mestre', cor: 'warn' },
  CONFIRMADO: { rotulo: 'Confirmado', cor: 'success' },
  REVERTIDO: { rotulo: 'Devolvido', cor: 'secondary' },
};

/**
 * Dados de prospecção, dentro da aba Sessão: quanto há de cada dado, usar, conceder e o
 * histórico. Lê ao abrir, quando `recarregar` muda e quando o app volta à tela.
 *
 * Os erros de gravação são avisados pelo interceptor; aqui não se repete o aviso.
 */
@Component({
  selector: 'app-prospeccao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    RouterLink,
    AjudaComponent,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    FieldsetModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    SkeletonModule,
    TagModule,
  ],
  providers: [ConfirmationService],
  host: {
    '(window:online)': 'aoMudarRede(true)',
    '(window:offline)': 'aoMudarRede(false)',
    '(document:visibilitychange)': 'aoVoltar()',
  },
  template: `
    <section class="cartao" aria-labelledby="prospeccao-titulo">
      <div class="flex align-items-center flex-wrap gap-1">
        <h3 id="prospeccao-titulo" class="titulo">Dados de prospecção</h3>
        <app-ajuda chave="sessao.prospeccao" />
        @if (isMestre()) {
          <button pButton type="button" class="alvo ml-auto" severity="secondary" (click)="abrirConcessao()">
            <i class="pi pi-plus mr-2" aria-hidden="true"></i>Conceder
          </button>
        }
      </div>

      @if (saldo() === null) {
        @if (erro()) {
          <p class="m-0" role="alert">Não foi possível carregar os dados de prospecção.</p>
          <button pButton type="button" class="alvo align-self-start" severity="secondary" (click)="carregar()">
            Tentar novamente
          </button>
        } @else {
          <p-skeleton height="3rem" />
        }
      } @else {
        @if (erro()) {
          <div class="flex flex-wrap align-items-center gap-2" role="alert">
            <span class="flex-1">Não foi possível atualizar. Os números podem estar velhos.</span>
            <button pButton type="button" class="alvo" severity="secondary" (click)="carregar()">Atualizar</button>
          </div>
        }
        @if (linhas().length) {
          <ul class="lista">
            @for (d of linhas(); track d.dadoProspeccaoConfigId) {
              <li class="flex-wrap">
                <i class="pi pi-box" aria-hidden="true"></i>
                <span class="nome">
                  <strong>{{ d.dadoNome }}</strong>
                  @if (d.dadoNome.toLowerCase() !== 'd' + d.numeroFaces) {
                    <span class="apoio"> d{{ d.numeroFaces }}</span>
                  }
                  <span class="apoio block">{{ disponiveis(d) }}</span>
                  @if (d.maximoNaSessao) {
                    <span class="apoio block">{{ d.ganhasNaSessao ?? 0 }} de {{ d.maximoNaSessao }} ganhas nesta sessão</span>
                  } @else if ((d.daSessao ?? 0) > 0 && perdeNoFim()) {
                    <span class="apoio block">somem no fim da sessão</span>
                  }
                </span>
                @if (d.quantidade > 0 && !soLeitura()) {
                  <span class="flex flex-column align-items-end">
                    <button pButton type="button" class="alvo" [outlined]="true"
                      [attr.aria-label]="'Usar ' + d.dadoNome" [disabled]="!online() || usando()"
                      (click)="pedirUso(d)">
                      Usar
                    </button>
                    @if (!online()) {
                      <small class="apoio">Sem conexão</small>
                    }
                  </span>
                }
                @if (d.maximoNaSessao && registra()) {
                  <span class="faixa">
                    @if (semResposta(); as pendente) {
                      <span role="alert">Não deu para confirmar.</span>
                      <button pButton type="button" class="alvo" severity="secondary"
                        [disabled]="!online() || ganhando()" (click)="enviarVinte(pendente)">
                        Tentar de novo
                      </button>
                    } @else {
                      <button pButton type="button" class="alvo" severity="secondary"
                        [attr.aria-label]="isMestre() && nome() ? 'Registrar um 20 de ' + nome() : null"
                        [disabled]="!online() || ganhando() || noMaximo(d)" (click)="tirouVinte()">
                        Tirei 20
                      </button>
                    }
                    @if (!online()) {
                      <small class="apoio">Sem conexão</small>
                    }
                    @if (noMaximo(d)) {
                      <span class="apoio w-full">Você já ganhou as {{ d.maximoNaSessao }} desta sessão.</span>
                    }
                    @if (ganhou(); as g) {
                      <span role="status">{{ g.texto }}</span>
                      @if (g.id !== null) {
                        <button pButton type="button" class="alvo" [text]="true" [disabled]="!online() || desfazendo()"
                          (click)="desfazer(g.id)">
                          Desfazer
                        </button>
                      }
                    }
                  </span>
                }
                @if (podeAnular(d)) {
                  <span class="faixa">
                    <button pButton type="button" class="alvo" severity="secondary"
                      [disabled]="!online() || usando() || d.quantidade === 0" (click)="pedirAnulacao(d)">
                      Anular erro crítico
                    </button>
                    @if (d.quantidade === 0) {
                      <span class="apoio w-full">Sem {{ d.dadoNome }} disponível: o erro crítico vale.</span>
                    }
                  </span>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="m-0 apoio">
            {{ isMestre() ? 'Esta ficha não tem dados. Use "Conceder".' : 'Você não tem dados. O Mestre concede durante a sessão.' }}
          </p>
        }

        @if (recusa(); as mensagem) {
          <p class="m-0" role="alert">{{ mensagem }}</p>
        }

        @if (usos().length || ganhos().length) {
          <p-fieldset [legend]="'Histórico (' + (usos().length + ganhos().length) + ')'" [toggleable]="true"
            [collapsed]="!historicoAberto()">
            <ul class="lista">
              @for (g of ganhos(); track g.id) {
                <li class="flex-wrap">
                  <span [class.line-through]="g.desfeito">Tirou 20 · {{ quando(g.criadoEm) }}</span>
                  @if (g.desfeito) {
                    <span class="apoio">Desfeito</span>
                  } @else if (!soLeitura()) {
                    <button pButton type="button" class="alvo ml-auto" [text]="true"
                      [attr.aria-label]="'Desfazer o 20 de ' + quando(g.criadoEm)"
                      [disabled]="!online() || desfazendo()" (click)="desfazer(g.id)">
                      Desfazer
                    </button>
                  }
                </li>
              }
              @for (u of usos(); track u.usoId) {
                <li class="flex-wrap">
                  <span class="flex flex-column min-w-0">
                    <strong>{{ u.dadoNome }}{{ u.anulaErro ? ' · anulou um erro crítico' : '' }}</strong>
                    @if (u.motivo) {
                      <span class="apoio motivo">{{ u.motivo }}</span>
                    }
                  </span>
                  <p-tag [value]="estados[u.status].rotulo" [severity]="estados[u.status].cor" />
                  <span class="apoio">{{ quando(u.criadoEm) }}</span>
                  @if (isMestre() && u.status === 'PENDENTE') {
                    @if (u.devolve === false) {
                      <span class="apoio w-full">{{ sessaoAcabou }}</span>
                    }
                    <span class="flex gap-2 w-full">
                      <button pButton type="button" class="alvo" severity="secondary"
                        [disabled]="resolvendo() !== null" (click)="resolver(u, true)">
                        Confirmar
                      </button>
                      <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                        [disabled]="resolvendo() !== null" (click)="resolver(u, false)">
                        Reverter
                      </button>
                    </span>
                  }
                </li>
              }
            </ul>
          </p-fieldset>
        }
      }
    </section>

    <p-dialog header="Conceder dado" [visible]="concedendo()" (visibleChange)="concedendo.set($event)"
      [modal]="true" [draggable]="false" [position]="celular() ? 'bottom' : 'center'"
      [style]="{ width: celular() ? '100vw' : '28rem', margin: celular() ? '0' : '' }">
      @if (dadosDoJogo(); as dados) {
        @if (dados.length) {
          <div class="flex flex-column gap-3">
            <div class="flex flex-column gap-1">
              <label for="prospeccao-dado">Dado</label>
              <p-select inputId="prospeccao-dado" [options]="dados" optionLabel="nome" optionValue="id"
                [ngModel]="dadoEscolhido()" (ngModelChange)="dadoEscolhido.set($event)"
                placeholder="Escolha o dado" appendTo="body" styleClass="w-full campo" />
            </div>
            <div class="flex flex-column gap-1">
              <label for="prospeccao-quantidade">Quantidade</label>
              <p-inputnumber inputId="prospeccao-quantidade" inputmode="numeric" [min]="1" [max]="99"
                [useGrouping]="false" [ngModel]="quantidade()" (ngModelChange)="quantidade.set($event)"
                (onInput)="quantidade.set(comoNumero($event.value))"
                styleClass="w-full" inputStyleClass="campo w-full" />
            </div>
          </div>
        } @else {
          <p class="mt-0">Este jogo não tem dados de prospecção.</p>
          <a pButton class="alvo" severity="secondary" routerLink="/mestre/config/prospeccao"
            (click)="irParaOJogoDaFicha()">Cadastrar</a>
        }
      } @else {
        <p-skeleton height="6rem" />
      }
      <ng-template #footer>
        <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="concedendo.set(false)">
          Cancelar
        </button>
        <button pButton type="button" class="alvo" [disabled]="!podeConceder()" (click)="conceder()">
          {{ 'Conceder ' + (quantidade() ?? '') }}
        </button>
      </ng-template>
    </p-dialog>

    <!-- Sem foco automático no campo: no celular o teclado só abre se a pessoa tocar nele -->
    <p-dialog header="Usar dado" [visible]="usoPedido() !== null" (visibleChange)="$event || usoPedido.set(null)"
      [modal]="true" [draggable]="false" [resizable]="false" [focusOnShow]="false"
      [position]="celular() ? 'bottom' : 'center'"
      [style]="{ width: celular() ? '100vw' : '28rem', margin: celular() ? '0' : '' }">
      @if (usoPedido(); as pedido) {
        <div class="flex flex-column gap-3">
          <p class="m-0">Usar 1 {{ pedido.dado.dadoNome }}? Só o Mestre pode devolver.</p>
          <div class="flex flex-column gap-2">
            <label for="prospeccao-motivo">Para quê? (opcional)</label>
            <input pInputText id="prospeccao-motivo" class="campo w-full" maxlength="100" autocomplete="off"
              [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" (keydown.enter)="confirmarUso()" />
          </div>
        </div>
      }
      <ng-template #footer>
        <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="usoPedido.set(null)">
          Cancelar
        </button>
        <button pButton type="button" class="alvo" [disabled]="!online() || usando()" (click)="confirmarUso()">
          Usar
        </button>
      </ng-template>
    </p-dialog>

    <p-confirmdialog [style]="{ width: '24rem' }" />
  `,
  styles: [`
    :host { display: block; min-width: 0; }

    .cartao {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem;
      background: var(--app-surface-card);
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius);
    }

    .titulo { margin: 0; font-size: 1.125rem; font-weight: 600; }
    .alvo { min-height: 44px; min-width: 44px; justify-content: center; touch-action: manipulation; }
    .apoio { color: var(--app-text-secondary); }
    .motivo { overflow-wrap: anywhere; }

    .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
    .faixa { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; width: 100%; }
    .lista li { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; }
    .lista .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }

    ::ng-deep input.campo { font-size: 16px; min-height: 44px; }
    ::ng-deep .p-select.campo { min-height: 44px; align-items: center; }
    :host ::ng-deep .p-fieldset-toggle-button { min-height: 44px; }
  `],
})
export class ProspeccaoComponent {
  fichaId = input.required<number>();
  jogoId = input.required<number>();
  /** Papel no jogo desta ficha, que pode não ser o jogo aberto no topo */
  isMestre = input<boolean>(false);
  /** Cada valor novo relê saldo e histórico, sem esqueleto */
  recarregar = input<number>(0);
  /** Nome do personagem, para o leitor de tela do Mestre */
  nome = input<string>('');
  renascimento = input<FichaResumo['renascimento']>(null);
  /** O servidor não registra 20 de companheiro */
  companheiro = input(false);
  status = input<FichaStatus | null>(null);

  private readonly api = inject(ProspeccaoApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly escadaApi = inject(EscadaApiService);
  private readonly toast = inject(ToastService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly tela = inject(TelaCelular);

  protected readonly celular = this.tela.celular;
  protected readonly estados = ESTADOS;
  protected readonly sessaoAcabou = SESSAO_ACABOU;

  protected readonly ganhos = signal<ProspeccaoGanho[]>([]);
  protected readonly perdeNoFim = signal(false);
  protected readonly ganhando = signal(false);
  protected readonly desfazendo = signal(false);
  /** Chave do 20 que ficou sem resposta: tentar de novo usa a mesma */
  protected readonly semResposta = signal<string | null>(null);
  protected readonly ganhou = signal<{ texto: string; id: number | null } | null>(null);
  protected readonly recusa = signal<string | null>(null);

  /** null = ainda não lido; nunca mostrar "não há dados" no lugar do que não carregou */
  protected readonly saldo = signal<ProspeccaoSaldo[] | null>(null);
  protected readonly usos = signal<ProspeccaoUsoResponse[]>([]);
  protected readonly erro = signal(false);
  private readonly configuracao = inject(FichaBusinessService);
  protected readonly online = signal(navigator.onLine);
  protected readonly usando = signal(false);
  protected readonly usoPedido = signal<{ fichaId: number; dado: ProspeccaoSaldo } | null>(null);
  protected readonly motivo = signal('');
  protected readonly resolvendo = signal<number | null>(null);

  protected readonly concedendo = signal(false);
  protected readonly enviandoConcessao = signal(false);
  protected readonly dadosDoJogo = signal<DadoProspeccaoConfig[] | null>(null);
  protected readonly dadoEscolhido = signal<number | null>(null);
  protected readonly quantidade = signal<number | null>(1);

  /** O dado da etapa, quando o personagem já ascendeu: é o que anula o erro crítico */
  private readonly dadoDoErro = computed(() => {
    const etapa = this.renascimento();
    return etapa && etapa.ascensoes > 0 ? (etapa.dadoProspeccao ?? null) : null;
  });

  /** O jogador só vê o que tem (e o que pode ganhar ou anular); o Mestre vê também o que zerou.
   *  O dado da etapa vem primeiro. */
  protected readonly linhas = computed(() => {
    const saldo = [...(this.saldo() ?? [])];
    const erro = this.dadoDoErro();
    if (this.saldo() && erro && !saldo.some((d) => d.dadoProspeccaoConfigId === erro.id)) {
      saldo.push({ dadoProspeccaoConfigId: erro.id, dadoNome: erro.nome, numeroFaces: erro.faces, quantidade: 0 });
    }
    const primeiro = (d: ProspeccaoSaldo) => !!d.maximoNaSessao || d.dadoProspeccaoConfigId === erro?.id;
    return saldo
      .filter((d) => this.isMestre() || d.quantidade > 0 || primeiro(d))
      .sort((a, b) => Number(primeiro(b)) - Number(primeiro(a)));
  });

  protected readonly historicoAberto = computed(() =>
    this.isMestre() && this.usos().some((u) => u.status === 'PENDENTE'));

  protected readonly podeConceder = computed(() => {
    const quantidade = this.quantidade() ?? 0;
    return this.dadoEscolhido() !== null && quantidade >= 1 && quantidade <= 99 && !this.enviandoConcessao();
  });

  private leitura?: Subscription;
  private fichaNaTela: number | null = null;
  /** Muda a cada abertura do diálogo: resposta atrasada não mexe no aberto depois */
  private abertura = 0;

  constructor() {
    effect(() => {
      this.fichaId();
      this.recarregar();
      untracked(() => this.carregar());
    });
  }

  /** A configuração abre no jogo do topo, que pode não ser o da ficha */
  protected irParaOJogoDaFicha(): void {
    this.configuracao.irParaConfiguracaoDoJogo(this.jogoId());
  }

  protected carregar(): void {
    const fichaId = this.fichaId();
    if (fichaId !== this.fichaNaTela) {
      this.fichaNaTela = fichaId;
      this.saldo.set(null);
      this.usos.set([]);
      this.ganhos.set([]);
      this.semResposta.set(null);
      this.limparAvisos();
      this.concedendo.set(false);
      this.usoPedido.set(null);
    }
    this.erro.set(false);
    // A leitura anterior é abandonada: resposta atrasada não sobrescreve a nova
    this.leitura?.unsubscribe();
    this.leitura = forkJoin({
      saldo: this.api.listarSaldo(fichaId),
      usos: this.api.listarUsos(fichaId),
    }).pipe(
      switchMap(({ saldo, usos }) => this.lerGanhos(fichaId, saldo).pipe(map((ganhos) => ({ saldo, usos, ganhos })))),
    ).subscribe({
      next: ({ saldo, usos, ganhos }) => {
        this.saldo.set(saldo);
        this.usos.set(usos);
        this.ganhos.set(ganhos);
        this.lerEscada(saldo);
      },
      error: () => this.erro.set(true),
    });
  }

  /** Só com o 20 em jogo: servidor antigo e quem nunca renasceu não pedem nada a mais */
  private lerGanhos(fichaId: number, saldo: ProspeccaoSaldo[]): Observable<ProspeccaoGanho[]> {
    if (!saldo.some((d) => d.maximoNaSessao || d.ganhasNaSessao)) return of([]);
    return this.api.ganhos(fichaId).pipe(catchError(() => of(this.ganhos())));
  }

  private lerEscada(saldo: ProspeccaoSaldo[]): void {
    if (!saldo.some((d) => !d.maximoNaSessao && d.daSessao)) return;
    this.escadaApi.buscar(this.jogoId()).subscribe({
      next: (escada) => this.perdeNoFim.set(escada.perdeNoFim),
      error: () => this.perdeNoFim.set(false),
    });
  }

  protected disponiveis(d: ProspeccaoSaldo): string {
    const texto = `${d.quantidade} ${d.quantidade === 1 ? 'disponível' : 'disponíveis'}`;
    const doMestre = d.quantidade - (d.daSessao ?? 0);
    return d.daSessao && doMestre > 0 ? `${texto}, ${doMestre} do Mestre` : texto;
  }

  /** Rascunho, morta e abandonada não ganham com o 20 */
  protected readonly registra = computed(
    () => !this.companheiro() && !['RASCUNHO', 'MORTA', 'ABANDONADA'].includes(this.status() ?? ''));

  /** Ficha encerrada: o jogador só lê */
  protected readonly soLeitura = computed(
    () => !this.isMestre() && ['MORTA', 'ABANDONADA'].includes(this.status() ?? ''));

  protected noMaximo(d: ProspeccaoSaldo): boolean {
    return !!d.maximoNaSessao && (d.ganhasNaSessao ?? 0) >= d.maximoNaSessao;
  }

  protected podeAnular(d: ProspeccaoSaldo): boolean {
    return !this.soLeitura() && d.dadoProspeccaoConfigId === this.dadoDoErro()?.id;
  }

  private limparAvisos(): void {
    this.ganhou.set(null);
    this.recusa.set(null);
  }

  // ---- o 20 ----

  protected tirouVinte(): void {
    this.enviarVinte(novoId());
  }

  protected enviarVinte(chave: string): void {
    if (this.ganhando() || !this.online()) return;
    const fichaId = this.fichaId();
    this.limparAvisos();
    this.ganhando.set(true);
    const antes = new Set(this.ganhos().map((g) => g.id));
    this.api.vinte(fichaId, chave).subscribe({
      next: (saldo) => {
        this.ganhando.set(false);
        if (fichaId !== this.fichaId()) return;
        this.semResposta.set(null);
        this.leitura?.unsubscribe();
        this.saldo.set(saldo);
        const dado = saldo.find((d) => d.maximoNaSessao);
        const texto = `Ganhou 1 ${dado?.dadoNome ?? 'dado'}.`;
        this.ganhou.set({ texto, id: null });
        // "Desfazer" só aponta para um ganho que não existia; sem a leitura, fica sem o botão
        this.api.ganhos(fichaId).subscribe({
          next: (ganhos) => {
            if (fichaId !== this.fichaId()) return;
            this.ganhos.set(ganhos);
            const novo = Math.max(0, ...ganhos.filter((g) => !g.desfeito && !antes.has(g.id)).map((g) => g.id));
            if (novo && this.ganhou()?.texto === texto) this.ganhou.set({ texto, id: novo });
          },
          error: () => {},
        });
      },
      error: (falha: Falha) => {
        this.ganhando.set(false);
        if (fichaId !== this.fichaId()) return;
        // Sem resposta do servidor não se sabe se contou: guarda a chave
        if (!falha.status || falha.status >= 500) {
          this.semResposta.set(chave);
          return;
        }
        this.semResposta.set(null);
        this.recusa.set(falha.error?.message ?? 'Não foi possível registrar o 20.');
        this.carregar();
      },
    });
  }

  protected desfazer(ganhoId: number): void {
    if (this.desfazendo() || !this.online()) return;
    const fichaId = this.fichaId();
    this.limparAvisos();
    this.desfazendo.set(true);
    this.api.desfazerGanho(fichaId, ganhoId).subscribe({
      next: () => {
        this.desfazendo.set(false);
        if (fichaId === this.fichaId()) this.carregar();
      },
      error: (falha: Falha) => {
        this.desfazendo.set(false);
        if (fichaId !== this.fichaId()) return;
        this.recusa.set(falha.error?.message ?? 'Não foi possível desfazer.');
        this.carregar();
      },
    });
  }

  protected aoMudarRede(online: boolean): void {
    this.online.set(online);
    if (online) this.carregar();
  }

  protected aoVoltar(): void {
    if (document.visibilityState !== 'hidden') this.carregar();
  }

  // ---- usar ----

  protected pedirUso(dado: ProspeccaoSaldo): void {
    this.motivo.set('');
    this.usoPedido.set({ fichaId: this.fichaId(), dado });
  }

  /** O diálogo só fecha com a resposta certa: na falha, o que foi escrito fica */
  protected confirmarUso(): void {
    const pedido = this.usoPedido();
    if (pedido) this.usar(pedido.fichaId, pedido.dado);
  }

  protected pedirAnulacao(dado: ProspeccaoSaldo): void {
    const fichaId = this.fichaId();
    this.confirmacao.confirm({
      header: 'Anular erro crítico',
      message: `Gastar 1 ${dado.dadoNome} para anular o erro crítico? Só o Mestre pode devolver.`,
      acceptLabel: 'Gastar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => this.usar(fichaId, dado, true),
    });
  }

  private usar(fichaId: number, dado: ProspeccaoSaldo, anulaErro = false): void {
    if (this.usando() || !this.online()) return;
    this.limparAvisos();
    this.usando.set(true);
    const motivo = anulaErro ? '' : this.motivo().trim();
    // Sem fila: o servidor confere o saldo na hora
    this.api.usar(fichaId, {
      dadoProspeccaoConfigId: dado.dadoProspeccaoConfigId,
      ...(anulaErro ? { anulaErro } : {}),
      ...(motivo ? { motivo } : {}),
    }).subscribe({
      next: () => {
        this.usando.set(false);
        this.usoPedido.set(null);
        this.toast.info(anulaErro
          ? 'Erro crítico anulado. Aguardando o Mestre.'
          : `${dado.dadoNome} usado. Aguardando o Mestre.`);
        this.carregar();
      },
      error: () => {
        this.usando.set(false);
        this.carregar();
      },
    });
  }

  // ---- Mestre ----

  protected resolver(uso: ProspeccaoUsoResponse, confirmar: boolean): void {
    if (this.resolvendo() !== null) return;
    this.limparAvisos();
    this.resolvendo.set(uso.usoId);
    const chamada: Observable<ProspeccaoUsoResponse> = confirmar
      ? this.api.confirmar(this.fichaId(), uso.usoId)
      : this.api.reverter(this.fichaId(), uso.usoId);
    chamada.subscribe({
      next: () => {
        this.resolvendo.set(null);
        this.toast.success(confirmar ? 'Uso confirmado.'
          : uso.devolve === false ? 'Uso revertido.' : `${uso.dadoNome} devolvido.`);
        this.carregar();
      },
      error: () => {
        this.resolvendo.set(null);
        this.carregar();
      },
    });
  }

  protected abrirConcessao(): void {
    this.dadoEscolhido.set(null);
    this.quantidade.set(1);
    this.dadosDoJogo.set(null);
    this.concedendo.set(true);
    const abertura = ++this.abertura;
    this.configApi.listDadosProspeccao(this.jogoId()).subscribe({
      next: (dados) => abertura === this.abertura && this.dadosDoJogo.set(dados),
      error: () => abertura === this.abertura && this.concedendo.set(false),
    });
  }

  protected conceder(): void {
    if (!this.podeConceder()) return;
    const fichaId = this.fichaId();
    const quantidade = this.quantidade()!;
    const abertura = this.abertura;
    this.enviandoConcessao.set(true);
    this.api.conceder(fichaId, { dadoProspeccaoConfigId: this.dadoEscolhido()!, quantidade }).subscribe({
      next: () => {
        this.enviandoConcessao.set(false);
        this.toast.success(quantidade === 1 ? '1 dado concedido.' : `${quantidade} dados concedidos.`);
        if (fichaId !== this.fichaId()) return;
        if (abertura === this.abertura) this.concedendo.set(false);
        this.carregar();
      },
      error: () => this.enviandoConcessao.set(false),
    });
  }

  protected comoNumero(valor: unknown): number | null {
    return Number(valor) || null;
  }

  protected quando(iso: string): string {
    const data = new Date(iso);
    const dia = data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `${dia} ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }
}
