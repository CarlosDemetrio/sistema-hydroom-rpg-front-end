import { describe, expect, it } from 'vitest';
import { fraseDaEtapa } from './frase-etapa';

const base = { limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: null };

describe('fraseDaEtapa', () => {
  it('quem nunca renasceu não tem frase', () => {
    expect(fraseDaEtapa(null)).toBeNull();
    expect(fraseDaEtapa({ ...base, renascimentos: 0, ascensoes: 0 })).toBeNull();
  });

  it('renascimentos e ascensão, com o dado junto do d20', () => {
    expect(fraseDaEtapa({ ...base, renascimentos: 2, ascensoes: 0 })).toBe('2 renascimentos');
    expect(fraseDaEtapa({ ...base, renascimentos: 5, ascensoes: 1, dadoAscensao: { id: 1, nome: 'd4', faces: 4 } }))
      .toBe('5 renascimentos e 1 ascensão · rola 1 d4 junto do d20');
  });
});
