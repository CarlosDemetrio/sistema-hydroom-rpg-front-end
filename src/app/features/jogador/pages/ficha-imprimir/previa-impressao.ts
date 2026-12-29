import {
  afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, Directive, effect, ElementRef, inject, Input,
  Signal, signal, untracked, ViewChild, WritableSignal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

import { aparelho, InstalarService } from '@core/services/instalar.service';
import { ThemeService } from '@services/theme.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { desenhos } from '@shared/components/tema/desenhos';
import { coresDoPapel } from './cores-do-papel';
import { paginar } from './paginar';
import { guardarPreferencias, lerPreferencias, Preferencias } from './preferencias';

/** Largura do A4 em px do CSS */
const LARGURA_DA_FOLHA = 794;
/** Imagem lenta não segura a folha */
const ESPERA_PELO_RETRATO_MS = 3000;
/** Quem abre a janela de impressão avisa bem antes disto */
const ESPERA_PELA_IMPRESSAO_MS = 1500;

const COMO_IMPRIMIR = {
  iphone: {
    pdf: 'Para salvar em PDF: na tela de impressão, toque em Compartilhar e em Salvar em Arquivos.',
    falhou: 'Não abriu? Abra esta página no Safari, toque em Compartilhar e em Imprimir.',
  },
  android: {
    pdf: 'Para salvar em PDF: na tela de impressão, troque a impressora por Salvar como PDF.',
    falhou: 'Não abriu? Abra esta página no Chrome, toque nos três pontos, em Compartilhar e em Imprimir.',
  },
  computador: {
    pdf: 'Para salvar em PDF, escolha Salvar como PDF no lugar da impressora.',
    falhou: 'A janela de impressão não abriu. Use Ctrl+P no Windows ou Cmd+P no Mac.',
  },
};

type ComoImprimir = (typeof COMO_IMPRIMIR)['iphone'];

/** A tela em volta das folhas, e o que muda quando ela vai para o papel */
export const ESTILO_DA_PREVIA = `
    /* A folha já traz a própria margem; sem a do navegador, ele também não imprime endereço nem data */
    @page { size: A4; margin: 0; }

    .previa-impressao { display: block; min-height: 100dvh; background: var(--app-fundo); color: var(--app-texto); }
    .previa-impressao .topo-da-tela {
      position: sticky; top: 0; z-index: 2;
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px;
      padding: max(8px, env(safe-area-inset-top)) 14px 8px;
      background: var(--app-cartao); border-bottom: 1px solid var(--app-linha);
    }
    .previa-impressao .topo-da-tela .total { margin-left: auto; color: var(--app-apagado); }
    .previa-impressao .topo-da-tela .p-button { min-height: 44px; }
    .previa-impressao :is(.recado, .aviso) { max-width: 736px; margin: 0 auto; padding: 14px; }
    .previa-impressao .opcao, .p-drawer .opcao { min-height: 44px; cursor: pointer; }
    .previa-impressao .mesa { display: flex; align-items: flex-start; justify-content: center; gap: 21px; padding: 21px 14px; }
    .previa-impressao aside.opcoes {
      flex: 0 0 18rem; position: sticky; top: 82px; padding: 14px;
      background: var(--app-cartao); border-radius: var(--p-content-border-radius);
    }
    .previa-impressao .area { flex: 0 1 794px; min-width: 0; }
    .previa-impressao .folhas .a4 { margin-bottom: 21px; box-shadow: 0 1px 6px rgb(0 0 0 / .3); }
    /* Fora da vista, mas com tamanho: é aqui que se mede o que cabe */
    .previa-impressao .molde { position: absolute; top: 0; left: -300mm; width: 210mm; visibility: hidden; }
    @media (max-width: 767.98px) {
      .previa-impressao .mesa { padding: 14px 14px 96px; }
    }

    @media print {
      .previa-impressao { min-height: 0; background: #fff; }
      .previa-impressao :is(.topo-da-tela, .recado, .aviso, aside, .molde, app-escolha-do-modelo, app-barra-acoes, p-drawer), body > .p-drawer-mask, body > .p-drawer { display: none !important; }
      .previa-impressao .mesa { display: block; padding: 0; }
      .previa-impressao .folhas { zoom: 1 !important; }
      /* Um milímetro a menos: arredondada para cima, a folha abriria outra em branco */
      .previa-impressao .folhas .a4 { height: 296mm; margin: 0; box-shadow: none; break-after: page; break-inside: avoid; }
      .previa-impressao .folhas .a4:last-child { break-after: auto; }

      /* A altura e o corte do app não podem valer no papel, senão some o que passa da primeira folha */
      html:has(.previa-impressao), html:has(.previa-impressao) :is(body, app-root) {
        min-height: 0; height: auto; overflow: visible; background: #fff;
        padding: 0 !important; margin: 0 !important; /* a folga da barra de ações abriria uma folha em branco */
        color-scheme: light !important; /* sem ele a margem do papel sai escura no tema escuro */
      }
      html:has(.previa-impressao) :is(p-toast, app-aviso-acordando, app-aviso-versao, app-passos-instalar) { display: none; }
    }
`;

/** O que fazer para salvar em PDF e quando a impressão do aparelho não abre */
@Component({
  selector: 'app-como-imprimir',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule],
  template: `
    @if (texto) {
      <div class="recado" role="status">
        <p-message severity="secondary" icon="pi pi-print">
          <span class="block">{{ texto.pdf }}</span>
          <span class="block">{{ texto.falhou }}</span>
          @if (instalado) {
            <p-button [label]="copiado() ? 'Endereço copiado' : 'Copiar o endereço desta página'" icon="pi pi-copy" severity="secondary"
              [text]="true" (onClick)="copiarEndereco()" />
          }
        </p-message>
      </div>
    }
  `,
})
export class ComoImprimirComponent {
  @Input() texto: ComoImprimir | null = null;
  protected readonly instalado = inject(InstalarService).instalado();
  protected readonly copiado = signal(false);

