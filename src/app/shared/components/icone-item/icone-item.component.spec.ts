import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { IconeItemComponent } from './icone-item.component';
import { ICONES_DISPONIVEIS } from './icones-disponiveis';

registrarInputs(IconeItemComponent, ['imagem', 'icone', 'categoria']);

async function montar(valores: { imagem?: unknown; icone?: string | null; categoria?: string }) {
  const fixture = TestBed.createComponent(IconeItemComponent);
  for (const [nome, valor] of Object.entries(valores)) {
    const no = (fixture.componentInstance as any)[nome][SIGNAL];
    no.applyValueToInputSignal(no, valor);
  }
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const foto = { url: '/grande.webp', urlMiniatura: '/mini.webp' };

describe('IconeItemComponent', () => {
  beforeEach(() => ICONES_DISPONIVEIS.add('lorc/broadsword'));
  afterEach(() => ICONES_DISPONIVEIS.clear());

  it('a foto do Mestre vence o ícone', async () => {
    const el = await montar({ imagem: foto, icone: 'lorc/broadsword', categoria: 'ARMA' });
    expect(el.querySelector('img')!.getAttribute('src')).toBe('/mini.webp');
    expect(el.querySelector('.desenho')).toBeNull();
  });

  it('o ícone vence a categoria e é decorativo', async () => {
    const el = await montar({ icone: 'lorc/broadsword', categoria: 'ARMA' });
    expect(el.querySelector('.desenho')).not.toBeNull();
    expect(el.querySelector('i')).toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it.each(['../x', 'https://site.com/a.svg', '', 'lorc/arquivo-que-falta', null])(
    '"%s" cai no ícone da categoria',
    async (icone) => {
      const el = await montar({ icone, categoria: 'ARMA' });
      expect(el.querySelector('.desenho')).toBeNull();
      expect(el.querySelector('i')!.className).toBe('pi pi-hammer');
    },
  );
});
