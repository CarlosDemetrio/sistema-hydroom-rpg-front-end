import {
  ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, effect, inject,
  signal, untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { SelectModule } from '@openng/optimus-ui/select';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';

import {
  AvancoRodada, CondicaoConfig, DURACOES, DuracaoCondicao, ResultadoCondicaoEmLote,
} from '@core/models/condicao.model';
import { Ficha } from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import {
  FilaFicha, FilaSessaoService, Recusa, novoId,
} from '../../../jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { PainelLeituraService } from './painel-leitura.service';

interface Rodada {
  acaoId: string;
  fichaIds: number[];
  passo: 'enviando' | 'falhou' | 'feito';
  repetida: boolean;
  motivo?: string;
  resultados: AvancoRodada[];
}

/** O dano confirmado aqui, com as recusas que a fila já guardava antes dele */
interface Dano {
  fila: FilaFicha;
  valor: number;
  antigas: Recusa[];
}

type Falha = { status?: number; error?: { message?: string } };

/** "Envenenado: 1 de dano" */
const danoDoAviso = (aviso: string) => Number(/(\d+) de dano$/.exec(aviso)?.[1] ?? 0);

/** Aplicar condição a vários e avançar a rodada, no painel do Mestre. */
@Component({
  selector: 'app-painel-condicoes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  // No documento: o botão tocado some da tela e o foco cai no body, fora do diálogo
  host: { '(document:keydown.escape)': 'rodada() && tentarFechar()' },
  imports: [
    VOLTAR_FECHA, AjudaComponent, FormsModule, RouterLink, ButtonModule, DialogModule, GAVETA,
    InputNumberModule, SelectModule, SkeletonModule,
  ],
  styles: `
    .quadrado { display: inline-block; width: 12px; height: 12px; flex: none; border: 1px solid var(--p-text-color); }
  `,
  template: `
    <p-drawer [position]="tela.celular() ? 'bottom' : 'right'" appendTo="body" ariaCloseLabel="Fechar"
      header="Aplicar condição" [style]="tela.celular() ? { height: 'auto', maxHeight: '88dvh' } : { width: '28rem' }"
      [modal]="true" [blockScroll]="true" [visible]="!!alvos()" [closable]="!enviando()"
      [closeOnEscape]="!enviando()" [dismissible]="!enviando()" (visibleChange)="$event || fecharAplicar()">
      <ng-template #content>
        @if (alvos(); as ids) {
          <div class="flex flex-column gap-3">
            @if (recusados(); as fora) {
              <p class="m-0">{{ entregues() === 1 ? '1 recebeu.' : entregues() + ' receberam.' }} Não receberam:</p>
              <ul class="m-0 pl-3" role="alert">
                @for (r of fora; track r.fichaId) {
                  <li style="overflow-wrap: anywhere">{{ nome(r.fichaId) }}: {{ r.motivo }}</li>
                }
              </ul>
              <p-button label="Entendi" [fluid]="true" (onClick)="fecharAplicar()" />
            } @else {
              <p class="m-0 text-sm text-color-secondary" style="overflow-wrap: anywhere">Para {{ nomes(ids) }}</p>
              @if (erro()) {
                <p class="m-0 font-semibold" role="alert" style="color: var(--app-perda)">{{ erro() }}</p>
              }
              @if (lista(); as condicoes) {
                @if (!condicoes.length) {
                  <p class="m-0">Este jogo não tem condições cadastradas.</p>
                  <a pButton routerLink="/mestre/config/condicoes" severity="secondary">Cadastrar condições</a>
                }
                <div class="flex flex-column gap-2">
                  @for (c of condicoes; track c.id) {
                    <p-button [severity]="'secondary'" [outlined]="escolhida()?.id !== c.id" [fluid]="true"
                      [disabled]="enviando()" [style]="{ minHeight: '44px', justifyContent: 'flex-start' }"
                      [ariaLabel]="c.nome + (escolhida()?.id === c.id ? ', escolhida' : '')" (onClick)="escolher(c)">
                      <span class="quadrado" [style.background-color]="c.cor" aria-hidden="true"></span>
                      <span>{{ c.nome }}</span>
                      @if (escolhida()?.id === c.id) {
                        <i class="pi pi-check ml-auto" aria-hidden="true"></i>
                      }
                    </p-button>
                  }
                </div>
                @if (escolhida()) {
                  <div class="flex flex-column gap-2">
                    <label for="painel-duracao" class="font-semibold">Quanto dura</label>
                    <p-select inputId="painel-duracao" [options]="duracoes" optionLabel="rotulo" optionValue="valor"
                      [ngModel]="duracao()" (ngModelChange)="duracao.set($event)" appendTo="body" [fluid]="true" />
                  </div>
                  @if (duracao() === 'RODADAS') {
                    <div class="flex flex-column gap-2">
                      <label for="painel-rodadas" class="font-semibold">Rodadas</label>
                      <p-inputnumber inputId="painel-rodadas" inputmode="numeric" [min]="1" [max]="99"
                        [useGrouping]="false" [fluid]="true" [ngModel]="rodadas()"
                        (ngModelChange)="rodadas.set($event)" (onInput)="rodadas.set(comoNumero($event.value))" />
                    </div>
                  }
                  <p-button [label]="'Aplicar a ' + ids.length" [fluid]="true" [loading]="enviando()"
                    [disabled]="duracao() === 'RODADAS' && !rodadas()" (onClick)="aplicar()" />
                }
              } @else if (erroLista()) {
                <p class="m-0" role="alert">Não foi possível carregar as condições.</p>
                <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="lerLista()" />
              } @else {
                <div class="flex flex-column gap-2" aria-busy="true">
                  <p-skeleton height="3rem" />
                  <p-skeleton height="3rem" />
                </div>
              }
            }
          </div>
        }
      </ng-template>
    </p-drawer>

    <!-- Sem o X do PrimeNG: ele fecha por conta própria, e aqui fechar às vezes só volta ou pergunta -->
    <p-dialog [visible]="!!rodada()" [modal]="true" [draggable]="false" [resizable]="false"
      [position]="tela.celular() ? 'bottom' : 'center'" [closable]="false" [closeOnEscape]="false"
      [style]="{ width: '28rem', maxWidth: '100vw' }">
      <ng-template #header>
        <div class="flex align-items-center gap-1">
          <h2 class="text-2xl font-semibold m-0">
            @if (ferido()) { Dano em {{ nome(ferido()!.fichaId) }} } @else { Avançar rodada }
          </h2>
          <app-ajuda chave="painel.rodada" />
        </div>
        @if (rodada()?.passo !== 'enviando') {
          <p-button icon="pi pi-times" severity="secondary" [text]="true" [rounded]="true" ariaLabel="Fechar"
            styleClass="ml-auto" [style]="{ minWidth: '44px', minHeight: '44px' }" (onClick)="tentarFechar()" />
        }
      </ng-template>

      @if (rodada(); as r) {
        @if (perguntando()) {
          <p class="m-0" role="alert">
            Falta aplicar o dano em {{ nomes(porAplicar()) }}. Se fechar, o aviso não volta.
          </p>
        } @else if (ferido(); as f) {
          <div class="flex flex-column gap-2">
            <label for="painel-dano" class="font-semibold">Quanto de dano</label>
            <p-inputnumber inputId="painel-dano" inputmode="numeric" [min]="1" [max]="100000" [useGrouping]="false"
              [fluid]="true" [ngModel]="dano()" (ngModelChange)="dano.set($event)"
              (onInput)="dano.set(comoNumero($event.value))" />
            @if (f.fila.situacao() === 'recusada') {
              <p class="m-0" role="alert">Há um envio parado nesta ficha. Abra a ficha e resolva antes.</p>
            } @else if (!f.fila.estado()) {
              @if (f.fila.erroLeitura()) {
                <p class="m-0" role="alert">Não foi possível ler a vida.</p>
                <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="f.fila.ler()" />
              } @else {
                <p class="m-0" role="status">Lendo a vida…</p>
              }
            }
          </div>
        } @else if (r.passo === 'enviando') {
          <p class="m-0" role="status">Avançando…</p>
        } @else if (r.passo === 'falhou') {
          <p class="mt-0" role="alert" style="color: var(--app-perda)">{{ r.motivo }}</p>
          <p class="m-0">Tentar de novo não avança duas vezes. Se fechar, confira as condições antes de avançar de novo.</p>
        } @else {
          <div class="flex flex-column gap-3">
            @if (!comAlgo().length && !r.repetida) {
              <p class="m-0">A rodada passou. Nenhuma condição saiu e não há dano a aplicar.</p>
            }
            @if (!comAlgo().length && r.repetida) {
              <p class="m-0 text-sm text-color-secondary">
                Se o primeiro envio já tinha chegado, o resultado dele não volta: confira as condições de cada um.
              </p>
            }
            <ul class="list-none p-0 m-0">
              @for (item of comAlgo(); track item.fichaId) {
                <li class="flex flex-column gap-1 py-2 border-bottom-1 surface-border" style="overflow-wrap: anywhere">
                  <strong class="text-xl">{{ nome(item.fichaId) }}</strong>
                  @for (aviso of item.avisos; track $index) {
                    <span class="font-semibold" style="color: var(--app-perda)">{{ aviso }}</span>
                  }
                  @if (item.sairam.length) {
                    <span>Saiu: {{ item.sairam.join(', ') }}</span>
                  }
                  @if (item.total) {
                    @if (aplicados()[item.fichaId]; as dano) {
                      <span role="status">{{ situacaoDoDano(dano) }}</span>
                    } @else {
                      <p-button label="Aplicar dano" severity="danger" [outlined]="true" styleClass="align-self-start"
                        [style]="{ minHeight: '44px' }" [ariaLabel]="'Aplicar dano em ' + nome(item.fichaId)"
                        (onClick)="abrirDano(item.fichaId, item.total)" />
                    }
                  }
                </li>
              }
            </ul>
          </div>
        }
      }

      <ng-template #footer>
        @if (perguntando()) {
          <p-button label="Voltar" severity="secondary" [text]="true" (onClick)="perguntando.set(false)" />
          <p-button label="Fechar mesmo assim" severity="danger" (onClick)="fecharRodada()" />
        } @else if (ferido()) {
          <p-button label="Voltar" severity="secondary" [text]="true" (onClick)="ferido.set(null)" />
          <p-button [label]="'Dano de ' + (dano() ?? 0)" severity="danger"
            [disabled]="!dano() || !ferido()!.fila.estado() || ferido()!.fila.situacao() === 'recusada'"
            (onClick)="confirmarDano()" />
        } @else if (rodada()?.passo === 'falhou') {
          <p-button label="Desistir" severity="secondary" [text]="true" (onClick)="fecharRodada()" />
          <p-button label="Tentar de novo" (onClick)="repetir()" />
        } @else if (rodada()?.passo === 'feito') {
          <p-button label="Entendi" (onClick)="tentarFechar()" />
        }
      </ng-template>
    </p-dialog>
  `,
})
export class PainelCondicoesComponent implements OnChanges {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogoId!: number;
  @Input({ required: true }) fichas: Ficha[] = [];
  /** Algo mudou no servidor: o painel relê as condições */
  @Output() mudou = new EventEmitter<void>();
  /** O dano desta ficha chegou ao servidor: o painel relê a linha */
  @Output() danoGravado = new EventEmitter<number>();
  @Output() aplicou = new EventEmitter<{ entregues: number[]; recusados: number[] }>();

  private readonly leitura = inject(PainelLeituraService);
  private readonly api = inject(FichasApiService);
  private readonly filas = inject(FilaSessaoService);
  private readonly toast = inject(ToastService);
  protected readonly tela = inject(TelaCelular);
  protected readonly duracoes = DURACOES;

  // Aplicar
  protected readonly alvos = signal<number[] | null>(null);
  protected readonly lista = signal<CondicaoConfig[] | null>(null);
  protected readonly erroLista = signal(false);
  protected readonly escolhida = signal<CondicaoConfig | null>(null);
  protected readonly duracao = signal<DuracaoCondicao>('ATE_RETIRAR');
  protected readonly rodadas = signal<number | null>(null);
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  protected readonly recusados = signal<ResultadoCondicaoEmLote[] | null>(null);
  protected readonly entregues = signal(0);

  // Rodada
  protected readonly rodada = signal<Rodada | null>(null);
  protected readonly ferido = signal<{ fichaId: number; fila: FilaFicha } | null>(null);
  protected readonly dano = signal<number | null>(null);
  protected readonly aplicados = signal<Record<number, Dano>>({});
  protected readonly perguntando = signal(false);
  private readonly avisados = new Set<Dano>();
  /** Muda a cada troca de jogo: resposta do jogo anterior é descartada */
  private epoca = 0;

  protected readonly comAlgo = computed(() =>
    (this.rodada()?.resultados ?? [])
      .filter((r) => r.avisos.length || r.sairam.length)
      .map((r) => ({ ...r, total: r.avisos.reduce((soma, a) => soma + danoDoAviso(a), 0) })));

  protected readonly porAplicar = computed(() =>
    this.comAlgo().filter((r) => r.total && !this.aplicados()[r.fichaId]).map((r) => r.fichaId));

  constructor() {
    effect(() => {
      for (const [fichaId, dano] of Object.entries(this.aplicados())) {
        if (dano.fila.pendentes() || this.avisados.has(dano)) continue;
        this.avisados.add(dano);
        untracked(() => this.danoGravado.emit(Number(fichaId)));
      }
    });
  }

  ngOnChanges(mudancas: SimpleChanges): void {
    if (!mudancas['jogoId'] || mudancas['jogoId'].firstChange) return;
    this.epoca++;
    this.enviando.set(false);
    this.alvos.set(null);
    this.esquecerRodada();
    this.aplicados.set({});
  }

  abrirAplicar(fichaIds: number[]): void {
    if (this.enviando() || !fichaIds.length) return;
    this.alvos.set(fichaIds);
    this.escolhida.set(null);
    this.recusados.set(null);
    this.erro.set('');
    this.lerLista();
  }

  protected lerLista(): void {
    this.lista.set(null);
    this.erroLista.set(false);
    this.leitura.listCondicoes(this.jogoId).subscribe({
      next: (lista) => this.lista.set(lista),
      error: () => this.erroLista.set(true),
    });
  }

  protected escolher(condicao: CondicaoConfig): void {
    this.escolhida.set(condicao);
    this.duracao.set(condicao.duracaoTipo);
    this.rodadas.set(condicao.duracaoRodadas ?? 1);
  }

  protected aplicar(): void {
    const fichaIds = this.alvos();
    const condicao = this.escolhida();
    if (!fichaIds || !condicao || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set('');
    const epoca = this.epoca;
    this.api.aplicarCondicaoEmLote(this.jogoId, {
      fichaIds,
      condicaoId: condicao.id,
      duracaoTipo: this.duracao(),
      rodadas: this.duracao() === 'RODADAS' ? this.rodadas() : null,
    }).subscribe({
      next: (resultados) => {
        if (epoca !== this.epoca) return;
        this.enviando.set(false);
        const fora = resultados.filter((r) => r.motivo);
        const entregues = resultados.filter((r) => !r.motivo).map((r) => r.fichaId);
        this.aplicou.emit({ entregues, recusados: fora.map((r) => r.fichaId) });
        this.mudou.emit();
        if (fora.length) {
          this.entregues.set(entregues.length);
          this.recusados.set(fora);
          return;
        }
        this.toast.success(`${condicao.nome} aplicada a ${entregues.length}.`);
        this.alvos.set(null);
      },
      error: (e: Falha) => {
        if (epoca !== this.epoca) return;
        this.enviando.set(false);
        // Sem resposta a condição pode ter entrado: repetir somaria o acúmulo
        this.erro.set(e.error?.message
          ?? 'Não deu para confirmar. Confira as condições de cada um antes de tocar de novo.');
        this.mudou.emit();
      },
    });
  }

  protected fecharAplicar(): void {
    if (!this.enviando()) this.alvos.set(null);
  }

  /** Um `acaoId` por toque; o reenvio repete o mesmo */
  avancar(fichaIds: number[]): void {
    if (this.rodada() || !fichaIds.length) return;
    this.aplicados.set({});
    this.enviarRodada({ acaoId: novoId(), fichaIds, passo: 'enviando', repetida: false, resultados: [] });
  }

  protected repetir(): void {
    const rodada = this.rodada();
    if (rodada?.passo === 'falhou') this.enviarRodada({ ...rodada, passo: 'enviando', repetida: true });
  }

  private enviarRodada(rodada: Rodada): void {
    this.rodada.set(rodada);
    const { acaoId, fichaIds } = rodada;
    const epoca = this.epoca;
    this.api.avancarRodada(this.jogoId, { acaoId, fichaIds }).subscribe({
      next: (resultados) => {
        if (epoca !== this.epoca) return;
        this.rodada.set({ ...rodada, passo: 'feito', resultados });
        this.mudou.emit();
      },
      error: (e: Falha) => {
        if (epoca !== this.epoca) return;
        this.rodada.set({
          ...rodada, passo: 'falhou',
          motivo: e.error?.message ?? 'Não deu para confirmar a rodada. Confira a conexão.',
        });
      },
    });
  }

  /** X, Esc, "voltar" do celular e "Entendi": o aviso de dano não volta, então nada dele some sem querer */
  protected tentarFechar(): void {
    if (this.rodada()?.passo === 'enviando') return;
    if (this.perguntando()) this.perguntando.set(false);
    else if (this.ferido()) this.ferido.set(null);
    else if (this.porAplicar().length) this.perguntando.set(true);
    else this.fecharRodada();
  }

  protected fecharRodada(): void {
    this.esquecerRodada();
    this.mudou.emit();
  }

  private esquecerRodada(): void {
    this.perguntando.set(false);
    this.ferido.set(null);
    this.rodada.set(null);
  }

  /** O dano vai pela fila da Sessão: id próprio, guardado no aparelho e repetido sem contar duas vezes */
  protected abrirDano(fichaId: number, total: number): void {
    const fila = this.filas.abrir(fichaId);
    fila.definirFicha({ jogoId: this.jogoId, somenteLeitura: false });
    fila.lerRegras(this.jogoId);
    fila.ler();
    this.dano.set(total);
    this.ferido.set({ fichaId, fila });
  }

  protected confirmarDano(): void {
    const ferido = this.ferido();
    const dano = this.dano();
    if (!ferido || !dano || !ferido.fila.estado()) return;
    const antigas = ferido.fila.recusas();
    ferido.fila.aplicar({ vida: -dano });
    this.aplicados.update((a) => ({ ...a, [ferido.fichaId]: { fila: ferido.fila, valor: -dano, antigas } }));
    this.ferido.set(null);
  }

  protected situacaoDoDano({ fila, valor, antigas }: Dano): string {
    if (fila.situacao() === 'recusada') return `Não salvou. ${fila.mensagem()} Abra a ficha.`;
    const recusa = fila.recusas()
      .find((r) => !antigas.includes(r) && r.acao.tipo === 'VIDA' && r.acao.valor === valor);
    if (recusa) return `Não entrou. ${recusa.motivo}`;
    if (!fila.pendentes()) return 'Dano aplicado.';
    return fila.situacao() === 'sem-conexao' ? 'Sem conexão: o dano ficou guardado neste aparelho.' : 'Salvando o dano…';
  }

  protected nome(fichaId: number): string {
    return this.fichas.find((f) => f.id === fichaId)?.nome ?? 'Personagem';
  }

  protected nomes(ids: number[]): string {
    return ids.map((id) => this.nome(id)).join(', ');
  }

  protected comoNumero(valor: unknown): number | null {
    return Number(valor) || null;
  }
}
