import { quemDeu } from './quem-deu';

const raca = { nome: 'Atlas', vantagens: new Set([1, 3]) };
const classe = { nome: 'Guerreiro', vantagens: new Set([2, 3]) };

describe('quemDeu', () => {
  it.each([
    [1, 'da raça Atlas'],
    [2, 'da classe Guerreiro'],
    [3, 'da raça Atlas e da classe Guerreiro'],
    [4, null],
  ])('vantagem %i: %s', (id, esperado) => {
    expect(quemDeu(id, { raca, classe })).toBe(esperado);
  });

  it('sem leitura, nada a dizer', () => {
    expect(quemDeu(1, null)).toBeNull();
  });

  it.each([
    ['RACA', 'da raça Atlas'],
    ['CLASSE', 'da classe Guerreiro'],
    [null, 'da raça Atlas e da classe Guerreiro'],
  ] as const)('com o servidor dizendo %s: %s', (concedidaPor, esperado) => {
    expect(quemDeu(3, { raca, classe }, concedidaPor)).toBe(esperado);
  });
});
