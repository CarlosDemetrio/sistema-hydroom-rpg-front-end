import { lancamentos } from './desenho-dados';

const um = (faces: number, valor: number) => lancamentos([{ faces, valor, fora: false }]);

describe('lancamentos', () => {
  it('manda o número sorteado em cada dado', () => {
    for (const faces of [2, 4, 6, 8, 10, 12, 20]) {
      expect(um(faces, faces)).toEqual([{ faces, results: [faces] }]);
    }
  });

  it('divide o d100 em dezena e unidade', () => {
    const d100 = (valor: number) => um(100, valor).map((l) => l.results[0]);
    expect(d100(100)).toEqual([100, 10]);
    expect(d100(10)).toEqual([10, 10]);
    expect(d100(5)).toEqual([100, 5]);
    expect(d100(47)).toEqual([40, 7]);
    expect(um(100, 47)[0].faces).toEqual({ kind: 'percentile' });
  });
});
