import { comSinal, legendaDaSecao, resumir } from './resumo-config';

describe('resumo de Classes e Raças', () => {
  it('mostra o sinal e a vírgula do português', () => {
    expect([comSinal(1.5), comSinal(-2), comSinal(0)]).toEqual(['+1,5', '−2', '0']);
  });

  it('corta em duas partes e conta o resto', () => {
    expect(resumir([])).toBe('');
    expect(resumir(['a', 'b'])).toBe('a · b');
    expect(resumir(['a', 'b', 'c', 'd'])).toBe('a · b · mais 2');
  });

  it('só explica o efeito quando a seção está vazia', () => {
    expect(legendaDaSecao('Aptidões', 0, 'sem bônus')).toBe('Aptidões (0): sem bônus');
    expect(legendaDaSecao('Aptidões', 3, 'sem bônus')).toBe('Aptidões (3)');
  });
});
