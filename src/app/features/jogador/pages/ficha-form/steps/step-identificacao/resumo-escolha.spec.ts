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

  it('a classe diz o bônus por nível antes da aptidão', () => {
    expect(resumoDaClasse(classe([['Bloqueio', 2]], [['Aparar', 3]]))).toBe(
      '+2 Bloqueio por nível · +3 Aparar',
    );
  });

  it('cinco efeitos: mostra três e conta o resto', () => {
    const cinco: [string, number][] = [['A', 1], ['B', 2], ['C', 3], ['D', 4], ['E', 5]];
    expect(resumoDaRaca(raca(cinco))).toBe('+1 A · +2 B · +3 C · mais 2');
  });

  it('penalidade no fim da lista entra antes do corte', () => {
    const lista: [string, number][] = [['A', 1], ['B', 2], ['C', 3], ['D', 4], ['E', -5]];
    expect(resumoDaRaca(raca(lista))).toBe('+1 A · +2 B · −5 E · mais 2');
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
