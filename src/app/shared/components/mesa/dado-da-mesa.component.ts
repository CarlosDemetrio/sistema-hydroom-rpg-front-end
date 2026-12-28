import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, InjectionToken, OnInit, ViewChild, computed, effect, inject,
  input, signal, untracked,
} from '@angular/core';

import type { JogadaAVista } from '@core/models/mesa.model';
import { MesaDeDadosComponent } from '@shared/components/dado/mesa-de-dados.component';
import { segredoDaJogada, somaDaJogada } from './conta-da-jogada';
import { destaques } from './destaques';
import { MesaStore } from './mesa.store';

/** Quanto esperar o dado antes de mostrar o resultado sem ele */
const PRAZO_MS = 4000;
/** Quanto o resultado fica na mesa depois de o dado parar */
const NA_TELA_MS = 2500;

/** O desenho em 3D é grande: trocado nos testes */
export const BAIXAR_DESENHO = new InjectionToken<() => Promise<unknown>>('BaixarDesenho', {
  providedIn: 'root',
  factory: () => () => import('@shared/components/dado/desenho-dados'),
});

/**
 * O dado que cai para todos, num de dois lugares: por cima da tela, sem travar o resto ('solto'), ou
 * no centro da mesa desenhada ('centro'), onde fica com o resultado. Só um dos dois tem a jogada de
 * cada vez. Quem mostra a mesa fornece o `MesaStore`.
 */
