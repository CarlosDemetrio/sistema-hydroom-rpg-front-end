import { Component, Input, ɵSIGNAL as SIGNAL } from '@angular/core';
import { render } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';

import { FichaAtributosTabComponent } from './ficha-atributos-tab.component';
import { AjudaComponent } from '@shared/ajuda';
import { FichaAtributoResponse } from '@core/models/ficha.model';

@Component({ selector: 'app-ajuda', template: '<span [attr.data-ajuda]="chave"></span>' })
class AjudaStub {
  @Input() chave = '';
}

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, unknown>)[nome] as Record<symbol, any>;
  const no = sinal[SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

const atributo = (id: number, sigla: string): FichaAtributoResponse => ({
  id, atributoConfigId: id, atributoNome: 'Atributo ' + sigla, atributoAbreviacao: sigla,
  base: 3, nivel: 1, outros: 0, total: 4, impeto: 2,
});

async function montar(inputs: Record<string, unknown>) {
  TestBed.overrideComponent(FichaAtributosTabComponent, {
    remove: { imports: [AjudaComponent] },
    add: { imports: [AjudaStub] },
  });
  const r = await render(FichaAtributosTabComponent, { detectChangesOnRender: false });
  for (const [k, v] of Object.entries(inputs)) setSignalInput(r.fixture.componentInstance, k, v);
  r.fixture.detectChanges();
  return { ...r, texto: () => (r.container.textContent ?? '').replace(/\s+/g, ' ') };
}

describe('FichaAtributosTabComponent', () => {
  it('uma linha por atributo, sem tabela, com o total e a conta', async () => {
    const { container, texto } = await montar({ atributos: [atributo(1, 'FOR'), atributo(2, 'VIG')] });
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('table')).toBeNull();
    expect(texto()).toContain('Atributo FOR (FOR)');
    expect(texto()).toContain('base 3 · nível 1 · outros 0 · ímpeto 2,0');
  });

  it('um "?" no título e outro só no primeiro ímpeto', async () => {
    const { container } = await montar({ atributos: [atributo(1, 'FOR'), atributo(2, 'VIG')] });
    const chaves = [...container.querySelectorAll('[data-ajuda]')].map((e) => e.getAttribute('data-ajuda'));
    expect(chaves).toEqual(['ficha.atributos', 'ficha.impeto']);
  });

  it('ímpeto nulo do servidor não derruba a aba', async () => {
    const { container, texto } = await montar({
      atributos: [{ ...atributo(1, 'FOR'), impeto: null }, atributo(2, 'VIG')],
    });
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(texto()).toContain('ímpeto —');
  });

  it('sem atributos explica o que falta', async () => {
    const { texto } = await montar({ atributos: [] });
    expect(texto()).toContain('Esta ficha ainda não tem atributos');
  });

  it('não repete o aviso de pontos a mais, que a aba já dá em cima', async () => {
    const { texto } = await montar({
      atributos: [atributo(1, 'FOR')], pontosAtributoTotal: 5, pontosAtributoUsados: 7,
    });
    expect(texto()).not.toContain('a mais');
  });
});
