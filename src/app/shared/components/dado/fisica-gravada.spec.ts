import type { SpawnPayload } from '@diegesis/physics';

import { escalaDos } from './desenho-dados';
import { FisicaGravada, type Vista } from './fisica-gravada';

type Giro = { x: number; y: number; z: number; w: number };

// Metade da largura e da altura do quadro, em unidades do mundo
const W = 360;
const H = 232;

function cubo(lado: number): SpawnPayload['shape'] {
  const s = lado / 2;
  const vertices = [[-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s], [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]];
  const faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  return { kind: 'convex', vertices, faces };
}

/** O mesmo tamanho que a mesa usa para `n` dados neste quadro */
function lance(n: number): SpawnPayload[] {
  const escala = escalaDos(Array.from({ length: n }, () => ({ faces: 6, results: [1] })), W, H);
  const lado = (escala * 0.9 * 2) / Math.sqrt(3);
  return Array.from({ length: n }, (_, index) => ({
    index, shape: cubo(lado), mass: 300,
    pos: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, angle: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0, a: 0 },
  }));
}

/** Componente vertical da face mais voltada para a mesa: -1 é deitado */
function faceDeBaixo({ x, y, z, w }: { x: number; y: number; z: number; w: number }): number {
  return -Math.max(Math.abs(2 * (x * z - w * y)), Math.abs(2 * (y * z + w * x)), Math.abs(1 - 2 * (x * x + y * y)));
}

async function mesa(): Promise<FisicaGravada> {
  const fisica = new FisicaGravada();
  await fisica.initialize({ worker: false, timestep: 1 / 120, gravityMultiplier: 400 }, W, H);
  fisica.orcamento = 200;
  return fisica;
}

describe('FisicaGravada', () => {
  for (const n of [1, 4, 12]) {
    it(`para ${n} dado(s): todos deitados, dentro do quadro e sem invadir o vizinho`, async () => {
      const fisica = await mesa();
      const dados = lance(n);
      await fisica.spawnBatch(dados);
      const { states } = await fisica.simulate();
      const lado = Math.abs((dados[0].shape as { vertices: number[][] }).vertices[0][0]) * 2;

      expect(states).toHaveLength(n);
      for (const [i, e] of states.entries()) {
        expect(faceDeBaixo(e.quaternion)).toBeLessThan(-0.99);
        expect(Math.abs(e.position.x)).toBeLessThanOrEqual(W - lado / 2);
        expect(Math.abs(e.position.y)).toBeLessThanOrEqual(H - lado / 2);
        for (const o of states.slice(i + 1)) {
          expect(Math.hypot(o.position.x - e.position.x, o.position.y - e.position.y)).toBeGreaterThan(lado * Math.SQRT2);
        }
      }
      fisica.destroy();
    });
  }

  it('pulado vai direto ao último quadro, e a jogada seguinte volta a animar', async () => {
    const fisica = await mesa();
    await fisica.spawnBatch(lance(2));
    const { states: fim } = await fisica.simulate();
    fisica.pulado = true;
    const pulo = await fisica.step(1);
    expect(pulo.allAsleep).toBe(true);
    expect(pulo.states).toEqual(fim);

    fisica.pulado = false;
    fisica.clear();
    await fisica.spawnBatch(lance(2));
    await fisica.simulate();
    expect((await fisica.step(1)).allAsleep).toBe(false);
    fisica.destroy();
  });

  it('para com o número de pé, sem girar parado no fim', async () => {
    const fisica = await mesa();
    // o alto do número é o eixo x do dado, ou o y quando o x fica na vertical
    const rumo = ({ x, y, z, w }: Giro) => {
      const a = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w)], b = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z)];
      const [ax, ay] = Math.hypot(a[0], a[1]) > 0.5 ? a : b;
      return Math.atan2(-ax, ay);
    };
    const nada = () => undefined;
    fisica.vista = { rumo: (_m, q) => rumo(q as Giro), aoSortear: nada, aoLancar: nada, aoMover: nada, aoLimpar: nada } as Vista;
    for (let vez = 0; vez < 5; vez++) {
      const dados = lance(4);
      fisica.buildSpawnPayloads(dados.map(() => ({ throw: {} })) as never, { getShapeDescriptor: () => dados[0].shape } as never);
      fisica.clear();
      await fisica.spawnBatch(dados);
      const { states: fim } = await fisica.simulate();
      for (const e of fim) expect(Math.abs(rumo(e.quaternion))).toBeLessThan((15 * Math.PI) / 180);

      const quadros = [];
      for (let p = await fisica.step(1); !p.allAsleep; p = await fisica.step(1)) quadros.push(p.states);
      const [a, b] = quadros.slice(-2);
      a.forEach((e, k) => {
        const f = b[k].quaternion, q = e.quaternion;
        const giro = 2 * Math.acos(Math.min(1, Math.abs(q.x * f.x + q.y * f.y + q.z * f.z + q.w * f.w)));
        expect(giro).toBeLessThan(0.02);
      });
    }
    fisica.destroy();
  });
});
