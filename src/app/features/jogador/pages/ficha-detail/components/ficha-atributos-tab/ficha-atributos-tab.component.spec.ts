import { Component, Input, ɵSIGNAL as SIGNAL } from '@angular/core';
import { fireEvent, screen } from '@testing-library/angular';
import { render } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';

import { FichaAtributosTabComponent } from './ficha-atributos-tab.component';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { AjudaComponent } from '@shared/ajuda';
import { FichaAtributoResponse } from '@core/models/ficha.model';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();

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

for (const nome of ['parcelas', 'total', 'numero', 'comLigacao']) {
  Input({ isSignal: true, alias: nome } as Input)(ParcelasComponent.prototype, nome);
}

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

  it('tocar no total mostra de onde veio, com o excesso de peso', async () => {
    const t = await montar({
      atributos: [atributo(1, 'AGI')],
      origens: [{ id: 1, configId: 1, nome: 'Atributo AGI', total: 4, origens: [
        { origem: 'PONTOS', nome: 'Pontos', valor: 6, insolitus: false, formula: null, atributos: null },
        { origem: 'CONDICAO', nome: 'Excesso de peso', valor: -2, insolitus: false, formula: null, atributos: null },
      ] }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Atributo AGI: total 4. Ver de onde vem' }));
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    t.fixture.detectChanges();

    const gaveta = document.body.textContent!.replace(/\s+/g, ' ');
    expect(gaveta).toContain('Excesso de peso −2');
  });

  it('sem as origens do servidor, o total não é botão', async () => {
    await montar({ atributos: [atributo(1, 'AGI')] });
    expect(screen.queryByRole('button', { name: /Ver de onde vem/ })).toBeNull();
  });

  it('sem atributos explica o que falta', async () => {
    const { texto } = await montar({ atributos: [] });
    expect(texto()).toContain('Esta ficha ainda não tem atributos');
  });

  it('(FE-206) mostra o placar único, com quanto passou', async () => {
    const { texto } = await montar({
      atributos: [atributo(1, 'FOR')], pontosAtributoTotal: 5, pontosAtributoUsados: 7,
    });
    expect(texto()).toContain('Gastos 7 de 5 · 2 a mais');
  });

  it('sem as origens, a linha mostra o ajuste, e assim fecha com o total', async () => {
    const { texto } = await montar({ atributos: [{ ...atributo(1, 'FOR'), total: 2 }] });
    expect(texto()).toContain('base 3 · nível 1 · outros 0 · ajuste −2 · ímpeto');
  });

  it('com as origens, uma linha só: nome, ímpeto e total; as parcelas ficam na conta', async () => {
    const { container, texto } = await montar({ atributos: [atributo(1, 'FOR'), atributo(2, 'VIG')], origens: [] });
    expect(texto()).toContain('Atributo FOR (FOR)');
    expect(texto()).toContain('ímpeto 2,0');
    expect(texto()).not.toContain('base 3');
    expect(container.querySelectorAll('li')[0].querySelectorAll('.linha-secundaria')).toHaveLength(0);
  });

  it('com as origens, um "?" só, no título, explica o total e o ímpeto', async () => {
    const { container } = await montar({ atributos: [atributo(1, 'FOR'), atributo(2, 'VIG')], origens: [] });
    expect(container.querySelectorAll('li [data-ajuda]')).toHaveLength(0);
    const chaves = [...container.querySelectorAll('[data-ajuda]')].map((e) => e.getAttribute('data-ajuda'));
    expect(chaves).toEqual(['ficha.atributosComImpeto']);
  });
});

describe('FichaAtributosTabComponent: penalidade', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('total negativo aparece com o sinal e na cor de perda', async () => {
    const { container } = await montar({ atributos: [{ ...atributo(1, 'AGI'), total: -2 }] });
    const total = container.querySelector('.total') as HTMLElement;

    expect(total.textContent?.trim()).toBe('−2');
    expect(total.style.color).toBe('var(--app-perda)');
  });

  it.each([[false, 0], [true, 1]])('Mestre do jogo: %s, ligações para a configuração: %i (FE-99)', async (isMestre, quantas) => {
    const t = await montar({
      atributos: [atributo(1, 'AGI')], comLigacao: isMestre,
      origens: [{ id: 1, configId: 1, nome: 'Atributo AGI', total: 4, origens: [
        { origem: 'RACA', nome: 'Serra', valor: 4, insolitus: false, formula: null, atributos: null },
      ] }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Atributo AGI: total 4. Ver de onde vem' }));
    t.fixture.detectChanges();

    expect(screen.queryAllByRole('link', { name: 'Raça: Serra, +4. Abrir em Configurações' })).toHaveLength(quantas);
  });
});
