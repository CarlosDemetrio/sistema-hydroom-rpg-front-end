import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { comSinal } from './parcelas.component';

/** Um número que se testa: com o dado, botão; sem ele, o pontilhado de quem só tem conta. */
@Component({
  selector: 'app-numero-de-teste',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective],
  template: `
    @if (dado()) {
      <button pButton type="button" severity="secondary" [outlined]="true"
        class="w-full justify-content-center gap-2 px-1" style="height: 44px"
        [attr.aria-label]="nome() + ': ' + texto() + '. Ver com o dado'" (click)="abrir.emit()">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75"
          stroke-linejoin="round" aria-hidden="true" class="flex-shrink-0" style="color: var(--p-text-muted-color)">
          <path d="M12 2l9 5v10l-9 5-9-5V7z" /><path d="M12 7l5 8.5H7z" />
        </svg>
        <span class="font-semibold white-space-nowrap" [style.font-size]="tamanho()" [style.color]="cor()">{{ texto() }}</span>
      </button>
    } @else {
      <button type="button" class="pontilhado w-full font-semibold" [style.font-size]="tamanho()" [style.color]="cor()"
        [attr.aria-label]="nome() + ': ' + texto() + '. Ver de onde vem'" (click)="abrir.emit()">{{ texto() }}</button>
    }
  `,
  styles: `
    :host { display: block; }
    .pontilhado {
      min-width: 44px; min-height: 44px; padding: 0; border: 0; background: none; font-family: inherit;
      text-decoration: underline dotted; text-underline-offset: 4px; cursor: pointer;
    }
  `,
})
export class NumeroDeTesteComponent {
  readonly nome = input.required<string>();
  readonly valor = input.required<number>();
  readonly dado = input.required<number | null>();
  readonly compacto = input(false);
  readonly abrir = output<void>();

  protected readonly texto = computed(() => String(comSinal(this.valor())));
  protected readonly cor = computed(() => (this.valor() < 0 ? 'var(--app-perda)' : 'var(--p-text-color)'));
  protected readonly tamanho = computed(() => (this.compacto() ? '20px' : '24px'));
}
