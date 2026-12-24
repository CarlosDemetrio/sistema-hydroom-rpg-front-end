/** A lista de um seletor dentro de um cartão abria cortada pela borda dele. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { CardModule } from 'primeng/card';
import { PrimeNG } from 'primeng/config';
import { SelectModule } from 'primeng/select';
import { vi } from 'vitest';
import { appConfig } from '../app.config';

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
    const { fixture, container } = await render(CartaoComSeletor, { providers: appConfig.providers });
    container.querySelector<HTMLElement>('.p-select')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    // o painel é movido no gancho de entrada da animação
    await vi.waitFor(() => expect(document.querySelector('.p-select-overlay')?.closest('.p-card')).toBeNull());

    expect(TestBed.inject(PrimeNG).overlayAppendTo()).toBe('body');
    const lista = document.querySelector('.p-select-overlay')!;
    expect(lista).not.toBeNull();
    expect(lista.closest('.p-card')).toBeNull();
  });

  it('o cartão não corta o que passa da borda', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    expect(/\n\.p-card \{([^}]*)\}/.exec(css)![1]).not.toContain('overflow: hidden');
    expect(css).toContain(':-webkit-autofill');
  });
});
