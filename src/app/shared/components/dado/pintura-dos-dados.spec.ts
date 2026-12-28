import { BufferGeometry, Float32BufferAttribute, Quaternion, Vector3 } from 'three';

import { type Fabrica, PinturaDosDados } from './pintura-dos-dados';

// O d4 da biblioteca, sem as quinas: uma face por grupo, com o meio dela no meio do desenho
const PONTAS = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]];
const FACES = [[1, 0, 2], [0, 1, 3], [0, 3, 2], [1, 2, 3]];

function d4() {
  const geometry = new BufferGeometry(), p: number[] = [], n: number[] = [], uv: number[] = [];
  FACES.forEach((face, i) => {
    const fora = PONTAS[[0, 1, 2, 3].find((k) => !face.includes(k))!].map((k) => -k / Math.sqrt(3));
    face.forEach((k, j) => {
      const a = (j * 2 * Math.PI) / 3 + (Math.PI * 7) / 6;
      p.push(...PONTAS[k]);
      n.push(...fora);
      uv.push((Math.cos(a) + 1) / 2, (Math.sin(a) + 1) / 2);
    });
    geometry.addGroup(i * 3, 3, i + 2);
  });
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(n, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return { geometry, normais: FACES.map((_, i) => new Vector3(...n.slice(i * 9, i * 9 + 3))) };
}

describe('PinturaDosDados, no d4', () => {
  const nada = () => undefined;

  it.each([1, 2, 3, 4])('a face virada para quem olha leva o sorteado, e só ele: %i', (sorteado) => {
    const fabrica = {
      baseScale: 100, ensure: nada, createDiceGeometry: nada, createMaterials: nada, applyColorSet: nada, disposeCachedMaterials: nada,
    } as unknown as Fabrica;
    const pintura = new PinturaDosDados(fabrica, '');
    fabrica.applyColorSet({ foreground: '#000000', background: '#ffffff', edge: '#ffffff', font: 'x', texture: { name: 'none', material: 'wood' } });
    const { geometry, normais } = d4();

    normais.forEach((normal, face) => {
      const malha = {
        shape: 'd4', forcedValue: sorteado, throw: { type: 'd4' }, geometry, userData: {} as Record<string, unknown>,
        quaternion: new Quaternion().setFromUnitVectors(normal, new Vector3(0, 0.5, 0.85).normalize()),
        material: Array.from({ length: 6 }, (_, i) => ({ bumpMap: null as unknown, userData: i < 2 ? {} : { forte: { value: 1 } } })),
      };
      const porTexto = new Map<unknown, string>();
      const numero = vi.spyOn(pintura as never as { numero(f: string, t: string, g: number): unknown }, 'numero')
        .mockImplementation((_f, texto) => { const t = {}; porTexto.set(t, texto); return t; });
      pintura.aoSortear([malha]);
      const escritos = malha.material.slice(2).map((m) => porTexto.get(m.bumpMap));
      expect(escritos[face]).toBe(String(sorteado));
      expect([...escritos].sort()).toEqual(['1', '2', '3', '4']);
      numero.mockRestore();
    });
  });
});
