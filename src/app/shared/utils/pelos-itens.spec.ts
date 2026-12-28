import { pelosItens, soDoItem } from './pelos-itens';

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
});
