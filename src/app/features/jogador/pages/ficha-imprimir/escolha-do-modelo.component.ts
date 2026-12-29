import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from 'primeng/selectbutton';

/** Resumida ou Completa, com uma linha dizendo para que serve cada uma */
@Component({
  selector: 'app-escolha-do-modelo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, SelectButtonModule],
  template: `
    <div class="escolha-do-modelo flex flex-column gap-2 mb-3">
      <p-selectbutton [attr.aria-label]="'Modelo da folha'" [options]="opcoes" optionLabel="nome" optionValue="completa" [allowEmpty]="false"
        [ngModel]="completa" (ngModelChange)="mudar.emit($event)" />
      <p class="m-0 text-sm text-color-secondary"><strong>Resumida:</strong> números prontos, junto com o aplicativo.</p>
      <p class="m-0 text-sm text-color-secondary"><strong>Completa:</strong> para jogar só com o papel, conta por conta.</p>
    </div>
  `,
})
export class EscolhaDoModeloComponent {
  @Input() completa = false;
  @Output() readonly mudar = new EventEmitter<boolean>();
  protected readonly opcoes = [{ nome: 'Resumida', completa: false }, { nome: 'Completa', completa: true }];
}
