import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';

import { GAVETA } from '../../gaveta/gaveta';
import { BarraAcoesAlturaService } from './barra-acoes-altura.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

export interface AcaoBarra {
  id: string;
  /** Verbo + o quê: "Aplicar dano" */
  rotulo: string;
  /** Nome para o leitor de tela, quando o texto do botão principal é curto demais */
  descricao?: string;
  /** 'pi pi-…', sempre junto do texto */
  icone: string;
  executar: () => void;
  /** O MOTIVO; preenchido = desabilitada */
  desabilitada?: string;
  carregando?: boolean;
  /** Só dentro de "Mais" */
  perigo?: boolean;
}

/** Tipos de input que não abrem o teclado */
const SEM_TECLADO = ['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'];

/** O teclado leva um instante para descer */
const ESPERA_DO_TECLADO = 150;
/** Mudança de altura que só o teclado faz; a barra de endereço do navegador é menor */
const ALTURA_DE_TECLADO = 100;
/** Depois disto, se a tela não encolheu, o teclado não vem (teclado físico, campo focado por código) */
const ESPERA_PELO_TECLADO = 1000;

let proximoId = 0;

function abreTeclado(alvo: EventTarget | null): boolean {
  const elemento = alvo as HTMLElement | null;
  if (!elemento?.tagName) return false;
  if (elemento instanceof HTMLInputElement) return !elemento.readOnly && !SEM_TECLADO.includes(elemento.type);
  if (elemento instanceof HTMLTextAreaElement) return !elemento.readOnly;
  return elemento.isContentEditable || ['', 'true'].includes(elemento.getAttribute('contenteditable') ?? 'false');
}

/**
 * Ações da tela fixas embaixo, no celular. Uma barra por tela, nunca dentro de
 * diálogo, gaveta ou elemento com transform.
 *
 * ```html
 * @if (tela.celular()) {
 *   <app-barra-acoes [principal]="criar()" />
 * } @else {
 *   <p-button label="Nova ficha" icon="pi pi-plus" (onClick)="criarFicha()" />
 * }
 * ```
 */
