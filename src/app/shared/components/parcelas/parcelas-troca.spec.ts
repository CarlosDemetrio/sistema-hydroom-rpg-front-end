import { describe, expect, it } from 'vitest';

import { parcelasDe } from './parcelas';

const formula = (texto: string, atributos: Record<string, number>) => ({
  origem: 'FORMULA' as const, nome: 'Fórmula', valor: 6, insolitus: false, formula: texto, atributos,
});

describe('parcelasDe com os valores trocados', () => {
  it('troca cada sigla pelo valor, sem confundir nomes parecidos', () => {
    const [p] = parcelasDe({ origens: [formula('(FOR + FORT + nivel) / 3', { FOR: 10, FORT: -2, nivel: 1 })], total: 3, trocar: true })!;
    expect(p.conta).toBe('(FOR + FORT + nivel) / 3 = (10 + (-2) + 1) / 3');
  });

  it('sem pedir, a conta continua como era', () => {
    const [p] = parcelasDe({ origens: [formula('FOR / 2', { FOR: 8 })], total: 4 })!;
    expect(p.conta).toBe('FOR / 2, com FOR 8');
  });
});
