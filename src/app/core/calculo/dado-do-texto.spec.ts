import { describe, expect, it } from 'vitest';

import { lerDado, textoDoDado } from './dado-do-texto';

const mao = (grupos: [number, number][], soma = 0) =>
  ({ grupos: grupos.map(([quantos, faces]) => ({ faces, quantos })), soma, vale: 'todos' });

describe('lerDado', () => {
  it.each([
    ['1D3', mao([[1, 3]])],
    ['2d6', mao([[2, 6]])],
    ['d8', mao([[1, 8]])],
    ['1D10 + 1D3', mao([[1, 3], [1, 10]])],
    ['1d8+2', mao([[1, 8]], 2)],
    ['2d6 - 1', mao([[2, 6]], -1)],
    ['2d6 de dano e impede recuperar vida', mao([[2, 6]])],
    ['1D6 Corte', mao([[1, 6]])],
    ['Recupera 3d6 de vida', mao([[3, 6]])],
    ['+1d4 de dano', mao([[1, 4]])],
    ['1d8 por rodada', mao([[1, 8]])],
    ['1d8 de dano por turno', mao([[1, 8]])],
  ])('"%s" monta o dado', (texto, esperada) => {
    expect(lerDado(texto)).toEqual(esperada);
  });

  it.each([
    '2D8 + FOR', 'FOR + 2d8', '1d6x2', 'Dano da arma + 1d6', 'Recupera 1d4 ou causa 2d6',
    '4d6 de dano, recupera 1d6', '1d8 por nível', '1d10 de dano por ferido', '+2d6 por golpe',
    '2d6 +2 em Esquiva', '31d6', '1d6+1000', '1d1', '1d1001', 'Atrai um inimigo', '', null, undefined,
  ])('"%s" continua texto', (texto) => {
    expect(lerDado(texto)).toBeNull();
  });

  it('escreve a mão como a tela Dados', () => {
    expect(textoDoDado(lerDado('1D10 + 1D3 - 1')!)).toBe('1d3 + 1d10 − 1');
  });
});
