import { describe, expect, it } from 'vitest';
import { detalheMoeda } from './detalhe-moeda';
import { secoes } from './detalhe.testing';

describe('detalheMoeda', () => {
  const ouro = { nome: 'Ouro', cor: '#ffd700', resumo: '1 Ouro = 10 Prata', totalTexto: '100 Bronze', precoCatalogo: true };

  it('completa', () => {
    const d = detalheMoeda(ouro as never);
    expect(d.cor).toBe('#ffd700');
    expect(secoes(d)).toEqual([
      ['Vale', ['1 Ouro = 10 Prata']],
      ['Na menor moeda', ['100 Bronze']],
      ['Preço dos itens', ['O preço dos itens é nesta moeda.']],
    ]);
  });

  it('sem total e sem ser a dos preços', () => {
    const d = detalheMoeda({ ...ouro, resumo: 'Sem valor fixo', totalTexto: '', precoCatalogo: false } as never);
    expect(secoes(d)).toEqual([['Vale', ['Sem valor fixo']]]);
  });
});
