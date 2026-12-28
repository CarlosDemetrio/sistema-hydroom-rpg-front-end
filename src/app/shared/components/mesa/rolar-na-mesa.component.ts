import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { SelectButton } from 'primeng/selectbutton';
import { timeout } from 'rxjs';

import type { FichaResumo } from '@core/models/ficha.model';
import type { Chamada, DadosLivres, Jogada, JogarRequest, TipoJogada, VisibilidadeJogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { novoId } from '@features/jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { dadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { MesaStore } from './mesa.store';

/** Quanto esperar o servidor antes de oferecer tentar de novo */
const PRAZO_DO_ENVIO_MS = 15_000;
const MESA_ENCERRADA = 'A mesa online está encerrada.';
const FACES = [4, 6, 8, 10, 12, 20, 100, 1000];
const MAXIMO_DE_DADOS = 30;
const AJUSTE_MAXIMO = 99;
const SOMA_MAXIMA = 999;

/** O que vai ser rolado */
interface Alvo {
  tipo: TipoJogada;
  configId?: number;
  livre?: DadosLivres;
  titulo?: string;
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** A janela de rolar na mesa online, de jogador e de Mestre: escolher e rolar. O dado cai fora dela, para todos. */
@Component({
  selector: 'app-rolar-na-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonDirective, InputText, SelectButton, JanelaDaCarteiraComponent],
  styles: `
    button, input { min-height: 44px; }
    input { font-size: 16px; }
    .dados { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .lista { max-height: 40dvh; overflow-y: auto; }
  `,
  template: `
    <app-janela-da-carteira [titulo]="cabecalho()" [travada]="envio() === 'enviando'" (fechar)="sair()">
      @if (envio() === 'encerrada') {
        <p class="m-0" role="alert">O Mestre encerrou a mesa.</p>
      } @else if (!alvo()) {
        <div class="flex flex-column gap-3">
          @if (opcoes().length > 1) {
            <p-selectbutton [fluid]="true" aria-label="O que rolar" [options]="opcoes()" optionLabel="rotulo" optionValue="valor"
              [allowEmpty]="false" [ngModel]="tipo()" (ngModelChange)="tipo.set($event)" />
          }
          @if (tipo() === 'LIVRE') {
            <div class="dados">
              @for (faces of todasAsFaces; track faces) {
                <button pButton type="button" severity="secondary" [outlined]="true" [attr.aria-label]="'Juntar um d' + faces"
                  (click)="juntar(faces)">d{{ faces }}</button>
              }
            </div>
            @if (grupos().length) {
              <div class="flex flex-wrap gap-2">
                @for (g of grupos(); track g.faces) {
                  <button pButton type="button" severity="secondary" class="gap-2"
                    [attr.aria-label]="'Tirar um d' + g.faces + ', tem ' + g.quantos" (click)="tirar(g.faces)">
                    <span>{{ g.quantos }}d{{ g.faces }}</span><i class="pi pi-minus" aria-hidden="true"></i>
                  </button>
                }
              </div>
            }
            <label class="flex flex-column gap-2">
              <span class="font-semibold">Somar ao total</span>
              <input pInputText type="number" class="w-full" aria-label="Somar ao total" [value]="soma()"
                (input)="soma.set($any($event.target).value)" />
            </label>
            <label class="flex flex-column gap-2">
              <span class="font-semibold">Para quê?</span>
              <input pInputText type="text" class="w-full" aria-label="Para quê?" maxlength="40" placeholder="dano"
                [value]="paraQue()" (input)="paraQue.set($any($event.target).value)" />
            </label>
          } @else {
            <input pInputText type="search" inputmode="search" class="w-full"
              [placeholder]="buscaRotulo()" [attr.aria-label]="buscaRotulo()"
              [value]="busca()" (input)="busca.set($any($event.target).value)" />
            <div class="lista flex flex-column gap-2">
              @for (n of achados(); track n.configId) {
                <button pButton type="button" severity="secondary" [outlined]="true" class="flex-shrink-0 justify-content-between gap-2"
                  [attr.aria-label]="n.nome + ' ' + sinal(n.total)" (click)="escolher(n.configId)">
                  <span class="text-left">{{ n.nome }}</span><b>{{ sinal(n.total) }}</b>
                </button>
              } @empty {
                <p class="m-0 text-color-secondary">Nada com "{{ busca() }}"</p>
              }
            </div>
          }
        </div>
      } @else {
        <div class="flex flex-column gap-3">
          @if (formula(); as f) {
            <p class="m-0 text-color-secondary">{{ f }}</p>
          }
          @if (chamada()) {
            <p class="m-0">Ajuste do Mestre: {{ sinal(ajuste()) }}</p>
          } @else {
            <div class="flex align-items-center gap-3">
              <span class="flex-1 font-semibold">Ajuste</span>
              <button pButton type="button" severity="secondary" aria-label="Menos um no ajuste" style="min-width: 44px"
                [disabled]="travado()" (click)="ajustar(-1)">−1</button>
              <output class="text-xl font-semibold text-center" style="min-width: 3rem">{{ sinal(ajuste()) }}</output>
              <button pButton type="button" severity="secondary" aria-label="Mais um no ajuste" style="min-width: 44px"
                [disabled]="travado()" (click)="ajustar(1)">+1</button>
            </div>
          }
          @if (mestre() && !chamada()) {
            <div class="flex flex-column gap-2">
              <span class="font-semibold" id="quem-ve">Quem vê</span>
              <p-selectbutton [fluid]="true" ariaLabelledBy="quem-ve" [options]="visibilidades" optionLabel="rotulo" optionValue="valor"
                [allowEmpty]="false" [disabled]="travado()" [ngModel]="visibilidade()" (ngModelChange)="visibilidade.set($event)" />
              <small class="text-color-secondary">{{ visibilidade() === 'ABERTA'
                ? 'À vista: todos veem os dados e o bônus.' : 'Você pode mostrar depois.' }}</small>
            </div>
          }
          @if (comFisico()) {
            @for (d of aDigitar(); track $index) {
              <label class="flex align-items-center gap-3">
                <span class="flex-1 font-semibold">{{ d.nome }}</span>
                <input pInputText type="text" inputmode="numeric" autocomplete="off" class="text-center" style="width: 6rem"
                  [attr.aria-label]="d.nome" [disabled]="travado()" [value]="valores()[$index] || ''"
                  (input)="digitar($index, $any($event.target).value)" />
              </label>
            }
          }
          @if (envio() === 'semResposta') {
            <p class="m-0" role="alert">Sem resposta do servidor. Tentar de novo não rola outra vez.</p>
          } @else if (recusa(); as texto) {
            <p class="m-0" role="alert">{{ texto }}</p>
          }
        </div>
      }

      <div rodape class="flex justify-content-end flex-wrap gap-2">
        @if (envio() === 'encerrada') {
          <button pButton type="button" (click)="sair()">Fechar</button>
        } @else if (!alvo()) {
          @if (tipo() === 'LIVRE') {
            <button pButton type="button" [disabled]="!livrePronto()" (click)="continuar()">Continuar</button>
          }
        } @else {
          @if (!chamada()) {
            <button pButton type="button" severity="secondary" [text]="true" class="mr-auto" [disabled]="travado()"
              (click)="voltar()">Voltar</button>
          }
          @if (envio() === 'semResposta') {
            <button pButton type="button" (click)="enviar()">Tentar de novo</button>
          } @else {
            @if (podeSortear()) {
              <button pButton type="button" severity="secondary" [outlined]="true" [disabled]="travado()"
                (click)="fisico.set(!fisico())">{{ fisico() ? 'Rolar no aplicativo' : 'Digitar dado físico' }}</button>
            }
            <button pButton type="button" [loading]="envio() === 'enviando'"
              [disabled]="travado() || (comFisico() && !fisicosProntos())" (click)="rolar()">
              {{ comFisico() ? 'Enviar resultado' : 'Rolar' }}
            </button>
          }
        }
      </div>
    </app-janela-da-carteira>
  `,
})
export class RolarNaMesaComponent {
  readonly jogoId = input.required<number>();
  /** Nulo quando o Mestre rola sem ficha */
  readonly resumo = input<FichaResumo | null>(null);
  readonly fichaId = input<number | null>(null);
  readonly chamada = input<Chamada | null>(null);
  readonly mestre = input(false);
  readonly rolou = output<Jogada>();
  readonly fechar = output<void>();

  private readonly api = inject(MesaApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(MesaStore);

  protected readonly sinal = comSinal;
  protected readonly todasAsFaces = FACES;
  protected readonly visibilidades: { rotulo: string; valor: VisibilidadeJogada }[] = [
    { rotulo: 'Só eu', valor: 'ESCONDIDA' }, { rotulo: 'Só o total', valor: 'SO_TOTAL' }, { rotulo: 'Todos', valor: 'ABERTA' },
  ];

  // Passo 1: o que rolar
  private readonly comTestes = computed(() => this.partes.dadoDosTestes(this.jogoId()) !== null);
  private readonly aptidoes = computed(() => (this.comTestes() && this.partes.ligada('APTIDOES', this.jogoId())
    ? (this.resumo()?.origens?.aptidoes ?? []).filter((n) => n.configId !== null) : []));
  private readonly bonus = computed(() => (this.comTestes()
    ? (this.resumo()?.origens?.bonus ?? []).filter((n) => n.configId !== null) : []));
  protected readonly opcoes = computed(() => [
    ...(this.aptidoes().length ? [{ rotulo: 'Aptidão', valor: 'APTIDAO' as TipoJogada }] : []),
    ...(this.bonus().length ? [{ rotulo: 'Bônus', valor: 'BONUS' as TipoJogada }] : []),
    { rotulo: 'Dados', valor: 'LIVRE' as TipoJogada },
  ]);
  protected readonly tipo = linkedSignal<TipoJogada>(() => this.opcoes()[0].valor);
  protected readonly busca = linkedSignal({ source: this.tipo, computation: () => '' });
  protected readonly buscaRotulo = computed(() => (this.tipo() === 'BONUS' ? 'Buscar bônus' : 'Buscar aptidão'));
  protected readonly achados = computed(() => {
    const termo = semAcento(this.busca().trim());
    return (this.tipo() === 'BONUS' ? this.bonus() : this.aptidoes()).filter((n) => semAcento(n.nome).includes(termo));
  });

  protected readonly grupos = signal<DadosLivres['grupos']>([]);
  protected readonly soma = signal('');
  protected readonly paraQue = signal('');
  protected readonly livrePronto = computed(() => {
    const soma = Number(this.soma() || 0);
    return this.grupos().length > 0 && Number.isInteger(soma) && Math.abs(soma) <= SOMA_MAXIMA;
  });

  // Passo 2: rolar
  private readonly escolhido = signal<Alvo | null>(null);
  protected readonly alvo = computed<Alvo | null>(() => {
    const c = this.chamada();
    return c ? { tipo: c.tipo, configId: c.configId, livre: c.livre } : this.escolhido();
  });
  /** O teste na ficha; nulo em dados livres e quando o resumo não veio */
  private readonly numero = computed(() => {
    const alvo = this.alvo();
    if (!alvo || alvo.tipo === 'LIVRE') return null;
    const lista = this.resumo()?.origens?.[alvo.tipo === 'BONUS' ? 'bonus' : 'aptidoes'];
    return lista?.find((n) => n.configId === alvo.configId) ?? null;
  });
  protected readonly cabecalho = computed(() => {
    const alvo = this.alvo();
    if (!alvo) return 'Rolar';
    const nome = this.chamada()?.titulo ?? this.numero()?.nome ?? alvo.titulo ?? 'Dados';
    const bonus = alvo.tipo === 'LIVRE' ? alvo.livre?.soma || null : (this.numero()?.total ?? null);
    return bonus === null ? nome : `${nome} ${comSinal(bonus)}`;
  });
  protected readonly formula = computed(() =>
    this.alvo()?.livre?.grupos.map((g) => `${g.quantos}d${g.faces}`).join(' + ') ?? null);

  protected readonly ajuste = linkedSignal(() => this.chamada()?.ajuste ?? 0);
  protected readonly visibilidade = signal<VisibilidadeJogada>('ESCONDIDA');
  protected readonly fisico = signal(false);
  protected readonly valores = linkedSignal<Alvo | null, string[]>({ source: this.alvo, computation: () => [] });
  protected readonly podeSortear = computed(() => this.partes.ligada('ROLAR_DADOS', this.jogoId()));
  protected readonly comFisico = computed(() => this.fisico() || !this.podeSortear());

  /** Os dados que o servidor espera, na ordem dele */
  protected readonly aDigitar = computed(() => {
    const alvo = this.alvo();
    if (!alvo) return [];
    if (alvo.tipo === 'LIVRE') {
      return (alvo.livre?.grupos ?? []).flatMap((g) =>
        Array.from({ length: g.quantos }, () => ({ nome: `d${g.faces}`, faces: g.faces })));
    }
    const faces = this.partes.dadoDosTestes(this.jogoId()) ?? 20;
    const ascensao = dadoDaFicha(this.resumo(), false)?.ascensao;
    return [{ nome: `d${faces}`, faces }, ...(ascensao ? [{ nome: ascensao.nome, faces: ascensao.faces }] : [])];
  });
  protected readonly fisicosProntos = computed(() => this.aDigitar().every((d, i) => {
    const valor = Number(this.valores()[i]);
    return Number.isInteger(valor) && valor >= 1 && valor <= d.faces;
  }));

  // Envio
  protected readonly envio = signal<'parado' | 'enviando' | 'semResposta' | 'encerrada'>('parado');
  /** Sem a resposta, mudar a escolha com a mesma chave enganaria a pessoa */
  protected readonly travado = computed(() => this.envio() === 'enviando' || this.envio() === 'semResposta');
  protected readonly recusa = signal<string | null>(null);
  private pedido: JogarRequest | null = null;

  protected juntar(faces: number): void {
    const grupos = this.grupos();
    if (grupos.reduce((s, g) => s + g.quantos, 0) >= MAXIMO_DE_DADOS) return;
    const quantos = (grupos.find((g) => g.faces === faces)?.quantos ?? 0) + 1;
    this.grupos.set([...grupos.filter((g) => g.faces !== faces), { faces, quantos }].sort((a, b) => a.faces - b.faces));
  }

  protected tirar(faces: number): void {
    this.grupos.update((grupos) => grupos
      .map((g) => (g.faces === faces ? { faces, quantos: g.quantos - 1 } : g))
      .filter((g) => g.quantos > 0));
  }

  protected escolher(configId: number | null): void {
    this.escolhido.set({ tipo: this.tipo(), configId: configId! });
  }

  protected continuar(): void {
    this.escolhido.set({
      tipo: 'LIVRE',
      livre: { grupos: this.grupos(), soma: Number(this.soma() || 0) },
      titulo: this.paraQue().trim() || undefined,
    });
  }

  protected voltar(): void {
    this.escolhido.set(null);
    this.recusa.set(null);
  }

  protected ajustar(passo: number): void {
    this.ajuste.update((n) => Math.max(-AJUSTE_MAXIMO, Math.min(AJUSTE_MAXIMO, n + passo)));
  }

  protected digitar(indice: number, valor: string): void {
    const valores = [...this.valores()];
    valores[indice] = valor;
    this.valores.set(valores);
  }

  /** Um toque, uma chave. Bônus e total são do servidor: não vão no pedido. */
  protected rolar(): void {
    const alvo = this.alvo()!;
    const chamada = this.chamada();
    this.pedido = {
      chave: novoId(),
      fichaId: this.fichaId() ?? undefined,
      tipo: alvo.tipo,
      configId: alvo.configId,
      livre: alvo.livre,
      titulo: alvo.titulo,
      ajuste: this.ajuste(),
      fisicos: this.comFisico() ? this.aDigitar().map((_, i) => Number(this.valores()[i])) : undefined,
      // Com chamada é sempre à vista, e o jogador nunca escolhe
      visibilidade: this.mestre() && !chamada ? this.visibilidade() : undefined,
      pedidoId: chamada?.id,
    };
    // O que não se usa fica fora do pedido
    this.pedido = JSON.parse(JSON.stringify(this.pedido)) as JogarRequest;
    this.enviar();
  }

  protected enviar(): void {
    this.envio.set('enviando');
    this.recusa.set(null);
    this.api.jogar(this.jogoId(), this.pedido!)
      .pipe(timeout(PRAZO_DO_ENVIO_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (jogada) => this.entregar(jogada),
        error: (erro: unknown) => this.recusar(erro),
      });
  }

  private recusar(erro: unknown): void {
    // Prazo, rede ou erro do servidor: pode ter gravado. Só a mesma chave é segura.
    if (!(erro instanceof HttpErrorResponse) || erro.status === 0 || erro.status >= 500) {
      this.envio.set('semResposta');
      return;
    }
    const texto: string = erro.error?.message ?? 'Não foi possível rolar.';
    this.envio.set(erro.status === 409 && texto === MESA_ENCERRADA ? 'encerrada' : 'parado');
    this.recusa.set(texto);
  }

  /** Quem anima é a mesa, igual em todos os aparelhos: a janela só entrega e fecha */
  private entregar(jogada: Jogada): void {
    this.store.receber(jogada);
    this.rolou.emit(jogada);
    this.sair();
  }

  protected sair(): void {
    this.fechar.emit();
  }
}