@Component({
  selector: 'app-dado-da-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MesaDeDadosComponent],
  host: { '[class]': 'lugar()' },
  styles: `
    :host(.solto) {
      position: fixed;
      inset: auto 0 0 0;
      /* acima das barras da tela e do rodapé de uma gaveta: o botão principal fica livre */
      margin-bottom: max(88px, calc(var(--barra-abas-altura, 0px) + var(--barra-acoes-altura, 0px) + 8px));
      z-index: 10000;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }

    .cartao {
      pointer-events: auto;
      cursor: pointer;
      width: min(360px, calc(100vw - 16px));
    }

    /* no computador a mesa de dados tem 400 px e cobriria o meio da tela: aqui, a altura do celular */
    :host(.solto) ::ng-deep app-mesa-de-dados .palco { height: 232px; }

    button { min-width: 44px; min-height: 44px; }

    /* preenche o pano da mesa desenhada */
    :host(.centro) {
      position: absolute;
      inset: 0;
      display: block;
    }

    .toque { position: absolute; inset: 0; cursor: pointer; }

    /*
     * O pano em duas partes que não se encostam: o dado em cima, o texto embaixo. As duas têm
     * tamanho fixo: o texto não cresce para cima do dado, e a mesa de dados, que pula a animação
     * se mudar de tamanho, não muda com a jogada.
     */
    .toque {
      --linha: 18px;
      --total: 40px;
      /* quem, o teste, o total e duas linhas de conta */
      --texto: calc(4 * var(--linha) + var(--total));
      /* por dentro do bordado, que fica a 3,5% do pé do pano */
      --pe: calc(3.5% + 8px);
    }

    .palco-do-centro { position: absolute; inset: 12px 12px calc(var(--pe) + var(--texto)); }
    .palco-do-centro.vazio { visibility: hidden; }

    .resultado {
      position: absolute;
      left: 8%;
      right: 8%;
      bottom: var(--pe);
      height: var(--texto);
      overflow: hidden;
      font-size: 14px;
      line-height: var(--linha);
    }

    .resultado.no-meio {
      --total: 64px;
      top: 0;
      bottom: 0;
      height: auto;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .quem, .teste {
      flex: none;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .quem { font-weight: 600; }
    .total { flex: none; font-size: 35px; font-weight: 600; line-height: var(--total); white-space: nowrap; }
    .no-meio .total { font-size: 56px; }
    .segredo { flex: none; }
    .detalhe, .segredo { color: var(--app-faixa-apoio); }

    /* a conta comprida termina em reticências: inteira, está na lista de jogadas */
    .detalhe {
      flex: none;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
      overflow-wrap: anywhere;
    }

    .detalhe.curto { -webkit-line-clamp: 1; }
    .destaque { color: var(--app-traco); font-weight: 600; }

    .pular {
      position: absolute;
      right: 4px;
      top: 4px;
      border: 1px solid var(--app-traco);
      border-radius: 6px;
      background: var(--app-faixa);
      color: var(--app-faixa-texto);
      font: inherit;
      cursor: pointer;
    }

    /* só para teclado e leitor de tela: à vista quando tem o foco */
    .pular.p-hidden-accessible:focus-visible {
      width: auto;
      height: auto;
      margin: 0;
      clip: auto;
      overflow: visible;
      opacity: 1;
    }

    /* deitado o pano é baixo e largo: o dado de um lado, o resultado do outro, na parte que aparece sem rolar */
    @media (pointer: coarse) and (max-height: 500px) {
      .palco-do-centro { inset: 6px 42% auto 6%; height: min(100% - 12px, 44dvh); }
      .resultado, .resultado.no-meio {
        --total: 40px;
        left: 58%;
        right: 10%;
        top: 6px;
        bottom: auto;
        height: min(100% - 12px, 44dvh);
        display: flex;
        flex-direction: column;
        justify-content: center;
      }
      /* sem dado no pano (ainda nenhuma jogada, ou só o total), o texto volta ao meio */
      .resultado.no-meio { left: 10%; }
      .total, .no-meio .total { font-size: 35px; }
    }

    /* celular deitado fica com as pequenas: o centro e o dado cabem sem rolar */
    @media not all and (pointer: coarse) and (max-height: 500px) {
      @container (min-width: 560px) {
        .toque { --linha: 21px; --total: 48px; --pe: calc(3.5% + 14px); }
        .resultado { font-size: 16px; }
        .resultado.no-meio { --total: 82px; }
        .quem { font-size: 17px; }
        .total { font-size: 42px; }
        .no-meio .total { font-size: 72px; }
      }
    }
  `,
  template: `
    <span class="p-hidden-accessible" role="status">{{ anuncio() }}</span>
    @if (lugar() === 'solto') {
      @if (jogada(); as jogada) {
        <div class="cartao surface-card border-1 surface-border border-round shadow-4 p-2 text-center" (click)="tocar()">
          <div class="flex align-items-center gap-2">
            <span class="flex-1 font-semibold" style="overflow-wrap: anywhere">
              {{ jogada.quem }}@if (titulo(); as t) { · {{ t }} }
            </span>
            <button type="button" class="border-none bg-transparent cursor-pointer text-color-secondary"
              [attr.aria-label]="store.pousou() ? 'Fechar' : 'Pular'"><i class="pi pi-times" aria-hidden="true"></i></button>
          </div>
          @defer (on immediate) {
            <app-mesa-de-dados #mesa />
          } @error {
            <span #semDesenho></span>
          }
          <div class="text-3xl font-semibold">{{ store.pousou() ? jogada.total : '…' }}</div>
          @if (destaque(); as texto) {
            <div class="font-semibold" aria-hidden="true">{{ texto }}</div>
          }
        </div>
      }
    } @else {
      <div class="toque" (click)="tocar()">
        <!-- fora de qualquer @if da jogada: é o que deixa o dado na mesa depois de parar -->
        <div class="palco-do-centro" [class.vazio]="!comDado()">
          @defer (on immediate) {
            <app-mesa-de-dados #mesa lugar="centro" />
          } @error {
            <span #semDesenho></span>
          }
        </div>
        <div class="resultado" [class.no-meio]="!comDado()">
          @if (noMeio(); as r) {
            <div class="quem">{{ r.quem }}</div>
            @if (r.teste) { <div class="teste">{{ r.teste }}</div> }
            <div class="total">{{ r.total }}</div>
            <!-- antes da conta: se o aviso ocupar as duas linhas, é a conta que sai -->
            @if (r.segredo) { <div class="segredo">{{ r.segredo }}</div> }
            @if (r.conta) {
              <div class="detalhe" [class.curto]="r.segredo">
                @if (r.destaque) { <span class="destaque">{{ r.destaque }}</span> · }
                {{ r.conta }}
              </div>
            }
          } @else {
            <div class="quem">Nenhuma jogada ainda</div>
            <div class="detalhe">O Mestre chama quem rola.</div>
          }
        </div>
        @if (jogada() && !store.pousou()) {
          <button type="button" class="pular p-hidden-accessible">Pular</button>
        }
      </div>
    }
  `,
})
export class DadoDaMesaComponent implements OnInit {
  protected readonly store = inject(MesaStore);
  private readonly baixar = inject(BAIXAR_DESENHO);

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly lugar = input<'solto' | 'centro'>('solto');
  /** Há uma janela por cima da mesa: o dado cai por cima da tela */
  readonly coberta = input(false);