@Component({
  selector: 'app-barra-acoes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonDirective, ButtonIcon, ButtonLabel, GAVETA],
  styles: `
    .barra {
      position: fixed;
      left: 0;
      right: 0;
      bottom: var(--barra-abas-altura, 0px);
      z-index: 900;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 3px;
      padding-bottom: max(8px, calc(env(safe-area-inset-bottom) - var(--barra-abas-altura, 0px)));
      padding-left: max(12px, env(safe-area-inset-left));
      padding-right: max(12px, env(safe-area-inset-right));
      background: var(--app-bg-solid);
      border-top: 1px solid var(--p-content-border-color);
    }

    .escondida {
      visibility: hidden;
    }

    /* Só texto: a linha tem a altura da letra */
    .estado {
      display: flex;
      align-items: center;
    }

    /* Sem texto não reserva nada; o elemento fica, para o leitor de tela */
    .estado:empty,
    .estado:has(> :only-child:empty) {
      margin-bottom: -4px;
    }

    .motivo {
      margin: 0;
      font-size: 0.875rem;
      text-align: center;
      color: var(--app-text-secondary);
    }

    .botoes {
      display: flex;
      /* sem espaço para os dois numa linha, empilha em vez de quebrar o texto */
      flex-wrap: wrap;
      gap: 8px;
    }

    .botoes button {
      min-height: 44px;
      min-width: 0;
      justify-content: center;
    }

    .principal {
      flex: 999 1 auto;
    }

    .secundaria {
      flex: 1 1 auto;
    }

    .mais {
      flex: none;
    }

    .item {
      width: 100%;
      min-height: 44px;
      justify-content: center;
    }

    .separador {
      border-top: 1px solid var(--p-content-border-color);
      margin: 8px 0;
    }
  `,
  template: `
    <div #barra class="barra" role="region" [attr.aria-label]="rotulo()" [class.escondida]="escondida()">
      <div class="estado"><ng-content select="[estado]" /></div>

      @for (acao of comMotivo(); track acao.id) {
        <p class="motivo" [id]="idMotivo(acao)">{{ comMotivo().length > 1 ? acao.rotulo + ': ' : '' }}{{ acao.desabilitada }}</p>
      }

      <div class="botoes">
        @if (secundaria(); as acao) {
          <button
            pButton
            type="button"
            class="secundaria"
            [outlined]="true"
            [disabled]="!!acao.desabilitada || !!acao.carregando"
            [attr.aria-describedby]="acao.desabilitada ? idMotivo(acao) : null"
            [attr.aria-busy]="acao.carregando || null"
            (click)="acao.executar()"
          >
            <i pButtonIcon [class]="icone(acao)" aria-hidden="true"></i>
            <span pButtonLabel>{{ acao.rotulo }}</span>
          </button>
        }

        @if (principal(); as acao) {
          <button
            pButton
            type="button"
            class="principal"
            [attr.aria-label]="acao.descricao || null"
            [disabled]="!!acao.desabilitada || !!acao.carregando"
            [attr.aria-describedby]="acao.desabilitada ? idMotivo(acao) : null"
            [attr.aria-busy]="acao.carregando || null"
            (click)="acao.executar()"
          >
            <i pButtonIcon [class]="icone(acao)" aria-hidden="true"></i>
            <span pButtonLabel>{{ acao.rotulo }}</span>
          </button>
        }

        @if (mais().length) {
          <button
            #botaoMais
            pButton
            type="button"
            class="mais"
            [text]="true"
            aria-haspopup="dialog"
            [attr.aria-expanded]="aberta()"
            (click)="aberta.set(true)"
          >
            <i pButtonIcon class="pi pi-ellipsis-h" aria-hidden="true"></i>
            <span pButtonLabel>Mais</span>
          </button>
        }
      </div>
    </div>

    @if (mais().length) {
      <p-drawer
        position="bottom"
        appendTo="body"
        header="Mais ações"
        ariaCloseLabel="Fechar"
        [style]="{ height: 'auto', maxHeight: '80dvh' }"
        [modal]="true"
        [dismissible]="true"
        [blockScroll]="true"
        [visible]="aberta()"
        (visibleChange)="$event ? aberta.set(true) : fechar()"
        (onShow)="aoAbrirGaveta()"
      >
        <ng-template #content>
          <div #lista class="flex flex-column gap-2">
            @for (acao of itens(); track acao.id; let i = $index) {
              @if (acao.perigo && i > 0 && !itens()[i - 1].perigo) {
                <div class="separador" role="separator"></div>
              }
              <div>
                <button
                  pButton
                  type="button"
                  class="item"
                  [outlined]="true"
                  [severity]="acao.perigo ? 'danger' : 'secondary'"
                  [disabled]="!!acao.desabilitada || !!acao.carregando"
                  [attr.aria-describedby]="acao.desabilitada ? idMotivo(acao) + '-item' : null"
                  (click)="escolher(acao)"
                >
                  <i pButtonIcon [class]="icone(acao)" aria-hidden="true"></i>
                  <span pButtonLabel>{{ acao.rotulo }}</span>
                </button>
                @if (acao.desabilitada) {
                  <p class="motivo mt-1" [id]="idMotivo(acao) + '-item'">{{ acao.desabilitada }}</p>
                }
              </div>
            }
          </div>
        </ng-template>
      </p-drawer>
    }
  `,
})
export class BarraAcoesComponent implements AfterViewInit, OnDestroy {
  principal = input.required<AcaoBarra>();
  secundaria = input<AcaoBarra | null>(null);
  mais = input<AcaoBarra[]>([]);
  /** Nome da região para leitor de tela */
  rotulo = input('Ações da tela');

  protected aberta = signal(false);
  protected escondida = signal(false);

  protected comMotivo = computed(() =>
    [this.secundaria(), this.principal()].filter((acao): acao is AcaoBarra => !!acao?.desabilitada),
  );

  /** O que é perigoso vai por último */
  protected itens = computed(() => [...this.mais()].sort((a, b) => Number(!!a.perigo) - Number(!!b.perigo)));

  @ViewChild('barra', { static: true }) private barra!: ElementRef<HTMLElement>;
  @ViewChild('botaoMais') private botaoMais?: ElementRef<HTMLButtonElement>;
  @ViewChild('lista') private lista?: ElementRef<HTMLElement>;

  private readonly document = inject(DOCUMENT);
  private readonly alturas = inject(BarraAcoesAlturaService);
  private readonly id = `barra-acoes-${proximoId++}`;
  private observador?: ResizeObserver;
  private volta?: ReturnType<typeof setTimeout>;
  private conferencia?: ReturnType<typeof setTimeout>;
  /** Maior altura visível já vista em cada largura: é a tela sem teclado */
  private readonly cheia = new Map<number, number>();
  private altura = 0;
  private largura = 0;

  private readonly aoFocar = (evento: Event) => {
    if (abreTeclado(evento.target)) {
      this.esconder();
      this.conferirTeclado();
    } else this.mostrarDepois();
  };
  private readonly aoDesfocar = () => this.mostrarDepois();
  /** Campo removido com o foco não avisa em todo navegador: o próximo toque confere */
  private readonly aoTocar = () => {
    if (this.escondida() && !abreTeclado(this.document.activeElement)) this.mostrarDepois();
  };

