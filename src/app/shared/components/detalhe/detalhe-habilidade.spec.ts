import { describe, expect, it } from 'vitest';

import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { detalheHabilidade } from './detalhe-habilidade';
import { contexto, secoes } from './detalhe.testing';

const h = (id: number, nome: string, extra: Partial<HabilidadeConfig> = {}) =>
  ({ id, nome, descricao: null, danoEfeito: null, ...extra }) as HabilidadeConfig;

describe('detalheHabilidade: classe, nível e evolução', () => {
  const firme = h(1, 'Golpe Firme');
  const quebra = h(2, 'Golpe Quebra-Guarda', { evoluiDeId: 1, classeIds: [3, 9], nivelMinimo: 8 });
  const final = h(3, 'Golpe Final', { evoluiDeId: 2 });
  const dados = { classes: [{ id: 3, nome: 'Guerreiro' }], habilidades: [firme, quebra, final] };

  it('diz classe e nível no apoio e liga classes, anterior e seguinte', () => {
    const d = detalheHabilidade(quebra, contexto({ dados }));
    expect(d.apoio).toEqual(['Guerreiro e mais 1', 'Nível 8']);
    expect(secoes(d)).toEqual([
      ['Classes', ['Guerreiro', 'Classe excluída']],
      ['Evolui de', ['Golpe Firme']],
      ['Evolui para', ['Golpe Final']],
    ]);
    expect(d.secoes[1].linhas![0].ligacao).toEqual({ tipo: 'habilidade', id: 1 });
  });

  it('sem os três, o detalhe é o de antes', () => {
    const d = detalheHabilidade(h(5, 'Grito'), contexto({ dados }));
    expect(d.apoio).toEqual([]);
    expect(d.secoes).toEqual([]);
  });
});
