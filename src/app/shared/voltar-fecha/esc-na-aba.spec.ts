/** A aba do PrimeNG segura as teclas: com o foco nela, o Esc não chegava à janela. */
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Dialog } from 'primeng/dialog';
import { TabsModule } from 'primeng/tabs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VOLTAR_FECHA } from './voltar-fecha';

@Component({
  imports: [VOLTAR_FECHA, Dialog, TabsModule],
  template: `
    <p-dialog header="Editar" [visible]="aberta()" (visibleChange)="pediu($event)" [closable]="fecha()">
      <p-tabs value="a">
        <p-tablist><p-tab value="a">Dados</p-tab><p-tab value="b">Efeitos</p-tab></p-tablist>
      </p-tabs>
    </p-dialog>
    <p-dialog header="Por cima" [visible]="outra()" (visibleChange)="outra.set($event)">texto</p-dialog>
  `,
})
class Tela {
  readonly aberta = signal(false);
  readonly outra = signal(false);
  readonly fecha = signal(true);
  pedidos = 0;

  pediu(visivel: boolean): void {
    if (!visivel) this.pedidos++;
    this.aberta.set(visivel);
  }
}

describe('Esc com o foco numa aba', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  const aba = () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!;
  const tecla = (key: string) => aba().dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));

  async function abrir(fecha = true) {
    const fixture = TestBed.createComponent(Tela);
    const tela = fixture.componentInstance;
    tela.fecha.set(fecha);
    tela.aberta.set(true);
    await vi.waitFor(() => expect(aba()).toBeTruthy());
    await fixture.whenStable();
    return { fixture, tela };
  }

  it('pede para fechar, uma vez só', async () => {
    const { tela } = await abrir();
    tecla('Escape');
    expect(tela.pedidos).toBe(1);
  });

  it('as outras teclas continuam com a aba', async () => {
    const { tela } = await abrir();
    tecla('ArrowRight');
    expect(tela.pedidos).toBe(0);
    expect(tela.aberta()).toBe(true);
  });

  it('janela que não fecha continua aberta', async () => {
    const { tela } = await abrir(false);
    tecla('Escape');
    expect(tela.pedidos).toBe(0);
  });

  it('com outra janela por cima, só a de cima fecha', async () => {
    const { fixture, tela } = await abrir();
    tela.outra.set(true);
    await vi.waitFor(() => expect(document.querySelectorAll('.p-dialog').length).toBe(2));
    await fixture.whenStable();
    tecla('Escape');
    expect(tela.pedidos).toBe(0);
    expect(tela.outra()).toBe(false);
  });
});
