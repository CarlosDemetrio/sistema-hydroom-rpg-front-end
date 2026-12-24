import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TagModule } from 'primeng/tag';
import { HeaderComponent } from '@shared/layout/header.component';

/**
 * AdminLayoutComponent — Layout para área administrativa.
 *
 * Exibe o header padrão da aplicação mais uma faixa vermelha de identificação
 * que deixa claro ao usuário que está no painel de administração.
 */
@Component({
  selector: 'app-admin-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HeaderComponent, TagModule],
  template: `
    <div class="surface-ground" style="min-height: 100dvh">
      <!-- A administração tem uma tela só: não há menu para abrir. -->
      <app-header [mostrarMenu]="false"></app-header>

      <div
        class="w-full px-4 py-2 flex align-items-center gap-2"
        style="background: var(--p-red-900); color: var(--p-red-50);"
        role="banner"
        aria-label="Área de administração"
      >
        <i class="pi pi-shield text-sm" aria-hidden="true"></i>
        <span class="text-sm font-semibold">Painel de Administração</span>
        <p-tag value="ADMIN" severity="danger" styleClass="text-xs ml-1"></p-tag>
      </div>

      <main class="p-4">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
})
export class AdminLayoutComponent {}