  /**
   * No Android, o botão do aparelho fecha o teclado sem tirar o foco: quem avisa é
   * o tamanho da área visível. Sem visualViewport vale só o foco.
   */
  private readonly aoRedimensionar = () => {
    const tela = window.visualViewport!;
    // Vezes a escala: o zoom de pinça não é teclado
    const altura = tela.height * tela.scale;
    const largura = tela.width * tela.scale;
    const girou = Math.abs(largura - this.largura) > 1;
    // Girada com um campo em foco, a altura nova pode já ser a do teclado: não serve de medida
    if (!girou || !abreTeclado(this.document.activeElement)) this.guardarCheia(largura, altura);
    const mudou = altura - this.altura;
    if (!girou && Math.abs(mudou) <= ALTURA_DE_TECLADO) return;

    this.altura = altura;
    this.largura = largura;
    if (girou || !abreTeclado(this.document.activeElement)) return;
    if (mudou > 0) this.mostrarDepois();
    else this.esconder();
  };

  ngAfterViewInit(): void {
    this.document.addEventListener('focusin', this.aoFocar);
    this.document.addEventListener('focusout', this.aoDesfocar);
    this.document.addEventListener('pointerup', this.aoTocar);
    const tela = window.visualViewport;
    if (tela) {
      this.altura = tela.height * tela.scale;
      this.largura = tela.width * tela.scale;
      if (!abreTeclado(this.document.activeElement)) this.guardarCheia(this.largura, this.altura);
      tela.addEventListener('resize', this.aoRedimensionar);
    }
    // Girou a tela no meio da digitação: a barra nasce já escondida
    if (abreTeclado(this.document.activeElement)) queueMicrotask(() => this.esconder());

    if (typeof ResizeObserver === 'undefined') return;
    const elemento = this.barra.nativeElement;
    this.observador = new ResizeObserver(() => this.alturas.registrar(this, elemento.offsetHeight));
    // border-box: o recuo da barra muda com as abas e a área segura
    this.observador.observe(elemento, { box: 'border-box' });
  }

  ngOnDestroy(): void {
    clearTimeout(this.volta);
    clearTimeout(this.conferencia);
    this.document.removeEventListener('focusin', this.aoFocar);
    this.document.removeEventListener('focusout', this.aoDesfocar);
    this.document.removeEventListener('pointerup', this.aoTocar);
    window.visualViewport?.removeEventListener('resize', this.aoRedimensionar);
    this.observador?.disconnect();
    this.alturas.remover(this);
  }

  protected idMotivo(acao: AcaoBarra): string {
    return `${this.id}-${acao.id}`;
  }

  protected icone(acao: AcaoBarra): string {
    return acao.carregando ? 'pi pi-spin pi-spinner' : acao.icone;
  }

  /** O p-drawer 21.1.1 nasce com role="complementary" e não leva o foco para dentro */
  protected aoAbrirGaveta(): void {
    setTimeout(() => {
      const lista = this.lista?.nativeElement;
      const gaveta = lista?.closest('.p-drawer');
      gaveta?.setAttribute('role', 'dialog');
      gaveta?.setAttribute('aria-modal', 'true');
      gaveta?.setAttribute('aria-label', 'Mais ações');
      lista?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    });
  }

  protected fechar(): void {
    this.aberta.set(false);
    this.botaoMais?.nativeElement.focus({ preventScroll: true });
  }

  protected escolher(acao: AcaoBarra): void {
    this.fechar();
    acao.executar();
  }

  private esconder(): void {
    clearTimeout(this.volta);
    this.escondida.set(true);
  }

  private guardarCheia(largura: number, altura: number): void {
    const chave = Math.round(largura);
    this.cheia.set(chave, Math.max(altura, this.cheia.get(chave) ?? 0));
  }

  private conferirTeclado(): void {
    clearTimeout(this.conferencia);
    const tela = window.visualViewport;
    if (!tela) return;
    this.conferencia = setTimeout(() => {
      const cheia = this.cheia.get(Math.round(tela.width * tela.scale));
      if (cheia !== undefined && cheia - tela.height * tela.scale <= ALTURA_DE_TECLADO) this.escondida.set(false);
    }, ESPERA_PELO_TECLADO);
  }

  private mostrarDepois(): void {
    clearTimeout(this.volta);
    this.volta = setTimeout(() => this.escondida.set(false), ESPERA_DO_TECLADO);
  }
}
