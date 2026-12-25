import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MultiSelectModule } from 'primeng/multiselect';

/** Filtro por tag. Com mais de uma, o registro precisa ter todas. */
@Component({
  selector: 'app-filtro-tags',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MultiSelectModule],
  styles: `
    :host { display: block; min-width: 0; max-width: 100%; }
    :host:empty { display: none; }
    :host ::ng-deep .p-multiselect { min-height: 44px; max-width: 100%; }
  `,
  template: `
    @if (opcoes().length || selecionadas().length) {
      <p-multiselect
        [options]="opcoes()"
        [ngModel]="selecionadas()"
        (ngModelChange)="mudou.emit($event ?? [])"
        [filter]="true"
        placeholder="Filtrar por tag..."
        ariaLabel="Filtrar por tag"
        appendTo="body"
        [fluid]="true"
      />
    }
  `,
})
export class FiltroTagsComponent {
  opcoes = input<string[]>([]);
  selecionadas = input<string[]>([]);
  mudou = output<string[]>();
}