  protected async copiarEndereco(): Promise<void> {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copiado.set(true);
    } catch {
      this.copiado.set(false);
    }
  }
}

/**
 * O que a ficha preenchida e a vazia têm em comum: repartir o molde em folhas, a prévia no tamanho da
 * tela, a tinta e a impressão. A tela traz no template #area, #folhas, #molde, #bancada, #capa e #outra.
 */
@Directive()
export abstract class PreviaImpressao {
  private readonly tema = inject(ThemeService);
  protected readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);
  protected readonly desenho = desenhos;

  @ViewChild('molde') private molde?: ElementRef<HTMLElement>;
  @ViewChild('bancada') private bancada?: ElementRef<HTMLElement>;
  @ViewChild('folhas') private folhas?: ElementRef<HTMLElement>;
  @ViewChild('area') private area?: ElementRef<HTMLElement>;
  @ViewChild('capa') private capa?: ElementRef<HTMLElement>;
  @ViewChild('outra') private outra?: ElementRef<HTMLElement>;

  /** O que está no molde; lê os sinais que pedem folhas novas. Nulo enquanto não há o que mostrar */
  protected abstract conteudo(): unknown;
  protected abstract readonly nomeDoPdf: Signal<string | null>;
  protected abstract readonly completa: WritableSignal<boolean>;

  protected readonly preferidas = lerPreferencias();
  protected readonly tinta = signal(this.preferidas.tinta);
  /** De qual folha é a escolha entre Resumida e Completa */
  protected abstract readonly caso: keyof Preferencias['completa'];
  protected readonly cores = computed(() => {
    this.tema.temaId();
    return coresDoPapel(this.tinta());
  });
  protected readonly recorte = computed(() => `path('${desenhos().forma}')`);

  /** Quantas folhas a prévia tem; zero enquanto não ficou pronta */
  protected readonly total = signal(0);
  protected readonly pronta = computed(() => this.total() > 0);
  protected readonly zoom = signal(1);
  protected readonly opcoesAbertas = signal(false);
  protected readonly ajuda = signal<(typeof COMO_IMPRIMIR)['iphone'] | null>(null);
  protected readonly acaoImprimir = computed(() => ({
    id: 'imprimir',
    rotulo: 'Imprimir ou salvar em PDF',
    icone: 'pi pi-print',
    carregando: !this.pronta(),
    executar: () => this.imprimir(),
  }));

  private montagem = 0;
  private observador?: ResizeObserver;

  constructor() {
    afterRenderEffect(() => {
      const folha = this.conteudo();
      this.cores();
      this.completa();
      untracked(() => (folha ? void this.montar() : this.desmontar()));
    });
    this.destroyRef.onDestroy(() => this.desmontar());

    // O navegador dá ao PDF o nome da página: aqui, o da ficha
    const titulo = inject(Title);
    const doApp = titulo.getTitle();
    effect(() => titulo.setTitle(this.nomeDoPdf() ?? doApp));
    this.destroyRef.onDestroy(() => titulo.setTitle(doApp));
  }

  protected mudarTinta(tinta: boolean): void {
    this.tinta.set(tinta);
    guardarPreferencias({ ...lerPreferencias(), tinta });
  }

  protected mudarModelo(completa: boolean): void {
    this.completa.set(completa);
    const guardadas = lerPreferencias();
    guardarPreferencias({ ...guardadas, completa: { ...guardadas.completa, [this.caso]: completa } });
  }

  /** As medidas só valem com a letra do tema e a imagem já carregadas */
  private async montar(): Promise<void> {
    const montagem = ++this.montagem;
    this.acompanharLargura();
    const esperas: Promise<unknown>[] = [];
    if (document.fonts) esperas.push(document.fonts.ready);
    const retrato = this.capa?.nativeElement.querySelector('img');
    if (retrato && !retrato.complete && retrato.decode) {
      esperas.push(Promise.race([
        retrato.decode().catch(() => undefined),
        new Promise((segue) => setTimeout(segue, ESPERA_PELO_RETRATO_MS)),
      ]));
    }
    if (esperas.length) await Promise.all(esperas);
    if (montagem !== this.montagem || !this.molde || !this.bancada || !this.folhas) return;

    const folhas = paginar(this.molde.nativeElement, this.bancada.nativeElement, (primeira) =>
      (primeira ? this.capa! : this.outra!).nativeElement.cloneNode(true) as HTMLElement);
    this.folhas.nativeElement.replaceChildren(...folhas);
    this.total.set(folhas.length);
  }

  private desmontar(): void {
    this.montagem++;
    this.observador?.disconnect();
    this.observador = undefined;
    this.total.set(0);
  }

  /** No celular a folha inteira aparece, reduzida para a largura da tela */
  private acompanharLargura(): void {
    if (this.observador || !this.area || typeof ResizeObserver === 'undefined') return;
    this.observador = new ResizeObserver(([area]) => {
      if (area.contentRect.width) this.zoom.set(Math.min(1, area.contentRect.width / LARGURA_DA_FOLHA));
    });
    this.observador.observe(this.area.nativeElement);
  }

  protected imprimir(): void {
    const modo = aparelho();
    let abriu = false;
    const avisar = () => (abriu = true);
    window.addEventListener('beforeprint', avisar, { once: true });
    window.print();
    // No celular nem todo navegador avisa que abriu: a explicação fica à vista de qualquer jeito
    if (modo !== 'computador') this.ajuda.set(COMO_IMPRIMIR[modo]);
    const espera = setTimeout(() => {
      window.removeEventListener('beforeprint', avisar);
      if (!abriu) this.ajuda.set(COMO_IMPRIMIR[modo]);
    }, ESPERA_PELA_IMPRESSAO_MS);
    this.destroyRef.onDestroy(() => clearTimeout(espera));
  }
}
