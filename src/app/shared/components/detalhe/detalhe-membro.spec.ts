import { describe, expect, it } from 'vitest';
import { detalheMembro } from './detalhe-membro';
import { secoes } from './detalhe.testing';

describe('detalheMembro', () => {
  it('parte da vida', () => {
    expect(secoes(detalheMembro({ nome: 'Braço', porcentagemVida: 0.25 } as never))).toEqual([['Parte da vida', ['25% da vida']]]);
  });

  it('só com nome', () => {
    expect(detalheMembro({ nome: 'Braço', porcentagemVida: null } as never).descricao).toBe('Sem descrição ainda.');
  });
});