  /** Só um dos dois lugares tem a jogada */
  protected readonly jogada = computed(() =>
    (this.lugar() === 'centro') === this.store.noCentro() ? this.store.atual() : null);

  private readonly aVista = signal(false);
  private observador?: IntersectionObserver;
  /** Do dado que está no pano */
  private readonly naToalha = signal<string | null>(null);
  protected readonly comDado = computed(() => this.naToalha() !== null && this.store.ultima()?.id === this.naToalha());

  /** O que o centro diz da jogada da vez ou da última */
  protected readonly noMeio = computed(() => {
    const j = this.store.ultima();
    if (!j) return null;
    const rolando = this.store.atual()?.id === j.id && !this.store.pousou();
    const vista = j.soTotal ? null : j;
    const tudo = rolando ? null : vista;
    return {
      quem: j.quem,
      teste: vista?.titulo,
      total: rolando ? '…' : j.total,
      conta: tudo ? somaDaJogada(tudo) + (tudo.fisico ? ' · dado físico' : '') : '',
      destaque: tudo ? destaques(tudo).join(' · ') : '',
      segredo: tudo ? segredoDaJogada(tudo) : null,
    };
  });

  private readonly id = computed(() => this.jogada()?.id ?? null);
  private readonly aberta = computed(() => !!this.store.estado()?.aberta);
  protected readonly titulo = computed(() => {
    const j = this.jogada();
    return j && !j.soTotal ? j.titulo : null;
  });
  /** Só com o dado parado: antes, entregaria o que saiu */
  protected readonly destaque = computed(() => {
    const j = this.jogada();
    return j && !j.soTotal && this.store.pousou() ? destaques(j).join(' · ') : '';
  });
  protected readonly anuncio = computed(() => {
    const j = this.jogada();
    if (!j) return '';
    if (!this.store.pousou()) return `${j.quem} está rolando…`;
    const extra = this.destaque();
    return `${j.quem} rolou ${this.titulo() ?? ''}: ${j.total}${extra ? `. ${extra}` : ''}`;
  });

  private readonly mesa = signal<MesaDeDadosComponent | undefined>(undefined);
  @ViewChild('mesa') set aMesa(mesa: MesaDeDadosComponent | undefined) {
    this.mesa.set(mesa);
  }
  private readonly semDesenho = signal(false);
  @ViewChild('semDesenho') set aFalha(marca: unknown) {
    this.semDesenho.set(!!marca);
  }

  private prazo?: ReturnType<typeof setTimeout>;
  private saida?: ReturnType<typeof setTimeout>;

