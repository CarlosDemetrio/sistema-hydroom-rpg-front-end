/**
 * PontosNivelComponent — o mesmo formulário para classe e raça (QA-36).
 * Renderiza o template real; os inputs são preenchidos via SIGNAL (JIT).
 */
import { render, screen } from '@testing-library/angular';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { vi } from 'vitest';

import { PontosNivelComponent } from './pontos-nivel.component';

const nivel1 = { id: 100, nivel: 1, pontosAtributo: 2, pontosVantagem: 1 };
const nivel5 = { id: 101, nivel: 5, pontosAtributo: 3, pontosVantagem: 2 };

async function montar(inputs: Record<string, unknown> = {}) {
  const result = await render(PontosNivelComponent, { detectChangesOnRender: false });
  const comp = result.fixture.componentInstance;
  for (const [nome, valor] of Object.entries(inputs)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const node = (comp as any)[nome][SIGNAL];
    node.applyValueToInputSignal(node, valor);
  }
  result.fixture.detectChanges();
  const salvar = vi.fn();
  const remover = vi.fn();
  comp.salvar.subscribe(salvar);
  comp.remover.subscribe(remover);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { ...result, comp: comp as any, salvar, remover };
}

describe('PontosNivelComponent', () => {
  it('mostra os campos sem precisar de um clique antes', async () => {
    await montar();

    expect(screen.getByLabelText('Nível')).toBeTruthy();
    expect(screen.getByLabelText('Pontos de atributo')).toBeTruthy();
    expect(screen.getByLabelText('Pontos de vantagem')).toBeTruthy();
    expect(screen.getByText(/Nenhum nível configurado/)).toBeTruthy();
  });

  it('lista por nível, sem tabela que role para o lado', async () => {
    const { container } = await montar({ pontos: [nivel5, nivel1] });

    const titulos = [...container.querySelectorAll('[data-nivel]')].map((e) =>
      e.getAttribute('data-nivel'),
    );
    expect(titulos).toEqual(['1', '5']);
    expect(container.querySelector('table')).toBeNull();
  });

  it('adiciona um nível novo', async () => {
    const { comp, salvar } = await montar();

    comp.nivel.set(3);
    comp.atributo.set(4);
    comp.enviar();

    expect(salvar).toHaveBeenCalledWith({
      id: null,
      dto: { nivel: 3, pontosAtributo: 4, pontosVantagem: 0 },
    });
  });

  it('não envia nível menor que 1', async () => {
    const { comp, salvar } = await montar();

    comp.nivel.set(0);
    comp.enviar();

    expect(salvar).not.toHaveBeenCalled();
  });

  it('edita um nível existente', async () => {
    const { comp, salvar } = await montar({ pontos: [nivel1] });

    comp.editar(nivel1);
    comp.vantagem.set(9);
    comp.enviar();

    expect(salvar).toHaveBeenCalledWith({
      id: 100,
      dto: { nivel: 1, pontosAtributo: 2, pontosVantagem: 9 },
    });
  });

  it('limpa o formulário quando a lista volta do servidor', async () => {
    const { comp, fixture } = await montar({ pontos: [nivel1] });
    comp.editar(nivel1);

    const node = comp.pontos[SIGNAL];
    node.applyValueToInputSignal(node, [nivel1, nivel5]);
    fixture.detectChanges();

    expect(comp.editando()).toBeNull();
    expect(comp.nivel()).toBe(1);
    expect(comp.atributo()).toBe(0);
  });

  it('falha de carga oferece tentar de novo e não diz que está vazio', async () => {
    await montar({ erro: true });

    expect(screen.getByText('Tentar novamente')).toBeTruthy();
    expect(screen.queryByText(/Nenhum nível configurado/)).toBeNull();
  });

  it('não deixa digitar enquanto carrega: a chegada da lista zeraria o digitado', async () => {
    await montar({ carregando: true });

    expect(screen.queryByLabelText('Nível')).toBeNull();
    expect(screen.queryByText(/Nenhum nível configurado/)).toBeNull();
  });
});
