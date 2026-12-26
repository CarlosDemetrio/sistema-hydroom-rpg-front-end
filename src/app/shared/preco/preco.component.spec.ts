import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { PrecoComponent } from './preco.component';
import { doJogo, moeda } from './moedas.testing';

function mostrar(valor: number, moedas: MoedaConfig[]) {
  const fixture = TestBed.createComponent(PrecoComponent);
  setInput(fixture.componentInstance, 'valor', valor);
  setInput(fixture.componentInstance, 'moedas', moedas);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const limpo = (n: Element) => n.textContent!.replace(/\s+/g, ' ').trim();
  return { el, frase: limpo(el), partes: [...el.querySelectorAll('.parte')].map(limpo) };
}

describe('PrecoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    ['Bronze', 12_505_003, ['1 Joia', '250 Ouro', '50 Prata', '3 Bronze']],
    ['Prata', 1250, ['12 Ouro', '50 Prata']],
    ['Ouro', 5000, ['5 Joia']],
  ])('preço em %s: uma parte por moeda, da maior para a menor, sem as zeradas', (marcada, valor, partes) => {
    expect(mostrar(valor, doJogo(marcada)).partes).toEqual(partes);
  });

  it('o leitor de tela lê uma frase, e a marca não é lida', () => {
    const { el, frase } = mostrar(12_505_003, doJogo('Bronze'));
    expect(frase).toBe('1 Joia, 250 Ouro, 50 Prata e 3 Bronze');
    const marcas = [...el.querySelectorAll('.marca')];
    expect(marcas).toHaveLength(4);
    expect(marcas.every((m) => m.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it.each(['Bronze', 'Prata', 'Ouro'])('zero com %s marcada: 0 na menor moeda', (marcada) => {
    expect(mostrar(0, doJogo(marcada)).partes).toEqual(['0 Bronze']);
  });

  it('nomes como o Mestre cadastrou', () => {
    expect(mostrar(203, [moeda(1, 'Tostão', 1, true), moeda(2, 'Real do Rei', 100)]).partes).toEqual(['2 Real do Rei', '3 Tostão']);
  });

  it('moeda marcada sem valor fixo: o número nela; sem moeda marcada: só o número, sem marca', () => {
    expect(mostrar(1250, [moeda(1, 'Ficha', null, true), moeda(2, 'Ouro', 100)]).partes).toEqual(['1.250 Ficha']);
    const { partes, el } = mostrar(50, []);
    expect(partes).toEqual(['50']);
    expect(el.querySelector('.marca')).toBeNull();
  });
});
