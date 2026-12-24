import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationSkipped, Router, RouterOutlet } from '@angular/router';
import { DrawerModule } from 'primeng/drawer';
import { ButtonProps } from 'primeng/types/button';
import { filter } from 'rxjs';
import { HeaderComponent } from '@shared/layout/header.component';
import { SidebarComponent } from '@shared/layout/sidebar.component';

/**
 * Layout das telas autenticadas: cabeçalho, menu e conteúdo.
 * O menu é um só: fixo ao lado em telas largas, gaveta nas menores.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HeaderComponent, SidebarComponent, DrawerModule],
  template: `
    <div class="flex flex-column surface-ground" style="min-height: 100dvh">
      <app-header (menuToggle)="abrirMenu()"></app-header>

      <p-drawer
        [visible]="menuAberto()"
        (visibleChange)="menuAberto.set($event)"
        position="left"
        [style]="{ width: '18rem', maxWidth: '85vw' }"
        [closeButtonProps]="botaoFechar"
        header="Menu"
        styleClass="lg:hidden"
      >
        <!-- Nasce no primeiro toque, para não repetir as buscas do menu lateral -->
        @if (menuUsado()) {
          <app-sidebar></app-sidebar>
        }
      </p-drawer>

      <div class="flex flex-1">
        <aside class="hidden lg:block w-16rem flex-shrink-0 surface-card border-right-1 surface-border">
          <app-sidebar></app-sidebar>
        </aside>

        <main class="flex-1 min-w-0">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `
})
export class MainLayoutComponent {
  protected readonly botaoFechar: ButtonProps = {
    text: true, rounded: true, ariaLabel: 'Fechar menu', style: { minWidth: '44px', minHeight: '44px' },
  };
  protected readonly menuAberto = signal(false);
  protected readonly menuUsado = signal(false);

  constructor() {
    // NavigationSkipped: tocar no item da tela em que já se está também fecha.
    inject(Router).events.pipe(
      filter(e => e instanceof NavigationEnd || e instanceof NavigationSkipped),
      takeUntilDestroyed(),
    ).subscribe(() => this.menuAberto.set(false));
  }

  protected abrirMenu(): void {
    this.menuUsado.set(true);
    this.menuAberto.set(true);
  }
}
