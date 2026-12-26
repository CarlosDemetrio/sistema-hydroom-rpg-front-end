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

  it('só com nome', () => {
    const d = detalheNpcDificuldade({ nome: 'Chefe', valoresAtributo: [] } as never, contexto());
    expect([d.descricao, d.secoes]).toEqual(['Sem descrição ainda.', []]);
  });
});
