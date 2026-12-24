import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

/** Erro em um pedaço da tela: uma linha dentro do cartão dele; o resto continua. */
@Component({
  selector: 'app-estado-linha',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  host: { class: 'flex flex-wrap align-items-center gap-3 py-2', role: 'alert' },
  template: `
    <i class="pi pi-exclamation-triangle" style="color: var(--app-perda)" aria-hidden="true"></i>
    <span class="flex-1" style="min-width: 10rem">{{ mensagem() }}</span>
    <p-button [label]="rotulo()" severity="secondary" [style]="{ 'min-height': '2.75rem' }" (onClick)="tentar.emit()" />
  `,
})
export class EstadoLinhaComponent {
  readonly mensagem = input('');
  readonly rotulo = input('Tentar novamente');
  readonly tentar = output<void>();
}
