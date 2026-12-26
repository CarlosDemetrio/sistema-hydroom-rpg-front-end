import { describe, expect, it } from 'vitest';
import { ClassePersonagem, Raca } from '@core/models/config.models';
import { classeServe, classesParaEscolher } from './classe-da-raca';

const classe = (id: number, racaIds?: number[], insolita?: boolean) =>
  ({ id, nome: `C${id}`, racaIds, insolita }) as ClassePersonagem;
const raca = (id: number, permitidas: number[] = []) =>
  ({ id, classesPermitidas: permitidas.map((classeId) => ({ classeId })) }) as unknown as Raca;
const ids = (lista: ClassePersonagem[]) => lista.map((c) => c.id);

const atlas = raca(1);
const todas = [classe(10, []), classe(11, [1]), classe(12, [2]), classe(13, [1], true), classe(14, [], true)];

describe('classes da raça', () => {
  it('as da raça primeiro, depois as de todas; nada de outra raça', () => {
    expect(ids(classesParaEscolher(todas, atlas, false, null))).toEqual([11, 10]);
  });

  it('as duas listas valem juntas', () => {
    expect(classeServe(classe(11, [1]), raca(1, [10]))).toBe(false);
    expect(classeServe(classe(10, [2]), raca(1, [10]))).toBe(false);
    expect(classeServe(classe(10, [1]), raca(1, [10]))).toBe(true);
  });

  it('insólita só para o Mestre, e a que a ficha já tem fica', () => {
    expect(ids(classesParaEscolher(todas, atlas, true, null))).toEqual([11, 13, 10, 14]);
    expect(ids(classesParaEscolher(todas, atlas, false, 14))).toEqual([11, 10, 14]);
  });

  it('sem os campos novos nada muda', () => {
    const antigas = [classe(1), classe(2)];
    expect(ids(classesParaEscolher(antigas, atlas, false, null))).toEqual([1, 2]);
    expect(ids(classesParaEscolher(antigas, null, false, null))).toEqual([1, 2]);
  });
});
