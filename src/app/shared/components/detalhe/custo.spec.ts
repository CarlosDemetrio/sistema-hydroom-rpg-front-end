import { custosPorNivel } from './custo';

describe('custosPorNivel', () => {
  const colunas = (r: ReturnType<typeof custosPorNivel>) => [r?.map((c) => c.paga), r?.map((c) => c.total)];

  it('modo TOTAL: a fórmula dá o total e o que se paga é a diferença', () => {
    expect(colunas(custosPorNivel('nivel_vantagem * 2', 3, false))).toEqual([[2, 2, 2], [2, 4, 6]]);
  });

  it('modo POR_NIVEL: a fórmula dá o que se paga e o total soma', () => {
    expect(colunas(custosPorNivel('nivel_vantagem * 2', 3, true))).toEqual([[2, 4, 6], [2, 6, 12]]);
  });

  it('nenhum nível sai de graça: o mínimo é 1', () => {
    expect(colunas(custosPorNivel('4', 3, false))).toEqual([[4, 1, 1], [4, 5, 6]]);
    expect(colunas(custosPorNivel('0', 2, true))).toEqual([[1, 1], [1, 2]]);
  });

  it('fórmula que não fecha aqui devolve null', () => {
    expect(custosPorNivel('custo_base * 2', 3, false)).toBeNull();
    expect(custosPorNivel('', 3, false)).toBeNull();
    expect(custosPorNivel(null, 3, false)).toBeNull();
  });
});
