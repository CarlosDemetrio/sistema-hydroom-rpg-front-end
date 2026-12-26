import { describe, expect, it } from 'vitest';
import { detalheAtributo } from './detalhe-atributo';
import { contexto, secoes } from './detalhe.testing';

describe('detalheAtributo', () => {
  it('completo: sigla, descrição, limites e ímpeto', () => {
    const d = detalheAtributo({ nome: 'Força', abreviacao: 'FOR', descricao: 'Músculo.', valorMinimo: -2,
      valorMaximo: 20, formulaImpeto: 'total * 3', descricaoImpeto: 'Carga em kg' } as never, contexto());
    expect(d.apoio).toEqual(['FOR']);
    expect(secoes(d)).toEqual([['Limites', ['De −2 a 20']], ['Ímpeto', ['total * 3', 'Carga em kg']]]);
  });

  it('um lado só do limite', () => {
    expect(secoes(detalheAtributo({ nome: 'F', valorMinimo: null, valorMaximo: 5 } as never, contexto())))
      .toEqual([['Limites', ['Máximo 5']]]);
  });

  it('só com nome', () => {
    const d = detalheAtributo({ nome: 'Força' } as never, contexto());
    expect([d.apoio, d.descricao, d.secoes]).toEqual([[], 'Sem descrição ainda.', []]);
  });
});
