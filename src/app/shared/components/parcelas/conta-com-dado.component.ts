import { ChangeDetectionStrategy, Component, OnDestroy, ViewChild, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { DadoRolado, sortear } from '@core/calculo/sorteio';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { RolagensService } from '@core/services/rolagens.service';
import { IconeDadoComponent } from '@shared/components/dado/icone-dado.component';
import { MesaDeDadosComponent } from '@shared/components/dado/mesa-de-dados.component';
import { menos } from '@shared/sinal-de-menos';

import { DadoDaFicha } from './dado-da-ficha';
import { Parcela } from './parcelas';
import { ParcelasComponent, comSinal } from './parcelas.component';
import { TabelaDoDadoComponent } from './tabela-do-dado.component';
import type { NumeroTocado } from '../acoes-do-numero/acoes-do-numero.component';

export interface ContaAberta {
  nome: string;
  total: number;
  parcelas: Parcela[] | null;
  /** O que o Mestre pode ajustar a partir desta conta */
  numero?: NumeroTocado;
}

/** Quanto esperar o dado antes de mostrar o resultado sem ele */
const PRAZO_MS = 4000;

const somando = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);

interface Lido {
  quem: string;
  total: number;
}

/** O miolo da gaveta: a tabela do dado e de onde vem o número. */
@Component({
  selector: 'app-conta-com-dado',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, IconeDadoComponent, MesaDeDadosComponent, ParcelasComponent, TabelaDoDadoComponent],
  styles: `
    .topo { position: relative; }
    .linha { display: flex; align-items: center; gap: 8px; height: 72px; }
    .frase { flex: 1; min-width: 0; }
    .com-dado .frase { padding-left: 76px; }
    .frase b { font-size: 28px; font-weight: 600; }
    .camada { position: absolute; inset: 0; pointer-events: none; }
    .linha button { min-height: 44px; }
  `,
  template: `
    @if (dado()) {
      <p class="m-0" role="status">{{ aviso() }}</p>
    }
    @if (de(); as dono) {
      <p class="mt-0 mb-2 text-sm text-color-secondary">{{ dono }}</p>
    }
    @if (dado(); as faces) {
      <div class="topo">
        @if (podeRolar()) {
          <div class="linha" [class.com-dado]="rolado()">
            <span class="frase">
              @if (resultado(); as r) {
                <span aria-hidden="true">{{ r.antes }}<b>{{ r.total }}</b></span>
              } @else {
                <span class="text-sm text-color-secondary" [style.visibility]="rolando() ? 'hidden' : null">Ache o número do d{{ faces }}. O total está embaixo.</span>
              }
            </span>
            <button pButton type="button" severity="secondary" [text]="true" class="gap-2"
              [attr.aria-label]="'Rolar d' + faces" (click)="tocar()">
              <app-icone-dado [faces]="faces" /><span>Rolar</span>
            </button>
          </div>
          @if (milagre()) {
            <p class="mt-0 mb-2 font-semibold" aria-hidden="true">Número da sorte!</p>
          }
          <p class="p-hidden-accessible" role="status" data-total>{{ resultado() ? 'Total ' + resultado()!.total + (milagre() ? '. Número da sorte!' : '') : '' }}</p>
        }
        <app-tabela-do-dado [bonus]="conta().total" [faces]="faces" [daFicha]="daFicha()" [chave]="quem()"
          [semFrase]="podeRolar()" [marcada]="resultado() ? rolado()!.valor : null" />
        @if (rolado()) {
          <!-- só quem toca baixa o dado; sem rede, o resultado aparece direto -->
          @defer (on immediate) {
            <app-mesa-de-dados #mesa class="camada" lugar="linha" />
          } @error {
            <span #semDesenho></span>
          }
        }
      </div>
      <h3 class="mt-4 mb-2 text-xl font-semibold">De onde vem o {{ sinal(conta().total) }}</h3>
    }
    <app-parcelas [parcelas]="conta().parcelas" [total]="conta().total" [numero]="conta().nome" [comLigacao]="comLigacao()" />
  `,
})
export class ContaComDadoComponent implements OnDestroy {
  readonly conta = input.required<ContaAberta>();
  readonly dado = input<number | null>(null);
  readonly de = input<string | null>(null);
  readonly daFicha = input<DadoDaFicha | null>(null);
  /** O jogo da ficha: sem ele, ou com ROLAR_DADOS desligada, não há botão */
  readonly jogoId = input<number | null>(null);
  readonly comLigacao = input(false);
  protected readonly sinal = comSinal;
  protected readonly quem = computed(() => JSON.stringify([this.de(), this.conta().nome]));

  /** Só o mesmo número da mesma pessoa "muda"; abrir outro começa do zero */
  protected readonly aviso = linkedSignal<Lido, string>({
    source: () => ({ quem: this.quem(), total: this.conta().total }),
    computation: (agora, antes) => {
      if (antes?.source.quem !== agora.quem) return '';
      if (antes.source.total === agora.total) return antes.value;
      return `Mudou agora: era ${comSinal(antes.source.total)}, ficou ${comSinal(agora.total)}.`;
    },
  });

