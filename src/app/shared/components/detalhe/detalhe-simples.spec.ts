import { describe, expect, it } from 'vitest';
import { detalheSimples } from './detalhe-simples';

describe('detalheSimples', () => {
  it('mostra o apoio e a descrição', () => {
    const d = detalheSimples({ nome: 'Leal', descricao: 'Cumpre o que diz.' }, ['D6']);
    expect([d.nome, d.apoio, d.descricao, d.secoes]).toEqual(['Leal', ['D6'], 'Cumpre o que diz.', []]);
  });

  it('só com nome, diz que não há descrição', () => {
    expect(detalheSimples({ nome: 'Leal', descricao: null }).descricao).toBe('Sem descrição ainda.');
  });
});
