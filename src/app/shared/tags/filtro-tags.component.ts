import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MultiSelectModule } from 'primeng/multiselect';
import { ToggleButtonModule } from 'primeng/togglebutton';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Filtro por tag (com mais de uma, o registro precisa ter todas) e o botão de agrupar. */
@Component({
  selector: 'app-filtro-tags',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, MultiSelectModule, ToggleButtonModule],
  styles: `
    :host { display: block; min-width: 0; max-width: 100%; }
    :host:empty { display: none; }
    :host ::ng-deep .p-multiselect,
    :host ::ng-deep .p-togglebutton { min-height: 44px; max-width: 100%; }
  `,
  template: `
    @if (opcoes().length || selecionadas().length) {
      <div class="flex flex-wrap align-items-center gap-2">
        <p-multiselect
          class="flex-1"
          style="min-width: 12rem"
          [options]="opcoes()"
          [ngModel]="selecionadas()"
          (ngModelChange)="mudou.emit($event ?? [])"
          [filter]="true"
          placeholder="Filtrar por tag..."
          ariaLabel="Filtrar por tag"
          appendTo="body"
          [fluid]="true"
        />
        @if (opcoes().length) {
          <p-togglebutton
            onLabel="Agrupar por tag"
            offLabel="Agrupar por tag"
            onIcon="pi pi-check"
            offIcon="pi pi-list"
            [ngModel]="agrupado()"
            (ngModelChange)="agrupar.emit($event)"
          />
          @if (agrupado()) {
            <small class="text-color-secondary">{{ total() }} no total</small>
          }
        }
      </div>
    }
  `,
})
export class FiltroTagsComponent {
  opcoes = input<string[]>([]);
  selecionadas = input<string[]>([]);
  mudou = output<string[]>();
  agrupado = input(false);
  /** Registros na lista, cada um contado uma vez */
  total = input(0);
  agrupar = output<boolean>();
}
