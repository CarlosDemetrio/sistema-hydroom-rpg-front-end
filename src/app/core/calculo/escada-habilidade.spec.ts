import { describe, expect, it } from 'vitest';

import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { escadaDe } from './escada-habilidade';

const h = (id: number, evoluiDeId: number | null, nivelMinimo: number | null = id, ordemExibicao = id) =>
  ({ id, nome: `H${id}`, evoluiDeId, nivelMinimo, ordemExibicao }) as HabilidadeConfig;
const ids = (lista: HabilidadeConfig[]) => lista.map((d) => d.id);

describe('escadaDe', () => {
  const quatro = [h(4, 3), h(2, 1), h(1, null), h(3, 2)];

  it('dá os quatro degraus em ordem, partindo de qualquer um', () => {
    for (const id of [1, 2, 3, 4]) expect(ids(escadaDe(id, quatro))).toEqual([1, 2, 3, 4]);
  });

  it('dado com círculo não trava', () => {
    expect(ids(escadaDe(1, [h(1, 2), h(2, 1)])).sort()).toEqual([1, 2]);
  });

  it('sem anterior nem seguinte é um degrau só; id desconhecido é nenhum', () => {
    expect(ids(escadaDe(1, [h(1, null)]))).toEqual([1]);
    expect(escadaDe(9, quatro)).toEqual([]);
  });

  it('onde abre em dois, segue o de menor nível e depois o de menor ordem', () => {
    expect(ids(escadaDe(1, [h(1, null), h(2, 1, 8), h(3, 1, 5)]))).toEqual([1, 3]);
    expect(ids(escadaDe(1, [h(1, null), h(2, 1, 5, 9), h(3, 1, 5, 2)]))).toEqual([1, 3]);
  });
});
