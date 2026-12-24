import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAVETA } from './gaveta';

@Component({
  imports: [GAVETA],
  template: `
    @if (tela()) {
      <p-drawer [visible]="aberta()" (visibleChange)="aberta.set($event)" [blockScroll]="true">menu</p-drawer>
    }
    <p-drawer [visible]="outra()">outra</p-drawer>
  `,
})
class TelaComGaveta {
  readonly tela = signal(true);
  readonly aberta = signal(false);
  readonly outra = signal(false);
}

describe('GAVETA', () => {
  const mascaras = () => document.querySelectorAll('.p-drawer-mask').length;
  const travada = () => document.body.classList.contains('p-overflow-hidden');

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('.p-drawer-mask, .dialogo-falso').forEach(e => e.remove());
    document.body.classList.remove('p-overflow-hidden');
  });

  async function abrir() {
    const fixture = TestBed.createComponent(TelaComGaveta);
    await fixture.whenStable();
    fixture.componentInstance.aberta.set(true);
    await vi.waitFor(() => expect(mascaras()).toBe(1));
    expect(travada()).toBe(true);
    return { fixture, tela: fixture.componentInstance };
  }

  it('destruída logo depois de fechar, não deixa máscara nem trava de rolagem', async () => {
    const { fixture, tela } = await abrir();

    tela.aberta.set(false);
    fixture.detectChanges();
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(0);
    expect(travada()).toBe(false);
  });

  it('destruída durante a saída da máscara, também não', async () => {
    const { fixture, tela } = await abrir();

    tela.aberta.set(false);
    await vi.waitFor(() => expect(document.querySelector('.p-overlay-mask-leave-active')).toBeTruthy());
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(0);
    expect(travada()).toBe(false);
  });

  it('não mexe na máscara de outra gaveta aberta', async () => {
    const { fixture, tela } = await abrir();
    tela.outra.set(true);
    await vi.waitFor(() => expect(mascaras()).toBe(2));

    tela.aberta.set(false);
    fixture.detectChanges();
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(1);
  });

  it('com um diálogo aberto, a rolagem continua travada', async () => {
    const { fixture, tela } = await abrir();
    const dialogo = document.body.appendChild(document.createElement('div'));
    dialogo.className = 'dialogo-falso';
    dialogo.setAttribute('data-p-scrollblocker-active', 'true');

    tela.aberta.set(false);
    fixture.detectChanges();
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(0);
    expect(travada()).toBe(true);
  });
});
