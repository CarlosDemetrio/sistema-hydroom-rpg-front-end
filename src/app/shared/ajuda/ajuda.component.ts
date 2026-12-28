import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { Popover, PopoverModule } from 'primeng/popover';

import { ParcelasComponent } from '../components/parcelas/parcelas.component';
import type { Parcela } from '../components/parcelas/parcelas';
import { AJUDA, AjudaChave, AjudaTexto, AjudaValores } from './ajuda.textos';
import { GAVETA } from '../gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { AcoesDoNumeroComponent, NumeroTocado } from '../components/acoes-do-numero/acoes-do-numero.component';

const VIDA: NumeroTocado = { alvo: 'VIDA' };
const ESSENCIA: NumeroTocado = { alvo: 'ESSENCIA' };
/** Vida, essência e ameaça não têm gaveta: o detalhe delas é a ajuda */
const NUMERO_DA_AJUDA: Partial<Record<AjudaChave, NumeroTocado>> = {
  'ficha.vida': VIDA, 'sessao.vida': VIDA, 'ficha.essencia': ESSENCIA, 'sessao.essencia': ESSENCIA,
  'ficha.ameaca': { alvo: 'AMEACA' },
};

const MARCADOR = /\{(\w+)(?:\|([^}]*))?\}/g;

const temValor = (valor: unknown) => valor !== null && valor !== undefined && valor !== '';

/** Troca `{nome}` pelo valor do jogo; sem valor, vale o reserva de `{nome|reserva}` */
export function preencher(modelo: string, valores: AjudaValores): string {
  return modelo.replace(MARCADOR, (_, nome: string, reserva?: string) =>
    temValor(valores[nome]) ? String(valores[nome]) : (reserva ?? ''),
  );
}

let proximoId = 0;

/** Só uma ajuda aberta por vez: o toque no "?" não chega ao documento para fechar a outra */
let fecharAberta: (() => void) | null = null;

/**
 * Botão "?" que explica um item. Popover no computador, folha de baixo no celular.
 *
 * ```html
 * <app-ajuda chave="config.atributo.formulaImpeto" [valores]="{ atributo: 'Vigor' }" />
 * ```
 */
@Component({
  selector: 'app-ajuda',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonModule, GAVETA, AcoesDoNumeroComponent, ParcelasComponent, PopoverModule],
  styles: `
    /* 44 px de toque sem aumentar a linha onde o "?" está */
    :host {
      display: inline-flex;
      vertical-align: middle;
      margin-block: -0.75rem;
    }

    .ajuda-gatilho {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      flex: none;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--ajuda-cor, var(--app-text-secondary));
      cursor: pointer;
    }

    .ajuda-gatilho:focus-visible {
      outline: 2px solid var(--ajuda-foco, var(--p-focus-ring-color));
    }

    /* O conteúdo vai para o body: precisa de ::ng-deep */
    ::ng-deep .ajuda-popover {
      width: min(22rem, 90vw);
    }

    ::ng-deep .ajuda-drawer.p-drawer {
      height: auto;
      max-height: 80dvh;
    }

    ::ng-deep .ajuda-conteudo {
      font-weight: 400;
      font-size: 1rem;
      line-height: 1.5;
      text-align: left;
      color: var(--app-text-primary);
      overflow-wrap: anywhere;
    }

    ::ng-deep .ajuda-exemplo {
      margin: 0.75rem 0 0;
      padding: 0.75rem;
      border-radius: var(--p-border-radius-md);
      background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
    }
  `,
  template: `
    <button
      #gatilho
      type="button"
      class="ajuda-gatilho"
      [attr.aria-label]="'Ajuda: ' + tituloFinal()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="aberto()"
      (click)="abrir($event)"
    >
      <i class="pi pi-question-circle" aria-hidden="true"></i>
    </button>

    @if (modo() === 'popover') {
      <p-popover
        #popover
        [ariaLabel]="tituloFinal()"
        styleClass="ajuda-popover"
        (onShow)="focarConteudo()"
        (onHide)="aoFechar()"
      >
        <ng-template #content>
          <div #conteudo class="ajuda-conteudo" tabindex="-1" (keydown.escape)="aoEsc($event)">
            <p class="font-semibold mt-0 mb-2">{{ tituloFinal() }}</p>
            <p class="m-0">{{ texto() }}</p>
            @if (conta(); as c) {
              <app-parcelas [parcelas]="c.parcelas" [total]="c.total" [numero]="c.nome ?? ''" [comLigacao]="comLigacao()" />
            } @else if (exemplo(); as ex) {
              <p class="ajuda-exemplo">Ex.: {{ ex }}</p>
            }
            @if (numero(); as n) {
              <app-acoes-do-numero [numero]="n" />
            }
          </div>
        </ng-template>
      </p-popover>
    }

    @if (modo() === 'drawer') {
      <p-drawer
        position="bottom"
        appendTo="body"
        styleClass="ajuda-drawer"
        ariaCloseLabel="Fechar"
        [modal]="true"
        [dismissible]="true"
        [blockScroll]="true"
        [visible]="aberto()"
        (onShow)="focarConteudo()"
        (onHide)="aoFechar()"
      >
        <ng-template #header>
          <span class="font-semibold" [id]="idTitulo">{{ tituloFinal() }}</span>
        </ng-template>
        <ng-template #content>
          <div
            #conteudo
            class="ajuda-conteudo"
            tabindex="-1"
            role="dialog"
            [attr.aria-labelledby]="idTitulo"
            (keydown.escape)="aoEsc($event)"
          >
            <p class="m-0">{{ texto() }}</p>
            @if (conta(); as c) {
              <app-parcelas [parcelas]="c.parcelas" [total]="c.total" [numero]="c.nome ?? ''" [comLigacao]="comLigacao()" />
            } @else if (exemplo(); as ex) {
              <p class="ajuda-exemplo">Ex.: {{ ex }}</p>
            }
            @if (numero(); as n) {
              <app-acoes-do-numero [numero]="n" />
            }
          </div>
        </ng-template>
        <ng-template #footer>
          <p-button label="Entendi" styleClass="w-full" [style]="{ 'min-height': '44px' }" class="block" (onClick)="fechar()" />
        </ng-template>
      </p-drawer>
    }
  `,
})
export class AjudaComponent implements OnDestroy {
  protected readonly numero = computed(() => NUMERO_DA_AJUDA[this.chave()] ?? null);
  chave = input.required<AjudaChave>();
  /** Sobrepõe o título do arquivo */
  titulo = input<string>('');
  /** Nomes e valores que a tela já carregou */
  valores = input<AjudaValores>({});
  /** A conta deste personagem; com ela o exemplo genérico não aparece */
  conta = input<{ nome?: string; parcelas: Parcela[] | null; total: number } | null>(null);
  /** Na conta: cada parcela leva à configuração dela. Só para o Mestre do jogo */
  comLigacao = input(false);

