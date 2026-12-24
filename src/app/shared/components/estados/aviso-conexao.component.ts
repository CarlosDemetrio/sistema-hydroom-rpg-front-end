import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MessageModule } from 'primeng/message';

/** Sem conexão: o aviso vai em cima e o que estava na tela fica, com a hora da última leitura. */
@Component({
  selector: 'app-aviso-conexao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageModule],
  host: { class: 'block', role: 'status' },
  template: `
    <p-message severity="warn" icon="pi pi-wifi">
      Sem conexão@if (ultimaLeitura()) {, última leitura às {{ ultimaLeitura() }}}.
    </p-message>
  `,
})
export class AvisoConexaoComponent {
  readonly ultimaLeitura = input<string | null>(null);
}
