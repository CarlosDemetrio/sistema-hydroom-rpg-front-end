import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';

import { escrever, idadeEmTexto } from '@core/calculo/aparencia';
import { AparenciaResposta, CampoAparencia } from '@core/models/aparencia.model';

interface Item {
  rotulo: string;
  valor: string;
  fora?: string;
}

/** Aparência e origem na ficha (dumb): só o que foi informado */
@Component({
  selector: 'app-ficha-quem-e',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  styles: `
    :host {
      display: block;
    }

    dl {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
      gap: 0.75rem;
      margin: 0;
    }

    dl div {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    dt {
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    dd {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 600;
    }

    .fora dd,
    .fora small {
      color: var(--p-message-warn-color);
    }

    .fora small {
      display: block;
    }
  `,
  template: `
    <section aria-label="Quem é">
      <h3 class="text-base font-bold my-2">Quem é</h3>
      @if (itens().length) {
        <dl>
          @for (item of itens(); track item.rotulo) {
            <div [class.fora]="item.fora">
              <dt>{{ item.rotulo }}</dt>
              <dd>{{ item.valor }}</dd>
              @if (item.fora) {
                <small>
                  {{ item.fora }}{{ aparencia().foraDaRacaLiberado ? ' (liberado pelo Mestre)' : '' }}
                </small>
              }
            </div>
          }
        </dl>
      } @else {
        <p class="m-0 text-color-secondary">Sem descrição ainda.</p>
      }
      @if (podeEditar()) {
        <p-button
          label="Editar aparência"
          icon="pi pi-pencil"
          severity="secondary"
          styleClass="mt-2"
          [outlined]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="editar.emit()"
        />
      }
    </section>
  `,
})
export class FichaQuemEComponent {
  readonly aparencia = input.required<AparenciaResposta>();
  readonly podeEditar = input(false);
  readonly editar = output<void>();

  protected readonly itens = computed<Item[]>(() => {
    const a = this.aparencia();
    const fora = new Map(a.foraDaRaca.map((v) => [v.campo, v.mensagem]));
    const item = (rotulo: string, valor: string | null | undefined, campo?: CampoAparencia) =>
      valor ? [{ rotulo, valor, fora: campo && fora.get(campo) }] : [];
    return [
      ...item('Altura', a.altura == null ? null : escrever(a.altura, 'm'), 'altura'),
      ...item('Idade', a.idade == null ? null : idadeEmTexto(a.idade), 'idade'),
      ...item('Peso', a.peso == null ? null : escrever(a.peso, 'kg'), 'peso'),
      ...item('Olhos', a.olhos, 'olhos'),
      ...item('Cabelo', a.cabelo, 'cabelo'),
      ...item('Pele', a.pele, 'pele'),
      ...item('Origem', a.origem),
    ];
  });
}
