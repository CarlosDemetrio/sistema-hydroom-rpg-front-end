import { pelosItens, soAsCompradas, soDoItem } from './pelos-itens';

describe('pelosItens', () => {
  it('diz um, dois ou mais itens, e nada sem item', () => {
    expect(pelosItens(['Anel da Força'])).toBe('Pelo item: Anel da Força');
    expect(pelosItens(['Anel', 'Botas'])).toBe('Pelos itens: Anel e Botas');
    expect(pelosItens(['Anel', 'Botas', 'Elmo'])).toBe('Pelos itens: Anel, Botas e Elmo');
    expect(pelosItens([])).toBeNull();
    expect(pelosItens(undefined)).toBeNull();
  });

  it('id negativo é o que só vem de item', () => {
    expect(soDoItem(-12)).toBe(true);
    expect(soDoItem(12)).toBe(false);
  });


  it('as compradas: sem a que só vem de item, e a elevada no nível pago', () => {
    const lista = [
      { id: -3, nivelAtual: 2 },
      { id: 4, nivelAtual: 3, nivelComprado: 1 },
      { id: 5, nivelAtual: 2, nivelComprado: null },
    ];
    expect(soAsCompradas(lista).map((v) => [v.id, v.nivelAtual])).toEqual([[4, 1], [5, 2]]);
  });
});
