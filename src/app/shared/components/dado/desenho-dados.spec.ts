import { escalaDos, filas, lancamentos } from './desenho-dados';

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

  it('o d1000 vira três d10: centena, dezena e unidade', () => {
    const d1000 = (valor: number) => um(1000, valor).map((l) => l.results[0]);
    // a face "0" do d10 é o resultado 10, e o "00" da dezena é o 100
    expect(d1000(347)).toEqual([3, 40, 7]);
    expect(d1000(5)).toEqual([10, 100, 5]);
    expect(d1000(100)).toEqual([1, 100, 10]);
    expect(d1000(1000)).toEqual([10, 100, 10]);
    expect(um(1000, 347).map((l) => l.faces)).toEqual([10, { kind: 'percentile' }, 10]);
  });
});

describe('filas', () => {
  it('diz onde estão as peças de cada d100 e d1000', () => {
    expect(filas([6, 100, 1000, 20].map((faces) => ({ faces, valor: 1, fora: false })))).toEqual([[1, 2], [3, 4, 5]]);
  });
});

describe('escalaDos', () => {
  const de = (n: number, faces: number, w = 164, h = 172) => escalaDos(Array.from({ length: n }, () => ({ faces, results: [1] })), w, h);

  it('com espaço, o dado cresce; muitos, encolhem até caber todos', () => {
    // no pano do celular: antes eram 107, 44 e 25
    expect(de(1, 20)).toBeGreaterThan(107);
    expect(de(4, 6)).toBeGreaterThan(80);
    expect(de(12, 20)).toBeGreaterThan(25);
    expect(de(12, 20)).toBeLessThan(de(4, 20));
  });

  it('não passa do tamanho máximo em tela grande', () => {
    expect(de(1, 6, 900, 400)).toBe(150);
  });
});
