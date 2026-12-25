import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MessageModule } from '@openng/optimus-ui/message';

import { Carga } from '@core/models/carga.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { avisoDaCarga, linhaDoPeso } from './carga';

/** Peso de um personagem: o aviso de quem passou do limite e, se pedida, a linha de quem não passou. */
@Component({
  selector: 'app-aviso-carga',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AjudaComponent, MessageModule],
  template: `
    @if (aviso(); as texto) {
      <p-message severity="warn" icon="pi pi-exclamation-triangle">
        <span role="status">{{ texto }}</span>
        <app-ajuda chave="carga.penalidade" />
      </p-message>
    } @else if (comLinha() && carga()) {
      <p class="m-0 flex align-items-center gap-2">
        {{ linha() }}
        <app-ajuda chave="carga.penalidade" />
      </p>
    }
  `,
})
export class AvisoCargaComponent {
  readonly carga = input<Carga | null>(null);
  /** Mostra peso e limite mesmo dentro dele */
  readonly comLinha = input(false);

  protected readonly aviso = computed(() => {
    const c = this.carga();
    return c ? avisoDaCarga(c) : null;
  });
  protected readonly linha = computed(() => {
    const c = this.carga();
    return c ? linhaDoPeso(c) : '';
  });
}
