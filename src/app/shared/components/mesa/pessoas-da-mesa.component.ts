import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { PessoaDaMesa } from '@core/models/mesa.model';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';

/** Quem está na mesa, numa fila que rola para o lado */
@Component({
  selector: 'app-pessoas-da-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FotoUsuarioComponent],
  template: `
    <ul class="flex gap-3 m-0 p-0 list-none overflow-x-auto">
      @for (pessoa of pessoas(); track $index) {
        <li class="pessoa flex flex-column align-items-center flex-shrink-0 text-center">
          <app-foto-usuario
            tamanho="large"
            [class.apagada]="pessoa.fora"
            [nome]="pessoa.nome"
            [foto]="pessoa.imagem ?? pessoa.foto"
          />
          <span class="w-full text-sm white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ pessoa.nome }}</span>
          @if (pessoa.querRolar) {
            <span class="text-xs">quer rolar</span>
          }
          @if (pessoa.fora) {
            <span class="text-xs text-color-secondary">fora agora</span>
          }
        </li>
      }
    </ul>
  `,
  styles: [`
    :host {
      display: block;
    }

    .pessoa {
      width: 4.5rem;
    }

    /* Sem foto, o círculo tem o tom do fundo da página no claro: a borda é que o desenha */
    :host ::ng-deep .p-avatar {
      box-shadow: inset 0 0 0 1px var(--app-campo-borda);
    }

    .apagada {
      opacity: 0.45;
    }
  `],
})
export class PessoasDaMesaComponent {
  readonly pessoas = input.required<PessoaDaMesa[]>();
}
