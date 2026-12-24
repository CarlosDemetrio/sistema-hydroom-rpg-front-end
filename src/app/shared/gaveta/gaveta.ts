import { DOCUMENT, Directive, OnDestroy, inject } from '@angular/core';
import { Drawer, DrawerModule } from 'primeng/drawer';

/**
 * Termina o fechamento da gaveta quando a tela é destruída no meio dele.
 *
 * O Drawer do PrimeNG 21.1.1 só limpa ao ser destruído se ainda estiver aberto. Fechando, a
 * máscara e a trava de rolagem ficariam presas por cima da tela seguinte.
 */
@Directive({
  // Vale para toda gaveta do componente que importa GAVETA, sem atributo para esquecer
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'p-drawer',
})
export class GavetaDirective implements OnDestroy {
  private readonly gaveta = inject(Drawer, { self: true });
  private readonly document = inject(DOCUMENT);

  ngOnDestroy(): void {
    if (this.gaveta.visible || !this.gaveta.mask) return;
    // Um diálogo aberto também trava a rolagem, e é ele quem a solta
    if (this.document.querySelector('[data-p-scrollblocker-active="true"]')) this.gaveta.blockScroll = false;
    this.gaveta.destroyModal();
  }
}

/** Use no lugar do `DrawerModule`. */
export const GAVETA = [DrawerModule, GavetaDirective] as const;
