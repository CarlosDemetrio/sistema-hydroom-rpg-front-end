import { DOCUMENT, Directive, DoCheck, OnDestroy, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Drawer, DrawerModule } from '@openng/optimus-ui/drawer';
import { fromEvent } from 'rxjs';

const FOCAVEL = 'button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]:not(.p-hidden-focusable)';
const zIndex = (elemento: Element) => parseInt((elemento as HTMLElement).style.zIndex, 10) || 0;

/**
 * Completa o Drawer do PrimeNG 21.1.1:
 *
 * - destruído no meio do fechamento, ele deixaria a máscara e a trava de rolagem por cima da
 *   tela seguinte, porque só limpa se ainda estiver aberto;
 * - o foco entra na gaveta ao abrir e volta a quem abriu ao fechar, ou ao conteúdo da tela
 *   se quem abriu sumiu;
 * - o Esc fecha a gaveta onde quer que o foco esteja.
 */
@Directive({
  // Vale para toda gaveta do componente que importa GAVETA, sem atributo para esquecer
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'p-drawer',
})
export class GavetaDirective implements DoCheck, OnDestroy {
  private readonly gaveta = inject(Drawer, { self: true });
  private readonly document = inject(DOCUMENT);

  private aberta = false;
  private quemAbriu: HTMLElement | null = null;
  /** O Safari não dá foco ao botão tocado: é por aqui que se sabe quem abriu. */
  private ultimoToque: HTMLElement | null = null;

  constructor() {
    fromEvent<MouseEvent>(this.document, 'click', { capture: true })
      .pipe(takeUntilDestroyed())
      .subscribe(({ target }) => {
        if (!this.aberta) this.ultimoToque = (target as Element).closest?.<HTMLElement>('button, a, [tabindex]') ?? null;
      });
    // Na captura, antes do PrimeNG, que com o foco dentro tira só a máscara
    fromEvent<KeyboardEvent>(this.document, 'keydown', { capture: true })
      .pipe(takeUntilDestroyed())
      .subscribe(evento => this.aoTeclar(evento));
    this.gaveta.onShow.pipe(takeUntilDestroyed()).subscribe(() => setTimeout(() => this.focarDentro()));
  }

  ngDoCheck(): void {
    if (this.gaveta.visible === this.aberta) return;
    this.aberta = this.gaveta.visible;
    if (this.aberta) {
      const ativo = this.document.activeElement as HTMLElement | null;
      this.quemAbriu = ativo && ativo !== this.document.body ? ativo : this.ultimoToque;
    } else {
      setTimeout(() => this.devolverFoco());
    }
  }

  ngOnDestroy(): void {
    if (this.gaveta.visible || !this.gaveta.mask) return;
    // Um diálogo aberto também trava a rolagem, e é ele quem a solta
    if (this.document.querySelector('[data-p-scrollblocker-active="true"]')) this.gaveta.blockScroll = false;
    this.gaveta.destroyModal();
  }

  private aoTeclar(evento: KeyboardEvent): void {
    const container = this.gaveta.container;
    if (evento.key !== 'Escape' || evento.isComposing || !this.gaveta.visible || !this.gaveta.closeOnEscape || !container) return;

    // A lista do select e do multiselect tem o z-index no .p-overlay que a envolve
    const porCima = this.document.querySelectorAll('.p-dialog, .p-drawer, .p-popover, .p-overlay, .p-menu-overlay');
    if ([...porCima].some(outro => zIndex(outro) > zIndex(container))) return;

    evento.stopPropagation();
    this.gaveta.close(evento);
  }

  private focarDentro(): void {
    const container = this.gaveta.container;
    // A tela pode já ter escolhido onde pôr o foco
    if (!this.gaveta.visible || !container || container.contains(this.document.activeElement)) return;
    container.querySelector<HTMLElement>(FOCAVEL)?.focus({ preventScroll: true });
  }

  /** Quem já foi para outro lugar fica nele. */
  private devolverFoco(): void {
    const ativo = this.document.activeElement;
    const semDono = !ativo || ativo === this.document.body || this.gaveta.container?.contains(ativo);
    if (this.aberta || !semDono) return;

    const quemAbriu = this.quemAbriu;
    // checkVisibility não existe no Safari anterior ao 17.4: ali, estar na tela basta
    if (quemAbriu?.isConnected && (quemAbriu.checkVisibility?.({ visibilityProperty: true }) ?? true)) {
      quemAbriu.focus({ preventScroll: true });
      return;
    }
    const conteudo = this.document.querySelector('main');
    if (!conteudo) return;
    if (!conteudo.hasAttribute('tabindex')) conteudo.tabIndex = -1;
    conteudo.focus({ preventScroll: true });
  }
}

/** Use no lugar do `DrawerModule`. */
export const GAVETA = [DrawerModule, GavetaDirective] as const;
