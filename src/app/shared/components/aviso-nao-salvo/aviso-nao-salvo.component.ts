import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { MessageModule } from 'primeng/message';
import { AvisoNaoSalvoService } from '@core/services/aviso-nao-salvo.service';

/** Vai no rodapé da janela de cadastro, acima dos botões */
@Component({
  selector: 'app-aviso-nao-salvo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageModule],
  // Sem aviso, não deixa vão no rodapé
  host: { style: 'display: contents' },
  template: `
    @if (aviso.texto(); as texto) {
      <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="w-full">
        <div class="flex flex-column text-left" role="alert">
          <span class="font-semibold">Não foi salvo</span>
          <span>{{ texto }}</span>
        </div>
      </p-message>
    }
  `,
})
export class AvisoNaoSalvoComponent {
  protected readonly aviso = inject(AvisoNaoSalvoService);

  constructor() {
    inject(DestroyRef).onDestroy(this.aviso.abrirJanela());
  }
}
