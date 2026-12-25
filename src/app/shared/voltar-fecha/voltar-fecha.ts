import { Directive, DoCheck, OnDestroy, inject } from '@angular/core';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';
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

export const VOLTAR_FECHA = [VoltarFechaDialogo, VoltarFechaGaveta, VoltarFechaConfirmacao] as const;
