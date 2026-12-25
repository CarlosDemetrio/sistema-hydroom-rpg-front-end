import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InstalarService } from '@core/services/instalar.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** iPhone e iPad não têm janela de instalação: mostra o caminho. */
@Component({
  selector: 'app-passos-instalar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonModule, DialogModule],
  template: `
    <p-dialog
      header="Instalar no celular"
      [visible]="instalar.passosAbertos()"
      (visibleChange)="instalar.passosAbertos.set($event)"
      [modal]="true"
      [draggable]="false"
      position="bottom"
      [style]="{ width: '28rem', maxWidth: '100vw', margin: '0' }"
    >
      <ol class="m-0 pl-4 flex flex-column gap-3">
        <li>Toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
        <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
        <li>Toque em <strong>Adicionar</strong>.</li>
      </ol>
      <ng-template #footer>
        <p-button label="Entendi" [style]="{ minHeight: '44px' }" (onClick)="instalar.passosAbertos.set(false)" />
      </ng-template>
    </p-dialog>
  `,
})
export class PassosInstalarComponent {
  protected readonly instalar = inject(InstalarService);
}
