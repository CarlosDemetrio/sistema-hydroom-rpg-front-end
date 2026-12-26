import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { DrawerModule } from 'primeng/drawer';

import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { DadoDaFicha } from './dado-da-ficha';
import { ContaAberta, ContaComDadoComponent } from './conta-com-dado.component';
import { comSinal } from './parcelas.component';

export type { ContaAberta } from './conta-com-dado.component';

/** A conta de um número da ficha, aberta por quem tocou nele. */
@Component({
  selector: 'app-gaveta-da-conta',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, DrawerModule, ContaComDadoComponent],
  template: `
    <p-drawer
      [position]="tela.celular() ? 'bottom' : 'right'"
      [header]="titulo()"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '448px' }"
      [visible]="!!conta()"
      (visibleChange)="$event || fechar.emit()"
    >
      @if (conta(); as c) {
        <app-conta-com-dado [conta]="c" [dado]="dado()" [de]="de()" [daFicha]="daFicha()" [jogoId]="jogoId()" />
      }
    </p-drawer>
  `,
})
export class GavetaDaContaComponent {
  readonly conta = input<ContaAberta | null>(null);
  /** Faces do dado; nulo mostra só a conta */
  readonly dado = input<number | null>(null);
  /** De quem é o número, quando a tela tem várias fichas */
  readonly de = input<string | null>(null);
  readonly daFicha = input<DadoDaFicha | null>(null);
  /** O jogo da ficha, para saber se dá para rolar o dado aqui */
  readonly jogoId = input<number | null>(null);
  readonly fechar = output<void>();
  protected readonly tela = inject(TelaCelular);
  protected readonly titulo = computed(() => {
    const c = this.conta();
    if (!c) return '';
    return this.dado() ? `${c.nome} ${comSinal(c.total)}` : c.nome;
  });
}
