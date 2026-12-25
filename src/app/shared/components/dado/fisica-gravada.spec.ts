import type { SpawnPayload } from '@diegesis/physics';

import { FisicaGravada } from './fisica-gravada';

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
  const lado = Math.round(Math.min(H * 0.62, 150, Math.sqrt((W * H) / n) * 0.52)) * 0.6;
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
  for (const n of [1, 12]) {
    it(`para ${n} dado(s): todos deitados, dentro do quadro e sem invadir o vizinho`, async () => {
      const fisica = await mesa();
      const dados = lance(n);
      await fisica.spawnBatch(dados);
      const { states } = await fisica.simulate();
      const lado = Math.abs((dados[0].shape as { vertices: number[][] }).vertices[0][0]) * 2;
      const raio = (lado * Math.sqrt(3)) / 2;

      expect(states).toHaveLength(n);
      for (const [i, e] of states.entries()) {
        expect(faceDeBaixo(e.quaternion)).toBeLessThan(-0.99);
        expect(Math.abs(e.position.x)).toBeLessThanOrEqual(W);
        expect(Math.abs(e.position.y)).toBeLessThanOrEqual(H);
        for (const o of states.slice(i + 1)) {
          expect(Math.hypot(o.position.x - e.position.x, o.position.y - e.position.y)).toBeGreaterThan(raio * 2 * 0.9);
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
});
