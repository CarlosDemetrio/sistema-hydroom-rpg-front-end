import { describe, expect, it } from 'vitest';
import { detalheNpcDificuldade } from './detalhe-npc-dificuldade';
import { contexto, secoes } from './detalhe.testing';

describe('detalheNpcDificuldade', () => {
  const chefe = { nome: 'Chefe', foco: 'FISICO', descricao: 'Aguenta.', valoresAtributo: [
    { atributoId: 2, atributoAbreviacao: 'AGI', valorBase: -1 },
    { atributoId: 1, atributoAbreviacao: 'FOR', valorBase: 12 },
    { atributoId: 7, atributoAbreviacao: 'SUM', valorBase: 4 }] };
  const atributos = [{ id: 1, nome: 'Força' }, { id: 2, nome: 'Agilidade' }];

  it('na ordem dos atributos, com negativo e sem o atributo apagado', () => {
    const d = detalheNpcDificuldade(chefe as never, contexto({ tela: { atributos } }));
    expect(d.apoio).toEqual(['Físico']);
    expect(secoes(d)).toEqual([['Atributos', ['Força: 12', 'Agilidade: −1']]]);
  });

  it('seguindo a tabela: porcentagem, mínimo de cada atributo e os pontos por nível', () => {
    const celula = (atributos: number) => ({ atributos, gloria: 0, atributosPadrao: atributos, gloriaPadrao: 0 });
    const tabelaNpc = {
      etapas: [{ renascimentos: 0, ascensoes: 0 }, { renascimentos: 1, ascensoes: 0 }, { renascimentos: 5, ascensoes: 0 },
        { renascimentos: 5, ascensoes: 5 }],
      linhas: [{ nivel: 1, celulas: [celula(3), celula(6), celula(18), celula(33)] }],
    };

    const d = detalheNpcDificuldade({ ...chefe, percentual: 200 } as never, contexto({ tela: { atributos, tabelaNpc } }));

    expect(d.apoio).toEqual(['Físico', '200% da tabela']);
    expect(secoes(d)[0]).toEqual(['Mínimo de cada atributo', [
      'Os números dizem como os pontos se dividem e são o mínimo do NPC.', 'Força: 12', 'Agilidade: −1']]);
    expect(d.secoes[1].tabela).toEqual({
      colunas: ['Nível', 'Sem renasc.', '5º renasc.', '5ª asc.'],
      valores: [['1', '6', '36', '66']],
    });
  });

  it('só com nome', () => {
    const d = detalheNpcDificuldade({ nome: 'Chefe', valoresAtributo: [] } as never, contexto());
    expect([d.descricao, d.secoes]).toEqual(['Sem descrição ainda.', []]);
  });
});
