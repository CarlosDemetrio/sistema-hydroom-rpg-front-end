/**
 * FichaItemCardComponent — Spec: a linha de um item da mochila.
 *
 * NOTA JIT: input.required() => usar setSignalInput() antes de detectChanges().
 */

import { Input, NO_ERRORS_SCHEMA, Output } from '@angular/core';
import { render, screen, fireEvent } from '@testing-library/angular';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { describe, it, expect, vi } from 'vitest';
import { FichaItemAcaoComponent, FichaItemCardComponent, FichaItemMotivosComponent } from './ficha-item-card.component';
import { FichaItemViewModel } from '@core/models/ficha-item.model';

// JIT: o botão de ação é filho da linha e só recebe os input() assim
for (const nome of ['item', 'idMotivos', 'rascunho']) {
  Input({ isSignal: true, alias: nome } as Input)(FichaItemMotivosComponent.prototype, nome);
}
for (const nome of ['item', 'podeEditar', 'ocupado', 'rascunho', 'idMotivos']) {
  Input({ isSignal: true, alias: nome } as Input)(FichaItemAcaoComponent.prototype, nome);
}
for (const nome of ['equipar', 'desequipar', 'usar']) Output(nome)(FichaItemAcaoComponent.prototype, nome);

// ---------------------------------------------------------------------------
// Helper JIT — Armadilha 1: atribuir valor a input.required() signal
// ---------------------------------------------------------------------------

function setSignalInput<T>(component: unknown, inputName: string, value: T): void {
  const signalFn = (component as Record<string, unknown>)[inputName];
  if (signalFn && (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol]) {
    const node = (signalFn as Record<symbol, unknown>)[
      SIGNAL_SYM as symbol
    ] as {
      applyValueToInputSignal: (node: unknown, v: T) => void;
    };
    node.applyValueToInputSignal(node, value);
  }
}

// ---------------------------------------------------------------------------
// Dados de teste
// ---------------------------------------------------------------------------

function makeItem(overrides: Partial<FichaItemViewModel> = {}): FichaItemViewModel {
  return {
    id: 1,
    fichaId: 10,
    itemConfigId: 5,
    nome: 'Espada Curta',
    equipado: false,
    duracaoAtual: 80,
    duracaoPadrao: 100,
    quantidade: 1,
    peso: 2.0,
    pesoEfetivo: 2.0,
    notas: null,
    adicionadoPor: 'Mestre',
    raridadeId: 1,
    raridadeNome: 'Comum',
    raridadeCor: '#9d9d9d',
    raridadeCorEfetiva: '#9d9d9d',
    dataCriacao: '2024-01-01T00:00:00',
    estaQuebrado: false,
    isCustomizado: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Helper para renderizar com inputs
// ---------------------------------------------------------------------------

async function renderCard(
  item: FichaItemViewModel,
  podeEditar = true,
) {
  const { fixture } = await render(FichaItemCardComponent, {
    schemas: [NO_ERRORS_SCHEMA],
    detectChangesOnRender: false,
  });
  setSignalInput(fixture.componentInstance, 'item', item);
  setSignalInput(fixture.componentInstance, 'podeEditar', podeEditar);
  fixture.detectChanges();
  return fixture;
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent!.replace(/\s+/g, ' ');
const botao = (nome: string) => screen.queryByRole('button', { name: nome }) as HTMLButtonElement | null;

describe('FichaItemCardComponent', () => {
  it('mostra nome, raridade, peso e quantidade', async () => {
    const f = await renderCard(makeItem({ raridadeNome: 'Incomum', quantidade: 3 }));
    expect(texto(f)).toContain('Espada Curta');
    expect(texto(f)).toContain('Incomum');
    expect(texto(f)).toContain('2 kg · 3x');
  });

  it('a cor do Mestre vai só no quadrado ao lado, nunca no texto', async () => {
    const f = await renderCard(makeItem({ raridadeNome: 'Rara', raridadeCorEfetiva: '#ffff00' }));
    const quadrado = f.nativeElement.querySelector('.raridade') as HTMLElement;
    expect(quadrado.style.backgroundColor).toBe('rgb(255, 255, 0)');
    expect(quadrado.textContent).toBe('');
    expect(quadrado.parentElement!.getAttribute('style')).toBeNull();
  });

  it('item do catálogo sem raridade não vira "Customizado"', async () => {
    const f = await renderCard(makeItem({ raridadeNome: null, raridadeId: null }));
    expect(texto(f)).not.toContain('Customizado');
    expect(f.nativeElement.querySelector('.raridade')).toBeNull();
  });

  it('item próprio diz "Customizado" uma vez', async () => {
    const f = await renderCard(makeItem({ isCustomizado: true, itemConfigId: null }));
    expect(texto(f).match(/Customizado/g)).toHaveLength(1);
  });

  it('quebrado mostra a etiqueta, desabilita "Equipar" e diz o motivo', async () => {
    const f = await renderCard(makeItem({ estaQuebrado: true, duracaoAtual: 0 }));
    expect(texto(f)).toContain('Quebrado');
    expect(texto(f)).toContain('Item quebrado');
    expect(botao('Equipar Espada Curta')!.disabled).toBe(true);
  });

  it('"Equipar" emite o id', async () => {
    const f = await renderCard(makeItem({ id: 7 }));
    const spy = vi.fn();
    f.componentInstance.equipar.subscribe(spy);
    fireEvent.click(botao('Equipar Espada Curta')!);
    expect(spy).toHaveBeenCalledWith(7);
  });

  it('"Tirar" emite o id', async () => {
    const f = await renderCard(makeItem({ id: 42, equipado: true }));
    const spy = vi.fn();
    f.componentInstance.desequipar.subscribe(spy);
    fireEvent.click(botao('Tirar Espada Curta')!);
    expect(spy).toHaveBeenCalledWith(42);
  });

  it('tocar no resto da linha abre o detalhe', async () => {
    const f = await renderCard(makeItem({ id: 99 }));
    const spy = vi.fn();
    f.componentInstance.verDetalhes.subscribe(spy);
    fireEvent.click(botao('Ver detalhes de Espada Curta')!);
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ id: 99 }));
  });

  it('quem não edita não equipa', async () => {
    await renderCard(makeItem(), false);
    expect(botao('Equipar Espada Curta')!.disabled).toBe(true);
  });

  describe('"Equipar" só no que se veste ou dá algo vestido (FE-225)', () => {
    const acao = () => screen.queryByRole('button', { name: /^Equipar/ });

    it.each([
      ['mochila, sem efeito', { categoria: 'AVENTURA', efeitos: [], dados: [] }, false],
      ['foco com efeito', { categoria: 'FERRAMENTA', efeitos: ['+1 em Magia'] }, true],
      ['espada sem efeito escrito', { categoria: 'ARMA' }, true],
      ['ferramenta com efeito só neste personagem', { categoria: 'FERRAMENTA', efeitosProprios: [{ id: 1 }] }, true],
      ['ferramenta que dá dado', { categoria: 'FERRAMENTA', dados: [{ nome: null, dado: 'D6' }] }, true],
      ['item de servidor antigo, sem categoria', {}, true],
    ])('%s', async (_, extra, aparece) => {
      await renderCard(makeItem(extra as Partial<FichaItemViewModel>));
      expect(!!acao()).toBe(aparece);
    });
  });
});