  // Rolar o dado: nada disto vai ao servidor nem muda a ficha
  private readonly partes = inject(PartesJogoService);
  private readonly rolagens = inject(RolagensService);
  protected readonly podeRolar = computed(() =>
    !!this.dado() && !!this.jogoId() && this.partes.ligada('ROLAR_DADOS', this.jogoId()));

  /** Outro número, outra pessoa ou outro dado do jogo: começa do zero */
  private readonly qual = computed(() => `${this.quem()}|${this.dado()}`);
  protected readonly rolado = linkedSignal<string, DadoRolado | null>({ source: this.qual, computation: () => null });
  protected readonly rolando = linkedSignal<string, boolean>({ source: this.qual, computation: () => false });

  private readonly tabela = signal<TabelaDoDadoComponent | null>(null);
  @ViewChild(TabelaDoDadoComponent) set aTabela(t: TabelaDoDadoComponent | undefined) {
    this.tabela.set(t ?? null);
  }

  private mesa?: MesaDeDadosComponent;
  @ViewChild('mesa') set aMesa(mesa: MesaDeDadosComponent | undefined) {
    this.mesa = mesa;
    if (mesa) this.lancar();
  }
  /** O pedaço do @defer não veio: daqui em diante o resultado sai na hora */
  private falhou = false;
  @ViewChild('semDesenho') set aFalha(marca: unknown) {
    if (!marca) return;
    this.falhou = true;
    this.terminar();
  }

  private vez = 0;
  private prazo?: ReturnType<typeof setTimeout>;

  /** O número da ascensão escolhido na tabela entra na conta, como entra nas casas */
  private readonly daAscensao = computed(() => this.tabela()?.escolha() ?? null);

  protected readonly resultado = computed(() => {
    const dado = this.rolado();
    if (!dado || this.rolando()) return null;
    const somas = [this.daAscensao(), this.conta().total].filter((n): n is number => !!n);
    return {
      antes: somas.length ? `${[dado.valor, ...somas.map(somando)].join(' ')} = ` : '',
      total: menos(somas.reduce((s, n) => s + n, dado.valor)),
    };
  });

  /** O dado do teste deu o número da sorte da ficha */
  protected readonly milagre = computed(() => !!this.resultado() && this.rolado()!.valor === this.daFicha()?.sorte);

  /** O que saiu no dado da ascensão, à espera de o dado parar */
  private pendente: { qual: string; valor: number } | null = null;

  protected tocar(): void {
    // no meio, ou enquanto o dado ainda baixa, o toque só pula para o fim
    if (this.rolando()) {
      this.mesa?.pular();
      return this.terminar();
    }
    const faces = this.dado()!;
    const dado: DadoRolado = { faces, valor: sortear(faces), fora: false };
    // Só o dado do teste vai à mesa: dois não cabem na linha sem cobrir a conta
    const nDados = this.daFicha()?.ascensao?.faces;
    const ascensao: DadoRolado | null = nDados ? { faces: nDados, valor: sortear(nDados), fora: false } : null;
    if (ascensao) this.tabela()?.escolha.set(null);
    this.pendente = ascensao && { qual: this.qual(), valor: ascensao.valor };
    this.vez++;
    this.rolado.set(dado);
    this.registrar(dado, ascensao);
    this.rolando.set(!this.falhou && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    clearTimeout(this.prazo);
    this.prazo = setTimeout(() => this.terminar(), PRAZO_MS);
    // na primeira vez a mesa ainda não existe: quem lança é `aMesa`
    if (this.mesa) this.lancar();
    if (!this.rolando()) this.escolherAscensao();
  }

  private escolherAscensao(): void {
    const saiu = this.pendente;
    this.pendente = null;
    if (saiu && saiu.qual === this.qual()) this.tabela()?.escolha.set(saiu.valor);
  }

  private lancar(): void {
    const dado = this.rolado();
    if (!dado) return;
    const vez = this.vez;
    void this.mesa!.rolar([dado]).then(() => {
      if (vez === this.vez) this.terminar();
    });
    // pulado antes de o desenho chegar: aparece parado
    if (!this.rolando()) this.mesa!.pular();
  }

  private terminar(): void {
    clearTimeout(this.prazo);
    this.rolando.set(false);
    this.escolherAscensao();
  }

  private registrar(dado: DadoRolado, ascensao: DadoRolado | null): void {
    const dados = ascensao ? [dado, ascensao] : [dado];
    // Sem rolar a ascensão, o número escolhido à mão na tabela entra como parcela fixa
    const somas = [ascensao ? null : this.daAscensao(), this.conta().total].filter((n): n is number => !!n);
    const soma = somas.reduce((s, n) => s + n, 0);
    this.rolagens.registrar(
      [`${this.conta().nome}: 1d${dado.faces}`, ...(ascensao ? [`+ 1d${ascensao.faces}`] : []), ...somas.map(somando)].join(' '),
      { dados, soma, total: dados.reduce((s, d) => s + d.valor, soma) },
    );
  }

  ngOnDestroy(): void {
    clearTimeout(this.prazo);
  }
}
