import { describe, expect, it } from 'vitest';
import { detalheBonus } from './detalhe-bonus';
import { contexto, secoes } from './detalhe.testing';

describe('detalheBonus', () => {
  const dados = { atributos: [{ abreviacao: 'FOR', nome: 'Força' }] };

  it('mostra a conta e o nome de cada sigla', () => {
    const d = detalheBonus({ nome: 'B.B.A', sigla: 'BBA', formulaBase: '(FOR + for) / 3 - 1' } as never, contexto({ dados }));
    expect(d.apoio).toEqual(['BBA']);
    expect(secoes(d)).toEqual([['Como se calcula', ['(FOR + for) / 3 - 1', 'FOR = Força']]]);
  });

  it('sigla sem cadastro fica como está escrita', () => {
    const d = detalheBonus({ nome: 'X', formulaBase: 'XYZ + nivel' } as never, contexto({ dados }));
    expect(secoes(d)).toEqual([['Como se calcula', ['XYZ + nivel']]]);
  });

  it('só com nome', () => {
    expect(detalheBonus({ nome: 'X' } as never, contexto()).descricao).toBe('Sem descrição ainda.');
  });
});
