import { describe, expect, it } from 'vitest';

import { Fonte, rolar, sortear } from './sorteio';

/** Fonte falsa: entrega os números na ordem e conta quantos foram pedidos */
function fonteDe(...numeros: number[]) {
  let usados = 0;
  const fonte: Fonte = (b) => { b[0] = numeros[usados++]; };
  return { fonte, usados: () => usados };
}

/** sfc32 com semente fixa, para a distribuição ser sempre a mesma */
function sfc32(a: number, b: number, c: number, d: number): Fonte {
  const prox = () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 20; i++) prox();
  return (buf) => { buf[0] = prox(); };
}

describe('sortear', () => {
  it('o que sobra da divisão é jogado fora e sorteado de novo', () => {
    const f = fonteDe(4294967292, 4294967295, 4294967291);
    expect(sortear(6, f.fonte)).toBe(6);
    expect(f.usados()).toBe(3);
  });

  it('zero vale 1', () => {
    expect(sortear(6, fonteDe(0).fonte)).toBe(1);
  });

  it.each([1, 0, 1001, 2.5])('%s lados é erro', (faces) => {
    expect(() => sortear(faces, fonteDe(0).fonte)).toThrow(RangeError);
  });

  it.each([
    [6, 20.515, 17.136],
    [20, 43.82, 19.862],
    [100, 148.23, 103.144],
    [37, 67.985, 29.548],
  ])('d%i é uniforme (qui-quadrado < %f)', (faces, limite, medido) => {
    const fonte = sfc32(1, 2, 3, 4);
    const contas = new Array<number>(faces).fill(0);
    for (let i = 0; i < 1000 * faces; i++) contas[sortear(faces, fonte) - 1]++;
    const qui = contas.reduce((s, n) => s + (n - 1000) ** 2 / 1000, 0);

    expect(qui).toBeLessThan(limite);
    expect(qui).toBeCloseTo(medido, 3);
  });
});

describe('rolar', () => {
  // d6: a fonte v devolve v % 6 + 1
  const mao = (vale: 'todos' | 'maior' | 'menor', soma = 0) => ({ grupos: [{ faces: 6, quantos: 3 }], soma, vale });

  it('soma todos os dados e o que se somar ao total', () => {
    const r = rolar(mao('todos', 2), fonteDe(1, 4, 4).fonte);
    expect(r.dados.map((d) => d.valor)).toEqual([2, 5, 5]);
    expect(r.total).toBe(14);
    expect(r.dados.some((d) => d.fora)).toBe(false);
  });

  it('só o maior: empate conta um só, e a soma entra', () => {
    const r = rolar(mao('maior', 3), fonteDe(1, 4, 4).fonte);
    expect(r.dados.map((d) => d.fora)).toEqual([true, false, true]);
    expect(r.total).toBe(8);
  });

  it('só o menor: empate conta um só, e a soma entra', () => {
    const r = rolar(mao('menor', -1), fonteDe(1, 1, 4).fonte);
    expect(r.dados.map((d) => d.fora)).toEqual([false, true, true]);
    expect(r.total).toBe(1);
  });
});
