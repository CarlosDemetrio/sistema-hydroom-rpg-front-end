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

export interface AcaoBarra {
  id: string;
  /** Verbo + o quê: "Aplicar dano" */
  rotulo: string;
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
  imports: [ButtonDirective, ButtonIcon, ButtonLabel, GAVETA],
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

    .estado {
      display: flex;
      align-items: center;
      min-height: 44px;
    }

    .estado:empty {
      display: none;
    }

    .motivo {
      margin: 0;
      font-size: 0.875rem;
      text-align: center;
      color: var(--app-text-secondary);
    }

    .botoes {
      display: flex;
      gap: 8px;
    }

    .botoes button {
      min-height: 44px;
      min-width: 0;
      justify-content: center;
    }

    .principal {
      flex: 1 1 0;
    }

    .secundaria {
      flex: 0 1 auto;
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
        <p class="motivo" [id]="idMotivo(acao)">{{ acao.desabilitada }}</p>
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
      >
        <ng-template #content>
          <div class="flex flex-column gap-2">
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

  private readonly document = inject(DOCUMENT);
  private readonly alturas = inject(BarraAcoesAlturaService);
  private readonly id = `barra-acoes-${proximoId++}`;
  private observador?: ResizeObserver;
  private volta?: ReturnType<typeof setTimeout>;

  private readonly aoFocar = (evento: Event) => {
    if (abreTeclado(evento.target)) this.esconder();
    else this.mostrarDepois();
  };
  private readonly aoDesfocar = () => this.mostrarDepois();
  /** Campo removido com o foco não avisa em todo navegador: o próximo toque confere */
  private readonly aoTocar = () => {
    if (this.escondida() && !abreTeclado(this.document.activeElement)) this.mostrarDepois();
  };

  ngAfterViewInit(): void {
    this.document.addEventListener('focusin', this.aoFocar);
    this.document.addEventListener('focusout', this.aoDesfocar);
    this.document.addEventListener('pointerup', this.aoTocar);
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
    this.document.removeEventListener('focusin', this.aoFocar);
    this.document.removeEventListener('focusout', this.aoDesfocar);
    this.document.removeEventListener('pointerup', this.aoTocar);
    this.observador?.disconnect();
    this.alturas.remover(this);
  }

  protected idMotivo(acao: AcaoBarra): string {
    return `${this.id}-${acao.id}`;
  }

  protected icone(acao: AcaoBarra): string {
    return acao.carregando ? 'pi pi-spin pi-spinner' : acao.icone;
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

  private mostrarDepois(): void {
    clearTimeout(this.volta);
    this.volta = setTimeout(() => this.escondida.set(false), ESPERA_DO_TECLADO);
  }
}
