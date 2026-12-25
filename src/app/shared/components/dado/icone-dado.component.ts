import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** O ícone chapado do dado, para o menu e os botões. Não é o dado que rola. */
@Component({
  selector: 'app-icone-dado',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.75"
      stroke-linejoin="round" aria-hidden="true">
      @switch (faces) {
        @case (2) { <svg:circle cx="12" cy="12" r="9"/> }
        @case (4) { <svg:path d="M12 3l10 17H2z"/> }
        @case (6) { <svg:path d="M4 4h16v16H4z"/> }
        @case (8) { <svg:path d="M12 2l9 10-9 10-9-10zM3 12h18"/> }
        @case (10) { <svg:path d="M12 2l10 11-10 9-10-9zM12 2l5 12-5 3-5-3z"/> }
        @case (12) { <svg:path d="M12 2l9.5 7-3.6 11H6.100L2.500 9z"/> }
        @case (20) { <svg:path d="M12 2l9 5v10l-9 5-9-5V7z"/><svg:path d="M12 7l5 8.500H7z"/> }
        @case (100) { <svg:path d="M8 4l7 8-7 8-7-8zM16 4l7 8-7 8-3-3.500"/> }
        @default { <svg:path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/> }
      }
    </svg>
  `,
  styles: ':host { display: inline-flex; font-size: 20px; }',
})
export class IconeDadoComponent {
  /** Sem desenho próprio (ou sem valor), sai o ícone genérico */
  @Input() faces?: number;
}