  protected aberto = signal(false);
  protected modo = signal<'popover' | 'drawer' | null>(null);
  protected idTitulo = `ajuda-titulo-${proximoId++}`;

  private definicao = computed<AjudaTexto>(() => AJUDA[this.chave()]);
  protected tituloFinal = computed(() =>
    preencher(this.titulo() || this.definicao().titulo, this.valores()),
  );
  protected texto = computed(() => preencher(this.definicao().texto, this.valores()));

  /** Exemplo com número pela metade confunde: ou vem inteiro, ou não vem */
  protected exemplo = computed(() => {
    const modelo = this.definicao().exemplo;
    if (!modelo) return null;
    const completo = [...modelo.matchAll(MARCADOR)].every((m) => temValor(this.valores()[m[1]]));
    return completo ? preencher(modelo, this.valores()) : null;
  });

  @ViewChild('gatilho') private gatilho?: ElementRef<HTMLButtonElement>;
  @ViewChild('conteudo') private conteudo?: ElementRef<HTMLElement>;
  @ViewChild('popover') private popover?: Popover;

  private cdr = inject(ChangeDetectorRef);
  private readonly fecharSemFoco = () => this.fechar(false);

  protected abrir(evento: Event): void {
    // O "?" mora ao lado de label, acordeão e linha clicável
    evento.preventDefault();
    evento.stopPropagation();
    if (this.aberto()) {
      this.fechar();
      return;
    }
    fecharAberta?.();
    fecharAberta = this.fecharSemFoco;

    const celular = window.matchMedia('(max-width: 767px)').matches;
    this.modo.set(celular ? 'drawer' : 'popover');
    // O overlay precisa existir fechado antes de abrir
    this.cdr.detectChanges();
    this.aberto.set(true);
    this.popover?.show(evento, this.gatilho!.nativeElement);
  }

  protected fechar(devolverFoco = true): void {
    if (this.modo() === 'popover') {
      // O foco volta no onHide, depois da animação
      this.popover?.hide();
      this.aberto.set(false);
      return;
    }
    // Fechar por código não dispara o onHide do Drawer
    this.aberto.set(false);
    this.liberarVez();
    if (devolverFoco) this.devolverFoco();
  }

  protected aoFechar(): void {
    this.aberto.set(false);
    this.liberarVez();
    // Se outro "?" abriu, o foco é dele
    if (fecharAberta === null) this.devolverFoco();
  }

  /** Dentro de um p-dialog, o Esc fecha só a ajuda */
  protected aoEsc(evento: Event): void {
    evento.stopPropagation();
    this.fechar();
  }

  protected focarConteudo(): void {
    // Depois do foco automático do overlay
    setTimeout(() => {
      if (this.aberto()) this.conteudo?.nativeElement.focus({ preventScroll: true });
    });
  }

  /** Quem tocou direto em um campo fica com o cursor nele */
  private devolverFoco(): void {
    const gatilho = this.gatilho?.nativeElement;
    const ativo = gatilho?.ownerDocument.activeElement;
    const emOutroLugar =
      ativo && ativo !== gatilho?.ownerDocument.body && !ativo.closest('.ajuda-popover, .ajuda-drawer');
    if (!emOutroLugar) gatilho?.focus({ preventScroll: true });
  }

  private liberarVez(): void {
    if (fecharAberta === this.fecharSemFoco) fecharAberta = null;
  }

  ngOnDestroy(): void {
    this.liberarVez();
  }
}
