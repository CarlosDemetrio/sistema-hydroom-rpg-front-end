/** FE-178: a lista nunca fica numa página que não existe */
import { render, fireEvent } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, ɵSIGNAL } from '@angular/core';
import { MessageService } from 'primeng/api';

import { BaseConfigTableComponent } from './base-config-table.component';
import { ConfigLoadState } from './config-load-state.service';
import { registrarTags } from '@shared/tags/tags.testing';

registrarTags();

function definir(comp: unknown, nome: string, valor: unknown): void {
  const no = (comp as Record<string, any>)[nome][ɵSIGNAL];
  no.applyValueToInputSignal(no, valor);
}

const itens = (quantos: number) =>
  Array.from({ length: quantos }, (_, i) => ({ id: i + 1, nome: `Item ${String(i + 1).padStart(2, '0')}` }));

async function montar(quantos: number) {
  const { fixture } = await render(BaseConfigTableComponent, {
    detectChangesOnRender: false,
    providers: [MessageService],
    schemas: [NO_ERRORS_SCHEMA],
  });
  const comp = fixture.componentInstance;
  definir(comp, 'titulo', 'Itens');
  definir(comp, 'columns', [{ field: 'nome', header: 'Nome' }]);
  definir(comp, 'items', itens(quantos));

  const el: HTMLElement = fixture.nativeElement;
  const assentar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await assentar();

  return {
    comp,
    assentar,
    nomes: () => [...el.querySelectorAll('tbody td.titulo-linha')].map((td) => td.textContent!.trim()),
    paginaAtual: () => el.querySelector('.p-paginator-page-selected')?.textContent?.trim() ?? null,
    irPara: async (pagina: number) => {
      const botao = [...el.querySelectorAll<HTMLElement>('.p-paginator-page')].find(
        (b) => b.textContent!.trim() === String(pagina),
      )!;
      fireEvent.click(botao);
      await assentar();
    },
    trocar: async (nome: string, valor: unknown) => {
      definir(comp, nome, valor);
      await assentar();
    },
    buscar: async (termo: string, resultado: unknown[]) => {
      const sub = comp.onSearch.subscribe(() => definir(comp, 'items', resultado));
      fireEvent.input(el.querySelector('input[aria-label^="Buscar"]')!, { target: { value: termo } });
      sub.unsubscribe();
      await assentar();
    },
  };
}

describe('BaseConfigTableComponent: página válida (FE-178)', () => {
  it('buscar na página 3 volta à primeira, com as 2 linhas à vista', async () => {
    const t = await montar(30);
    await t.irPara(3);
    expect(t.nomes()[0]).toBe('Item 21');

    await t.buscar('x', itens(30).slice(3, 5));

    expect(t.nomes()).toEqual(['Item 04', 'Item 05']);
    expect(t.paginaAtual()).toBeNull();
  });

  it('busca que ainda dá várias páginas também volta à primeira', async () => {
    const t = await montar(40);
    await t.irPara(3);

    await t.buscar('x', itens(40).slice(0, 25));

    expect(t.paginaAtual()).toBe('1');
    expect(t.nomes()[0]).toBe('Item 01');
  });

  it('limpar a busca volta à primeira', async () => {
    const t = await montar(30);
    await t.buscar('x', itens(2));
    await t.buscar('', itens(30));
    await t.irPara(3);
    await t.buscar('x', itens(2));

    await t.buscar('', itens(30));

    expect(t.paginaAtual()).toBe('1');
    expect(t.nomes()[0]).toBe('Item 01');
  });

  it('filtro próprio da tela volta à primeira', async () => {
    const t = await montar(40);
    await t.irPara(3);

    definir(t.comp, 'recorte', 'raca:1');
    await t.trocar('items', itens(25));

    expect(t.paginaAtual()).toBe('1');
    expect(t.nomes()[0]).toBe('Item 01');
  });

  it('agrupar e desagrupar volta à primeira', async () => {
    const t = await montar(30);
    await t.irPara(3);

    await t.trocar('grupos', []);
    await t.trocar('grupos', null);

    expect(t.paginaAtual()).toBe('1');
  });

  it('excluir o único da última página vai para a última que existe', async () => {
    const t = await montar(21);
    await t.irPara(3);

    await t.trocar('items', itens(20));

    expect(t.paginaAtual()).toBe('2');
    expect(t.nomes()[0]).toBe('Item 11');
  });

  it('encolher várias páginas de uma vez vai para a última', async () => {
    const t = await montar(40);
    await t.irPara(4);

    await t.trocar('items', itens(12));

    expect(t.paginaAtual()).toBe('2');
    expect(t.nomes()).toEqual(['Item 11', 'Item 12']);
  });

  it('trocar de jogo com a lista aberta volta à primeira', async () => {
    const t = await montar(30);
    await t.irPara(3);

    TestBed.inject(ConfigLoadState).jogoTrocou();
    await t.trocar('items', []);
    await t.trocar('items', itens(30));

    expect(t.paginaAtual()).toBe('1');
    expect(t.nomes()[0]).toBe('Item 01');
  });

  it('recarregar os mesmos dados na página 2 permanece', async () => {
    const t = await montar(30);
    await t.irPara(2);

    await t.trocar('items', itens(30));
    await t.trocar('loading', true);
    await t.trocar('loading', false);

    expect(t.paginaAtual()).toBe('2');
    expect(t.nomes()[0]).toBe('Item 11');
  });
});
