import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { FichaItemDetalheDrawerComponent } from './ficha-item-detalhe-drawer.component';

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

describe('FichaItemDetalheDrawerComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('o valor de gastar durabilidade volta a 1 ao abrir outro item', () => {
    TestBed.overrideComponent(FichaItemDetalheDrawerComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(FichaItemDetalheDrawerComponent).componentInstance as any;
    definir(c, 'item', { id: 1 });
    c.decrementoValue.set(7);
    definir(c, 'item', { id: 1, duracaoAtual: 3 });
    expect(c.decrementoValue()).toBe(7);
    definir(c, 'item', { id: 2 });
    expect(c.decrementoValue()).toBe(1);
  });
});
