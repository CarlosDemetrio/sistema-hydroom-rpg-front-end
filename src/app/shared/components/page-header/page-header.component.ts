import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { AjudaComponent } from '../../ajuda/ajuda.component';
import { AjudaChave, AjudaValores } from '../../ajuda/ajuda.textos';

/**
 * PageHeaderComponent (DUMB)
 *
 * Cabeçalho de página reutilizável com botão voltar e título.
 *
 * Usage:
 * ```html
 * <app-page-header title="Meus Jogos" />
 * <app-page-header title="Detalhes" backRoute="/mestre/jogos" />
 * <app-page-header title="Jogos" subtitle="Suas mesas">
 *   <p-button acoes label="Novo jogo" />
 * </app-page-header>
 * ```
 *
 * - Se backRoute for null ou omitido: usa location.back()
 * - Se backRoute for string: navega para a rota fornecida
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AjudaComponent, ButtonModule, TooltipModule],
  template: `
    <div class="flex align-items-center gap-3 mb-4">
      <p-button
        icon="pi pi-arrow-left"
        [text]="true"
        severity="secondary"
        [rounded]="true"
        (onClick)="voltar()"
        ariaLabel="Voltar"
        pTooltip="Voltar"
        tooltipPosition="right"
      />
      <div class="flex flex-column md:flex-row md:align-items-center justify-content-between gap-3 flex-1 min-w-0">
        <div class="flex flex-column gap-1">
          <div class="flex align-items-center gap-1">
            <h1 class="text-2xl md:text-3xl font-bold m-0">{{ title() }}</h1>
            @if (ajuda(); as chave) {
              <app-ajuda [chave]="chave" [valores]="ajudaValores()" />
            }
          </div>
          @if (subtitle()) {
            <p class="text-color-secondary m-0">{{ subtitle() }}</p>
          }
        </div>
        <div class="flex flex-column md:flex-row flex-wrap gap-2 w-full md:w-auto">
          <ng-content select="[acoes]" />
        </div>
      </div>
    </div>
  `,
})
export class PageHeaderComponent {
  title = input.required<string>();
  subtitle = input<string>('');
  backRoute = input<string | null>(null);
  /** Chave do "?" ao lado do título */
  ajuda = input<AjudaChave | null>(null);
  ajudaValores = input<AjudaValores>({});

  private location = inject(Location);
  private router = inject(Router);

  voltar(): void {
    const route = this.backRoute();
    if (route) {
      this.router.navigate([route]);
    } else {
      this.location.back();
    }
  }
}
