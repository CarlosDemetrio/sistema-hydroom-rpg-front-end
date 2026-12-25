import { Component, inject, computed, ChangeDetectionStrategy } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { ThemeService } from '@services/theme.service';

/**
 * Componente de toggle para alternar entre light e dark mode
 *
 * Features:
 * - Ícone dinâmico (sol/lua) baseado no tema atual
 * - Tooltip descritivo
 * - Animação suave de transição (via global styles)
 * - ZERO CSS customizado - apenas PrimeFlex
 */
@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  imports: [ButtonModule, Tooltip],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p-button
      [icon]="themeIcon()"
      [pTooltip]="themeTooltip()"
      tooltipPosition="bottom"
      (onClick)="toggleTheme()"
      [text]="true"
      [rounded]="true"
      [ariaLabel]="themeTooltip()"
      [style]="{ width: '44px', height: '44px' }"
    />
  `
})
export class ThemeToggleComponent {
  private themeService = inject(ThemeService);

  // Computed signals para ícone e tooltip
  themeIcon = computed(() =>
    this.themeService.isDarkMode() ? 'pi pi-sun' : 'pi pi-moon'
  );

  themeTooltip = computed(() =>
    this.themeService.isDarkMode() ? 'Mudar para modo claro' : 'Mudar para modo escuro'
  );

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }
}
