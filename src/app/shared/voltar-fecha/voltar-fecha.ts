import { Directive, DoCheck, ElementRef, OnDestroy, inject } from '@angular/core';
import { AutoComplete } from 'primeng/autocomplete';
import { ColorPicker } from 'primeng/colorpicker';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';
import { Menu } from 'primeng/menu';
import { MultiSelect } from 'primeng/multiselect';
import { Popover } from 'primeng/popover';
import { Select } from 'primeng/select';
import { Sobreposicao, VoltarFechaService } from './voltar-fecha.service';

/** Liga o "voltar" do celular a uma sobreposição do PrimeNG. */
@Directive()
abstract class VoltarFecha implements DoCheck, OnDestroy, Sobreposicao {
  private readonly voltar = inject(VoltarFechaService);
  private registrada = false;

  abstract aberta(): boolean;
  abstract fechar(): void;

  ngDoCheck(): void {
    const aberta = this.aberta();
    if (aberta === this.registrada) return;
    this.registrada = aberta;
    if (aberta) this.voltar.abriu(this);
    else this.voltar.fechou(this);
  }

  ngOnDestroy(): void {
    this.voltar.fechou(this);
  }
}

@Directive({
  // Vale para todo diálogo do componente que importa VOLTAR_FECHA, sem atributo para esquecer
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'p-dialog',
})
export class VoltarFechaDialogo extends VoltarFecha {
  private readonly dialogo = inject(Dialog, { self: true });

  aberta(): boolean {
    return !!this.dialogo.visible;
  }

  fechar(): void {
    if (this.dialogo.closable) {
      this.dialogo.close(new Event('voltar'));
      return;
    }
    // Sem o X do PrimeNG, vale o botão "Fechar" da tela, que já pergunta antes de perder texto
    this.dialogo.container()?.querySelector<HTMLElement>(
      '.p-dialog-header button[aria-label="Fechar"], .p-dialog-header [aria-label="Fechar"] button',
    )?.click();
  }
}

@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'p-drawer',
})
export class VoltarFechaGaveta extends VoltarFecha {
  private readonly gaveta = inject(Drawer, { self: true });

  aberta(): boolean {
    return !!this.gaveta.visible;
  }

  fechar(): void {
    this.gaveta.close(new Event('voltar'));
  }
}

@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'p-confirmDialog, p-confirmdialog, p-confirm-dialog',
})
export class VoltarFechaConfirmacao extends VoltarFecha {
  private readonly confirmacao = inject(ConfirmDialog, { self: true });

  aberta(): boolean {
    return !!this.confirmacao.visible;
  }

  /** O mesmo que o X da pergunta: cancela. */
  fechar(): void {
    this.confirmacao.close();
  }
}

/** Menu, balão ou lista suspensa: fecha como o toque fora, e não sobrevive à troca de tela. */
@Directive()
abstract class VoltarFechaLista extends VoltarFecha {
  readonly lista = true;
  protected abstract readonly alvo: { overlayVisible?: boolean | null; hide(): void };

  aberta(): boolean {
    return !!this.alvo.overlayVisible;
  }

  fechar(): void {
    this.alvo.hide();
  }
}

// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-menu' })
export class VoltarFechaMenu extends VoltarFechaLista {
  protected readonly alvo = inject(Menu, { self: true });
}

// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-popover' })
export class VoltarFechaBalao extends VoltarFechaLista {
  protected readonly alvo = inject(Popover, { self: true });
}

// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-select' })
export class VoltarFechaEscolha extends VoltarFechaLista {
  protected readonly alvo = inject(Select, { self: true });
}

// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-multiselect, p-multiSelect' })
export class VoltarFechaEscolhas extends VoltarFechaLista {
  protected readonly alvo = inject(MultiSelect, { self: true });
}

// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-autocomplete, p-autoComplete' })
export class VoltarFechaSugestoes extends VoltarFechaLista {
  protected readonly alvo = inject(AutoComplete, { self: true });
}

// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-colorpicker, p-colorPicker' })
export class VoltarFechaCor extends VoltarFechaLista {
  protected readonly alvo = inject(ColorPicker, { self: true });
}

/**
 * "Linhas por página": a lista é de dentro da tabela, fora do alcance das diretivas daqui.
 * Quem avisa que abriu é o `aria-expanded` dela.
 */
// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'p-table, p-paginator' })
export class VoltarFechaPaginacao implements OnDestroy, Sobreposicao {
  readonly lista = true;
  private readonly voltar = inject(VoltarFechaService);
  private readonly raiz: HTMLElement = inject(ElementRef).nativeElement;
  private readonly observador = new MutationObserver(() => {
    if (this.aberta()) this.voltar.abriu(this);
    else this.voltar.fechou(this);
  });

  constructor() {
    this.observador.observe(this.raiz, { subtree: true, attributeFilter: ['aria-expanded'] });
  }

  private escolha(): HTMLElement | null {
    return this.raiz.querySelector('.p-paginator [role="combobox"][aria-expanded="true"]');
  }

  aberta(): boolean {
    return !!this.escolha();
  }

  fechar(): void {
    this.escolha()?.click();
  }

  ngOnDestroy(): void {
    this.observador.disconnect();
    this.voltar.fechou(this);
  }
}

export const VOLTAR_FECHA = [
  VoltarFechaDialogo,
  VoltarFechaGaveta,
  VoltarFechaConfirmacao,
  VoltarFechaMenu,
  VoltarFechaBalao,
  VoltarFechaEscolha,
  VoltarFechaEscolhas,
  VoltarFechaSugestoes,
  VoltarFechaCor,
  VoltarFechaPaginacao,
] as const;
