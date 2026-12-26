import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { CabecalhoDeGrupo } from './agrupar';

/** Nome e quantidade de um grupo; tocar abre e fecha. */
@Component({
  selector: 'app-cabecalho-grupo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  styles: `
    :host { display: block; }
    button { min-height: 44px; justify-content: flex-start; text-align: left; overflow-wrap: anywhere; }
  `,
  template: `
    <button pButton type="button" class="w-full" severity="secondary" [text]="true"
      [attr.aria-expanded]="grupo().aberto" (click)="alternar.emit(grupo().chave)">
      <span class="pi mr-2" [class.pi-chevron-down]="grupo().aberto" [class.pi-chevron-right]="!grupo().aberto" aria-hidden="true"></span>
      <span class="font-semibold min-w-0">{{ grupo().grupoTag }} ({{ grupo().quantidade }})</span>
    </button>
  `,
})
export class CabecalhoGrupoComponent {
  grupo = input.required<CabecalhoDeGrupo>();
  alternar = output<string>();
}
