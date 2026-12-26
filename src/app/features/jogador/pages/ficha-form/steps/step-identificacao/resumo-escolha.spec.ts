import { ClassePersonagem, Raca } from '@core/models/config.models';
import { resumoDaClasse, resumoDaRaca } from './resumo-escolha';

const raca = (bonus: [string, number][]) =>
  ({
    bonusAtributos: bonus.map(([atributoNome, valor], i) => ({ id: i, atributoId: i, atributoNome, bonus: valor })),
  }) as Raca;

const classe = (porNivel: [string, number][], aptidoes: [string, number][] = []) =>
  ({
    bonusConfig: porNivel.map(([bonusNome, valorPorNivel], i) => ({ id: i, bonusId: i, bonusNome, valorPorNivel })),
    aptidaoBonus: aptidoes.map(([aptidaoNome, bonus], i) => ({ id: i, aptidaoId: i, aptidaoNome, bonus })),
  }) as ClassePersonagem;

describe('resumo da raça e da classe na lista (FE-122)', () => {
  it('sem efeito nenhum, diz que não há', () => {
    expect(resumoDaRaca(raca([]))).toBe('Sem bônus de atributo');
    expect(resumoDaClasse(classe([]))).toBe('Sem bônus');
    expect(resumoDaRaca({} as Raca)).toBe('Sem bônus de atributo');
  });

  it('um efeito, com o sinal de menos', () => {
    expect(resumoDaRaca(raca([['Inteligência', -3]]))).toBe('−3 Inteligência');
    expect(resumoDaClasse(classe([['Bloqueio', 2]]))).toBe('+2 Bloqueio por nível');
  });

  it('na classe, as aptidões vêm antes dos bônus por nível e do "mais N"', () => {
    expect(
      resumoDaClasse(classe([['Bloqueio', 9], ['Defesa', 9], ['Ímpeto', 9]], [['Aparar', 1]])),
    ).toBe('+1 Aparar · +9 Bloqueio por nível · +9 Defesa por nível · mais 1');
  });

  it('a ordem não depende de como o servidor devolve: maior primeiro, empate pelo nome', () => {
    const lista: [string, number][] = [['Vigor', 3], ['Força', 8], ['Agilidade', 3]];
    const esperado = '+8 Força · +3 Agilidade · +3 Vigor';

    expect(resumoDaRaca(raca(lista))).toBe(esperado);
    expect(resumoDaRaca(raca([...lista].reverse()))).toBe(esperado);
  });

  it('cinco efeitos: mostra três e conta o resto', () => {
    const cinco: [string, number][] = [['A', 1], ['B', 2], ['C', 3], ['D', 4], ['E', 5]];
    expect(resumoDaRaca(raca(cinco))).toBe('+5 E · +4 D · +3 C · mais 2');
  });

  it('penalidade no fim da lista entra antes do corte', () => {
    const lista: [string, number][] = [['A', 1], ['B', 2], ['C', 3], ['D', 4], ['E', -5]];
    expect(resumoDaRaca(raca(lista))).toBe('+4 D · +3 C · −5 E · mais 2');
  });

  it('com mais de três penalidades, nenhuma fica escondida', () => {
    const lista: [string, number][] = [['A', 1], ['B', -1], ['C', -2], ['D', -3], ['E', -4]];
    expect(resumoDaRaca(raca(lista))).toBe('−1 B · −2 C · −3 D · −4 E · mais 1');
  });

  it('valor zero não conta', () => {
    expect(resumoDaRaca(raca([['Força', 8], ['Vigor', 0]]))).toBe('+8 Força');
    expect(resumoDaClasse(classe([['Bloqueio', 0]], [['Aparar', 0]]))).toBe('Sem bônus');
  });
});
