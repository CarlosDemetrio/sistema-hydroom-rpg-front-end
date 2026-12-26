import { describe, expect, it } from 'vitest';
import { detalhePontosVantagem } from './detalhe-pontos-vantagem';
import { secoes } from './detalhe.testing';

describe('detalhePontosVantagem', () => {
  it('pontos do nível e total até aqui', () => {
    const d = detalhePontosVantagem({ nivel: 5, pontosGanhos: 2, acumulado: 9 } as never);
    expect(d.nome).toBe('Nível 5');
    expect(secoes(d)).toEqual([['Pontos neste nível', ['2']], ['Total até aqui', ['9']]]);
  });

  it('zero e negativo aparecem, com o sinal de menos', () => {
    const d = detalhePontosVantagem({ nivel: 1, pontosGanhos: 0, acumulado: -3 } as never);
    expect(secoes(d)).toEqual([['Pontos neste nível', ['0']], ['Total até aqui', ['−3']]]);
  });
});
