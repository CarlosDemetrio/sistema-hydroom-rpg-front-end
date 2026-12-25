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
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { FieldsetModule } from '@openng/optimus-ui/fieldset';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { SelectModule } from '@openng/optimus-ui/select';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TagModule } from '@openng/optimus-ui/tag';
import { Observable, Subscription, forkJoin } from 'rxjs';

import { DadoProspeccaoConfig } from '@core/models/config.models';
import { ProspeccaoUsoResponse, ProspeccaoUsoStatus } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ProspeccaoApiService, ProspeccaoSaldo } from '@core/services/api/prospeccao.api.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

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
              <li>
                <i class="pi pi-box" aria-hidden="true"></i>
                <span class="nome">
                  <strong>{{ d.dadoNome }}</strong>
                  @if (d.dadoNome.toLowerCase() !== 'd' + d.numeroFaces) {
                    <span class="apoio"> d{{ d.numeroFaces }}</span>
                  }
                  <span class="apoio block">{{ d.quantidade }} {{ d.quantidade === 1 ? 'disponível' : 'disponíveis' }}</span>
                </span>
                @if (d.quantidade > 0) {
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
              </li>
            }
          </ul>
        } @else {
          <p class="m-0 apoio">
            {{ isMestre() ? 'Esta ficha não tem dados. Use "Conceder".' : 'Você não tem dados. O Mestre concede durante a sessão.' }}
          </p>
        }

        @if (usos().length) {
          <p-fieldset [legend]="'Histórico (' + usos().length + ')'" [toggleable]="true"
            [collapsed]="!historicoAberto()">
            <ul class="lista">
              @for (u of usos(); track u.usoId) {
                <li class="flex-wrap">
                  <strong>{{ u.dadoNome }}</strong>
                  <p-tag [value]="estados[u.status].rotulo" [severity]="estados[u.status].cor" />
                  <span class="apoio">{{ quando(u.criadoEm) }}</span>
                  @if (isMestre() && u.status === 'PENDENTE') {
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

    .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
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

  private readonly api = inject(ProspeccaoApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly toast = inject(ToastService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly tela = inject(TelaCelular);

  protected readonly celular = this.tela.celular;
  protected readonly estados = ESTADOS;

  /** null = ainda não lido; nunca mostrar "não há dados" no lugar do que não carregou */
  protected readonly saldo = signal<ProspeccaoSaldo[] | null>(null);
  protected readonly usos = signal<ProspeccaoUsoResponse[]>([]);
  protected readonly erro = signal(false);
  private readonly configuracao = inject(FichaBusinessService);
  protected readonly online = signal(navigator.onLine);
  protected readonly usando = signal(false);
  protected readonly resolvendo = signal<number | null>(null);

  protected readonly concedendo = signal(false);
  protected readonly enviandoConcessao = signal(false);
  protected readonly dadosDoJogo = signal<DadoProspeccaoConfig[] | null>(null);
  protected readonly dadoEscolhido = signal<number | null>(null);
  protected readonly quantidade = signal<number | null>(1);

  /** O jogador só vê o que tem; o Mestre vê também o que zerou */
  protected readonly linhas = computed(() =>
    (this.saldo() ?? []).filter((d) => this.isMestre() || d.quantidade > 0));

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
      this.concedendo.set(false);
    }
    this.erro.set(false);
    // A leitura anterior é abandonada: resposta atrasada não sobrescreve a nova
    this.leitura?.unsubscribe();
    this.leitura = forkJoin({
      saldo: this.api.listarSaldo(fichaId),
      usos: this.api.listarUsos(fichaId),
    }).subscribe({
      next: ({ saldo, usos }) => {
        this.saldo.set(saldo);
        this.usos.set(usos);
      },
      error: () => this.erro.set(true),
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
    const fichaId = this.fichaId();
    this.confirmacao.confirm({
      header: 'Usar dado',
      message: `Usar 1 ${dado.dadoNome}? Só o Mestre pode devolver.`,
      acceptLabel: 'Usar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => this.usar(fichaId, dado),
    });
  }

  private usar(fichaId: number, dado: ProspeccaoSaldo): void {
    if (this.usando() || !this.online()) return;
    this.usando.set(true);
    // Sem fila: o servidor confere o saldo na hora
    this.api.usar(fichaId, { dadoProspeccaoConfigId: dado.dadoProspeccaoConfigId }).subscribe({
      next: () => {
        this.usando.set(false);
        this.toast.info(`${dado.dadoNome} usado. Aguardando o Mestre.`);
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
    this.resolvendo.set(uso.usoId);
    const chamada: Observable<ProspeccaoUsoResponse> = confirmar
      ? this.api.confirmar(this.fichaId(), uso.usoId)
      : this.api.reverter(this.fichaId(), uso.usoId);
    chamada.subscribe({
      next: () => {
        this.resolvendo.set(null);
        this.toast.success(confirmar ? 'Uso confirmado.' : `${uso.dadoNome} devolvido.`);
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