  constructor() {
    // Ao entrar já baixa, para a primeira jogada não atrasar
    effect(() => {
      if (this.aberta()) untracked(() => void this.baixar().catch(() => undefined));
    });
    effect(() => {
      const id = this.id();
      clearTimeout(this.prazo);
      clearTimeout(this.saida);
      if (id) this.prazo = setTimeout(() => this.store.pousar(id), PRAZO_MS);
    });
    effect(() => {
      const id = this.id();
      const mesa = this.mesa();
      if (id && mesa) untracked(() => this.lancar(id, mesa));
    });
    // O pedaço do @defer não veio: o resultado sai na hora
    effect(() => {
      const id = this.id();
      if (id && this.semDesenho()) queueMicrotask(() => this.store.pousar(id));
    });
    effect(() => {
      if (this.lugar() === 'centro') this.store.noCentro.set(this.aVista() && !this.coberta());
    });
    // Sai o 3D do centro (ou volta parado o da última, se ela já caiu) quando o dado vai para o cartão, ou quando a jogada mostrada passa a ser outra, sem animação
    effect(() => {
      if (this.lugar() !== 'centro') return;
      const noPano = this.naToalha();
      const velho = noPano !== null && !this.store.atual() && this.store.ultima()?.id !== noPano;
      if (this.store.noCentro() && !velho) return;
      const mesa = this.mesa();
      untracked(() => {
        const ultima = this.store.ultima();
        if (velho && mesa && ultima && !ultima.soTotal && this.store.voltaDepoisDe(noPano)) {
          void this.desenhar(ultima, mesa);
          mesa.pular();
          return;
        }
        mesa?.limpar();
        this.naToalha.set(null);
      });
    });
    // Parou sem desenho (aparelho sem 3D): o total vai para o meio
    effect(() => {
      const id = this.id();
      const mesa = this.mesa();
      if (!id || !mesa || !this.store.pousou() || this.lugar() !== 'centro') return;
      void mesa.desenhado().then((tem) => {
        if (!tem && untracked(this.naToalha) === id) this.naToalha.set(null);
      });
    });
    effect(() => {
      const id = this.id();
      if (!id || !this.store.pousou()) return;
      clearTimeout(this.prazo);
      this.saida = setTimeout(() => this.store.concluir(id), NA_TELA_MS);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.prazo);
      clearTimeout(this.saida);
      this.observador?.disconnect();
      // O centro devolve o dado ao cartão; sem o cartão, ninguém pousaria o dado
      if (this.lugar() === 'centro') this.store.noCentro.set(false);
      else this.store.esvaziar();
    });
  }

  /** Só o centro precisa saber se está à vista; sem o observador no navegador, conta como à vista */
  ngOnInit(): void {
    if (this.lugar() !== 'centro') return;
    if (typeof IntersectionObserver !== 'function') return this.aVista.set(true);
    this.observador = new IntersectionObserver((entradas) => {
      const e = entradas.at(-1)!;
      this.aVista.set(e.isIntersecting && e.intersectionRatio >= 0.5);
    }, { threshold: 0.5 });
    this.observador.observe(this.elemento.nativeElement);
  }

  protected tocar(): void {
    const id = this.id();
    if (!id) return;
    if (this.store.pousou()) return this.store.concluir(id);
    this.mesa()?.pular();
    this.store.pousar(id);
  }

  private lancar(id: string, mesa: MesaDeDadosComponent): void {
    const jogada = this.jogada();
    if (!jogada || jogada.soTotal) return;
    const primeira = this.store.lancar(id);
    void this.desenhar(jogada, mesa).then(() => this.store.pousar(id));
    // Já visto no outro lugar, ou pulado antes de o desenho chegar: o dado aparece parado
    if (!primeira || this.store.pousou()) mesa.pular();
  }

  private desenhar(jogada: JogadaAVista, mesa: MesaDeDadosComponent): Promise<void> {
    if (this.lugar() === 'centro') this.naToalha.set(jogada.id);
    return mesa.rolar(jogada.dados.map((d) => ({ faces: d.faces, valor: d.valor, fora: false })));
  }
}
