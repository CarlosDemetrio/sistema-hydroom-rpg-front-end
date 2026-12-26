import { describe, expect, it } from 'vitest';
import { detalheRaridade } from './detalhe-raridade';
import { secoes } from './detalhe.testing';

describe('detalheRaridade', () => {
  it('completa, com faixa negativa', () => {
    const d = detalheRaridade({ nome: 'Raro', cor: '#0000ff', descricao: 'Pouco visto.', podeJogadorAdicionar: false,
      bonusAtributoMin: -1, bonusAtributoMax: 2, bonusDerivadoMin: null, bonusDerivadoMax: null } as never);
    expect(d.cor).toBe('#0000ff');
    expect(secoes(d)).toEqual([
      ['Quem pode adicionar', ['Só o Mestre']],
      ['Bônus', ['De atributo: de −1 a 2']],
    ]);
  });

  it('só com nome', () => {
    const d = detalheRaridade({ nome: 'Comum', podeJogadorAdicionar: true } as never);
    expect(secoes(d)).toEqual([['Quem pode adicionar', ['Mestre e jogador']]]);
  });
});
