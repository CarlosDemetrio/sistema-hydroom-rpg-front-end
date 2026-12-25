import { Component, computed, input, output, ChangeDetectionStrategy } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';

/**
 * Empty State Component (DUMB)
 *
 * Pure UI component - displays empty state with icon, message and optional action
 * Uses ONLY PrimeFlex classes (NEVER styleClass, NEVER custom CSS)
 *
 * Usage:
 * ```html
 * <app-empty-state
 *   [icon]="'pi pi-inbox'"
 *   [message]="'Nenhum item encontrado'"
 *   [description]="'Clique no botão para adicionar o primeiro item'"
 * />
 * ```
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-column align-items-center justify-content-center gap-3 p-6 text-center">
      @if (icon()) {
        <i [class]="classeDoIcone()"></i>
      }

      <div class="flex flex-column gap-2">
        <h3 class="text-xl font-semibold m-0 text-color">{{ message() }}</h3>

        @if (description()) {
          <p class="text-base text-color-secondary m-0">{{ description() }}</p>
        }
      </div>

      @if (actionLabel()) {
        <div class="w-full md:w-auto">
          <p-button [label]="actionLabel()" [fluid]="true" (onClick)="action.emit()" />
        </div>
      }
    </div>
  `
})
export class EmptyStateComponent {
  icon = input<string>('pi pi-inbox');
  message = input<string>('Nenhum item encontrado');
  description = input<string>('');
  /** Rótulo do botão que resolve o vazio; sem ele não há botão */
  actionLabel = input<string>('');
  action = output<void>();

  /** Aceita "pi-book" e "pi pi-book" */
  protected classeDoIcone = computed(() => {
    const classes = this.icon().split(' ').filter((c) => c && c !== 'pi');
    return ['pi', ...classes, 'text-6xl', 'text-color-secondary'].join(' ');
  });
}
