import { describe, expect, it } from 'vitest';

import { textoDoDinheiro } from './kit-inicial';
import { kitDeGuerreiro } from './kit-inicial.testing';

const dinheiro = [
  { moedaId: 3, nome: 'Ouro', cor: '#fc0', quantidade: 1050, origem: 'CLASSE' as const, origemNome: 'Guerreiro' },
  { moedaId: 2, nome: 'Prata', cor: '#ccc', quantidade: 10, origem: 'RACA' as const, origemNome: 'Elfo' },
];

describe('textoDoDinheiro', () => {
  it('diz com quanto começa e de onde vem', () => {
    expect(textoDoDinheiro(kitDeGuerreiro({ dinheiro }))).toBe('Começa com: 1.050 Ouro (classe), 10 Prata (raça)');
  });

  it('some se não há dinheiro, se o kit foi pulado ou não chegou', () => {
    expect(textoDoDinheiro(kitDeGuerreiro())).toBe('');
    expect(textoDoDinheiro(kitDeGuerreiro({ dinheiro, pulado: true }))).toBe('');
    expect(textoDoDinheiro(null)).toBe('');
  });
});
