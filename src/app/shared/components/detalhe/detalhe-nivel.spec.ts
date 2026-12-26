import { describe, expect, it } from 'vitest';
import { detalheNivel } from './detalhe-nivel';
import { contexto, secoes } from './detalhe.testing';

describe('detalheNivel', () => {
  const nivel = { nivel: 5, xpNecessaria: 12000, pontosAtributo: 3, pontosAptidao: 2, limitadorAtributo: 50, permitirRenascimento: true };

  it('completo', () => {
    const d = detalheNivel(nivel as never, contexto());
    expect(d.nome).toBe('Nível 5');
    expect(secoes(d)).toEqual([
      ['Experiência', ['12.000 XP']],
      ['Pontos que dá', ['+3 de atributo', '+2 de aptidão']],
      ['Limite de atributo', ['50']],
      ['Renascimento', ['Permite renascer.']],
    ]);
  });

  it('sem pontos, sem renascer e com aptidões desligadas', () => {
    const d = detalheNivel({ ...nivel, pontosAtributo: 0, permitirRenascimento: false } as never,
      contexto({ ligada: () => false }));
    expect(d.secoes.map((s) => s.titulo)).toEqual(['Experiência', 'Limite de atributo']);
  });

  it('ponto negativo leva o sinal de menos', () => {
    const d = detalheNivel({ ...nivel, pontosAtributo: -1 } as never, contexto());
    expect(secoes(d)[1][1][0]).toBe('−1 de atributo');
  });
});
