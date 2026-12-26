import { Component, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { render } from '@testing-library/angular';
import { Dialog } from 'primeng/dialog';
import { describe, expect, it, vi } from 'vitest';
import { ligarCarteira } from './carteira.testing';
import { JanelaDaCarteiraComponent } from './janela-da-carteira.component';

ligarCarteira();

@Component({
  imports: [JanelaDaCarteiraComponent],
  template: `<app-janela-da-carteira titulo="Pagar" [travada]="travada()" (fechar)="fechou()" />`,
})
class Dona {
  travada = signal(false);
  fechou = vi.fn();
}

describe('JanelaDaCarteiraComponent: Esc', () => {
  async function abrir() {
    const { fixture } = await render(Dona);
    await fixture.whenStable();
    const janela = fixture.debugElement.query(By.directive(Dialog)).componentInstance as Dialog;
    const esc = () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
    };
    return { fixture, dona: fixture.componentInstance, janela, esc };
  }

  it('parada, pede para fechar', async () => {
    const { dona, esc } = await abrir();

    esc();

    expect(dona.fechou).toHaveBeenCalledOnce();
  });

  it('com envio em curso, continua aberta e não pede para fechar', async () => {
    const { fixture, dona, janela, esc } = await abrir();
    dona.travada.set(true);
    fixture.detectChanges();

    esc();

    expect(dona.fechou).not.toHaveBeenCalled();
    expect(janela.visible).toBe(true);
  });
});
