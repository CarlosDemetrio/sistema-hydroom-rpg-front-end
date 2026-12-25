import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';

/** Faixa de "alguém mexeu nisto" enquanto a pessoa está editando. */
@Component({
  selector: 'app-aviso-mudou-fora',
  imports: [ButtonModule, MessageModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visivel()) {
      <p-message severity="warn" icon="pi pi-sync" styleClass="mb-3">
        <span class="flex align-items-center flex-wrap gap-2" role="status">
          <span>Isto mudou em outro lugar</span>
          <p-button label="Atualizar" severity="secondary" [outlined]="true"
            [style]="{ minHeight: '44px' }" (onClick)="atualizar.emit()" />
        </span>
      </p-message>
    }
  `,
})
export class AvisoMudouForaComponent {
  readonly visivel = input(false);
  readonly atualizar = output<void>();
}
