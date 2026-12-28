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
import type { Chamada, Jogada, JogarRequest, VisibilidadeJogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { novoId } from '@features/jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { dadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { Alvo, EscolhaDoTeste, EscolherTesteComponent } from './escolher-teste.component';
import { MesaStore } from './mesa.store';

/** Quanto esperar o servidor antes de oferecer tentar de novo */
const PRAZO_DO_ENVIO_MS = 15_000;
const MESA_ENCERRADA = 'A mesa online está encerrada.';
const AJUSTE_MAXIMO = 99;

/** A janela de rolar na mesa online, de jogador e de Mestre: escolher e rolar. O dado cai fora dela, para todos. */
@Component({
  selector: 'app-rolar-na-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonDirective, InputText, SelectButton, EscolherTesteComponent, JanelaDaCarteiraComponent],
  styles: `
    button, input { min-height: 44px; }
    input { font-size: 16px; }
  `,
  template: `
    @if (!escondida()) {
    <app-janela-da-carteira [titulo]="cabecalho()" [travada]="envio() === 'enviando'" (fechar)="fecharJanela()">
      @if (envio() === 'encerrada') {
        <p class="m-0" role="alert">O Mestre encerrou a mesa.</p>
      } @else if (!alvo()) {
        <app-escolher-teste [escolha]="escolha" (escolher)="escolher($event)" />
      } @else {
        <div class="flex flex-column gap-3">
          @if (formula(); as f) {
            <p class="m-0 text-color-secondary">{{ f }}</p>
          }
          @if (chamada()) {
            <div class="flex align-items-center gap-2">
              <p class="m-0 flex-1">Ajuste do Mestre: {{ sinal(ajuste()) }}</p>
              @if (podeGuardar()) {
                <button pButton type="button" [text]="true" [disabled]="envio() === 'enviando'" (click)="verFicha.emit()">Ver a ficha</button>
              }
            </div>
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
          @if (escolha.tipo() === 'LIVRE') {
            <button pButton type="button" [disabled]="!escolha.livrePronto()" (click)="continuar()">Continuar</button>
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
    }
  `,
})
export class RolarNaMesaComponent {
  readonly jogoId = input.required<number>();
  /** Nulo quando o Mestre rola sem ficha */
  readonly resumo = input<FichaResumo | null>(null);
  readonly fichaId = input<number | null>(null);
  readonly chamada = input<Chamada | null>(null);
  readonly mestre = input(false);
  /** "Digitar por Duda": abre já pedindo o resultado do dado físico */
  readonly comecarNoFisico = input(false);
  readonly rolou = output<Jogada>();
  readonly fechar = output<void>();
  /** Fora da vista, sem perder o que se escolheu e digitou */
  readonly escondida = input(false);
  readonly guardar = output<void>();
  readonly verFicha = output<void>();

  private readonly api = inject(MesaApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(MesaStore);

  protected readonly sinal = comSinal;
  protected readonly visibilidades: { rotulo: string; valor: VisibilidadeJogada }[] = [
    { rotulo: 'Só eu', valor: 'ESCONDIDA' }, { rotulo: 'Só o total', valor: 'SO_TOTAL' }, { rotulo: 'Todos', valor: 'ABERTA' },
  ];

  // Passo 1: o que rolar
  protected readonly escolha = new EscolhaDoTeste(this.resumo, this.jogoId, this.partes);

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
  protected readonly fisico = linkedSignal(() => this.comecarNoFisico());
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

  protected escolher(configId: number): void {
    this.escolhido.set({ tipo: this.escolha.tipo(), configId });
  }

  protected continuar(): void {
    this.escolhido.set(this.escolha.livre());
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

  /** A chamada do jogador ainda por responder não se perde ao fechar */
  protected readonly podeGuardar = computed(() => !!this.chamada() && !this.mestre() && this.envio() !== 'encerrada');

  /** X, toque fora e voltar do celular */
  protected fecharJanela(): void {
    if (this.podeGuardar()) this.guardar.emit();
    else this.sair();
  }

  protected sair(): void {
    this.fechar.emit();
  }
}
