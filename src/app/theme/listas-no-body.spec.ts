/** A lista de um seletor dentro de um cartão abria cortada pela borda dele. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { CardModule } from '@openng/optimus-ui/card';
import { Optimus } from '@openng/optimus-ui/config';
import { SelectModule } from '@openng/optimus-ui/select';
import { vi } from 'vitest';
import { appConfig } from '../app.config';
import { ServidorService } from '../core/services/servidor.service';

@Component({
  imports: [CardModule, SelectModule],
  template: `<p-card><p-select [options]="['Humano', 'Elfo']" /></p-card>`,
})
class CartaoComSeletor {}

describe('Listas suspensas', () => {
  // o jsdom não tem matchMedia, e o seletor o consulta ao abrir
  beforeAll(() => {
    window.matchMedia ??= ((query: string) => ({
      matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
    })) as never;
  });

  it('dentro de um cartão, a lista abre no body', async () => {
    // a abertura do app lê o servidor: sem o dublê, o pedido pendente segura o whenStable
    const providers = [...appConfig.providers, { provide: ServidorService, useValue: { iniciar: vi.fn() } }];
    const { fixture, container } = await render(CartaoComSeletor, { providers });
    container.querySelector<HTMLElement>('.p-select')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    // o painel é movido no gancho de entrada da animação
    await vi.waitFor(() => expect(document.querySelector('.p-select-overlay')?.closest('.p-card')).toBeNull());

    expect(TestBed.inject(Optimus).overlayAppendTo()).toBe('body');
    const lista = document.querySelector('.p-select-overlay')!;
    expect(lista).not.toBeNull();
    expect(lista.closest('.p-card')).toBeNull();
  });

  it('o cartão não corta o que passa da borda', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    expect(css).not.toMatch(/\.p-card\b[^{}]*\{[^}]*overflow:\s*hidden/);
    expect(css).toContain(':-webkit-autofill');
  });
});
