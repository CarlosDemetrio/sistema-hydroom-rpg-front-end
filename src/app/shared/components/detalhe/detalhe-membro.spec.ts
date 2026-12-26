import { describe, expect, it } from 'vitest';
import { detalheMembro } from './detalhe-membro';
import { secoes } from './detalhe.testing';

describe('detalheMembro', () => {
  it('parte da vida', () => {
    expect(secoes(detalheMembro({ nome: 'Braço', porcentagemVida: 0.25 } as never))).toEqual([['Parte da vida', ['25% da vida']]]);
  });

  it('(FE-192) onde fica no corpo', () => {
    expect(secoes(detalheMembro({ nome: 'Braço', porcentagemVida: null, posicao: 'BRACO_DIREITO' } as never)))
      .toEqual([['Onde fica no corpo', ['Braço direito']]]);
  });

  it('só com nome', () => {
    expect(detalheMembro({ nome: 'Braço', porcentagemVida: null } as never).descricao).toBe('Sem descrição ainda.');
  });
});
