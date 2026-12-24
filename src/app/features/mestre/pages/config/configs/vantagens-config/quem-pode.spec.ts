import { describe, expect, it } from 'vitest';

import { fraseQuemPode, rotuloQuemPode, mudancasQuemPode } from './quem-pode';

describe('quem pode ter', () => {
  it('sem marcar nada, todos podem e a lista não ganha etiqueta', () => {
    expect(fraseQuemPode([], [])).toBe('Todos podem ter.');
    expect(rotuloQuemPode([], [])).toBe('');
  });

  it('diz o "ou" dentro do tipo e o "e" entre raça e classe', () => {
    expect(fraseQuemPode(['Elfo', 'Anão'], [])).toBe('Só Elfo ou Anão.');
    expect(fraseQuemPode([], ['Mago'])).toBe('Só Mago.');
    expect(fraseQuemPode(['Elfo'], ['Mago'])).toBe('Só Elfo que também seja Mago.');
    expect(fraseQuemPode(['Elfo', 'Anão', 'Orc'], ['Mago'])).toBe(
      'Só Elfo, Anão ou Orc que também seja Mago.',
    );
    expect(rotuloQuemPode(['Elfo', 'Anão'], ['Mago'])).toBe('Elfo ou Anão + Mago');
  });

  it('grava só a diferença entre o salvo e o marcado', () => {
    const atuais = [
      { id: 1, vantagemId: 9, tipo: 'RACA' as const, racaId: 3 },
      { id: 2, vantagemId: 9, tipo: 'CLASSE' as const, classeId: 4 },
      { id: 3, vantagemId: 9, tipo: 'NIVEL' as const, valorMinimo: 2 },
    ];

    expect(mudancasQuemPode(atuais, [5], [4])).toEqual({
      adicionar: [{ tipo: 'RACA', racaId: 5 }],
      remover: [1],
    });
    expect(mudancasQuemPode(atuais, [3], [4])).toEqual({ adicionar: [], remover: [] });
  });
});
