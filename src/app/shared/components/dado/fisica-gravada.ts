// Física entregue à biblioteca pela opção oficial `deps.physics`.
// Grava a jogada inteira antes de animar, recusa a que para torta, empilhada ou fora do quadro,
// e depois só toca a gravação. "Pular" vai para o último quadro.
import type { DiceBoxDeps } from '@diegesis/dice';
import { LocalPhysicsHost, type BodyState, type SpawnPayload } from '@diegesis/physics';

type Controlador = NonNullable<DiceBoxDeps['physics']>;
type Opcoes = Parameters<Controlador['initialize']>[0];
type Dados = Parameters<Controlador['applyStates']>[1];
type Fabrica = Parameters<Controlador['buildSpawnPayloads']>[1];
type Forma = SpawnPayload['shape'];
type Vetor = [number, number, number];
type Giro = BodyState['quaternion'];
/** `centro`: a que altura fica o meio do dado parado */
interface Medidas { raio: number; altura: number; centro: number; tomba: boolean; normais: number[][]; pontas: number[][] }
interface Repouso { f: Medidas; inclinacao: number; ajuste: Giro; x: number; y: number; chao: number }

/** Quem pinta os dados: diz para onde o número aponta e acompanha o movimento */
export interface Vista {
  /** Quanto o número que vale está girado para quem olha, em radianos: 0 é de pé */
  rumo(malha: Dados[number], giro: Giro): number;
  aoSortear(malhas: Dados): void;
  aoLancar(malhas: Dados): void;
  aoMover(malhas: Dados, progresso: number): void;
  aoLimpar(): void;
}
/** O número para de pé, com um desvio de até este tanto para cada lado */
const DESVIO = (12 * Math.PI) / 180;
/** Quanto o d4 tomba para trás: a face da frente fica virada para quem olha e para a luz. Deitado, o número some de lado */
const TOMBO = (103 * Math.PI) / 180;
/** Distância entre dois dados parados: um pouco mais que encostados. Muitos são pequenos, e a mesma folga sumiria na tela */
const folga = (quantos: number) => (quantos > 6 ? 1.16 : 1.07);
/** Altura da câmera da biblioteca para cada unidade de altura do quadro */
const CAMERA = 1 / Math.tan(Math.PI / 18);

const rodar = (q: Giro, [x, y, z]: number[]): Vetor => {
  const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  return [x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx];
};
const mul = (a: Giro, b: Giro): Giro => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});
const nlerp = (a: Giro, b: Giro, t: number): Giro => {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  const q = { x: a.x + (b.x * s - a.x) * t, y: a.y + (b.y * s - a.y) * t, z: a.z + (b.z * s - a.z) * t, w: a.w + (b.w * s - a.w) * t };
  const m = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / m, y: q.y / m, z: q.z / m, w: q.w / m };
};

const guardadas = new WeakMap<Forma, Medidas>();
/** Só chegam cilindro (o d2) e sólidos de faces planas */
function forma(s: Forma): Medidas {
  let f = guardadas.get(s);
  if (f) return f;
  if (s.kind === 'cylinder') {
    f = { raio: s.radiusTop, altura: s.height / 2, centro: s.height / 2, tomba: false, normais: [[0, 1, 0], [0, -1, 0]], pontas: [[s.radiusTop, 0, 0], [0, 0, s.radiusTop]] };
  } else {
    const { vertices: v, faces } = s as Extract<Forma, { kind: 'convex' }>;
    const normais = faces.map(([a, b, c]) => {
      const A = v[a], u = v[b].map((k, i) => k - A[i]), w = v[c].map((k, i) => k - A[i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const m = Math.hypot(...n);
      const sinal = n[0] * A[0] + n[1] * A[1] + n[2] * A[2] < 0 ? -1 : 1;
      return n.map((k) => (k / m) * sinal);
    });
    const A = v[faces[0][0]];
    const raio = Math.hypot(...A), altura = Math.abs(normais[0][0] * A[0] + normais[0][1] * A[1] + normais[0][2] * A[2]);
    const tomba = normais.length === 4;
    const centro = tomba ? altura * Math.cos(TOMBO) + Math.sqrt(raio * raio - altura * altura) * Math.sin(TOMBO) : altura;
    f = { raio, altura, centro, tomba, normais, pontas: v };
  }
  guardadas.set(s, f);
  return f;
}
/** A que altura o meio do dado fica quando a ponta mais baixa toca o pano */
const apoio = (q: Giro, f: Medidas) => -Math.min(...f.pontas.map((p) => rodar(q, p)[2]));
const assentar = (estado: BodyState, f: Medidas) => {
  let n: Vetor = [0, 0, -1], z = 2;
  for (const k of f.normais) {
    const r = rodar(estado.quaternion, k);
    if (r[2] < z) { z = r[2]; n = r; }
  }
  // menor giro que deita a face
  const q = { x: -n[1], y: n[0], z: 0, w: 1 - n[2] }, m = Math.hypot(q.x, q.y, q.w) || 1;
  return { inclinacao: Math.acos(Math.min(1, -z)), ajuste: { x: q.x / m, y: q.y / m, z: 0, w: q.w / m } };
};

/** As maiores primeiro: enchem as linhas do alto */
const porTamanho = (filas: number[][]) => [...filas].sort((a, b) => b.length - a.length);

/** Em quantas colunas e linhas `n` dados ocupam melhor o quadro, e o lado de cada casa. Nenhuma fila quebra de linha */
export function grade(n: number, w: number, h: number, filas: number[][] = []): { colunas: number; linhas: number; casa: number } {
  const inteiras = (colunas: number) => {
    let i = 0;
    return porTamanho(filas).every(({ length }) => (i += length) && ((i - length) % colunas) + length <= colunas);
  };
  let melhor = { colunas: 1, linhas: n, casa: 0 };
  for (let colunas = 1; colunas <= n; colunas++) {
    if (!inteiras(colunas)) continue;
    const linhas = Math.ceil(n / colunas), casa = Math.min(w / colunas, h / linhas);
    if (casa > melhor.casa) melhor = { colunas, linhas, casa };
  }
  return melhor;
}

export class FisicaGravada implements Pick<Controlador, keyof Controlador> {
  active = false;
  readonly #h = new LocalPhysicsHost();
  #w = 1;
  #a = 1;
  #lancados: SpawnPayload[] = [];
  #filme: BodyState[][] = [];
  #pos = 0;
  #passo = 1;
  #malhas?: Dados;
  vista?: Vista;
  duracao = 1.6;
  pulado = false;
  /** Peças de um mesmo d100 ou d1000: param em ordem, da maior casa para a unidade, da esquerda para a direita */
  filas: number[][] = [];
  /** Onde o dado deve parar; sem isto, perto do centro */
  alvo: { x: number; y: number } | null = null;
  /** Milissegundos para procurar uma jogada que pare bem */
  orcamento = 40;

  async initialize(o: Opcoes, w: number, h: number): Promise<void> {
    this.#h.setTimestep(1 / 120);
    this.#h.init({ gravity: -9.8 * o.gravityMultiplier, friction: 0.32, deskRestitution: 0.42, barrierRestitution: 0.55, solverIterations: 14, sleepSpeedLimit: 4, sleepTimeLimit: 0.5, linearDamping: 0.1, angularDamping: 0.22 });
    this.active = true;
    this.updateBarriers(w, h);
  }

  updateBarriers(w: number, h: number): void {
    this.#w = w;
    this.#a = h;
    this.#h.updateBarriers(w, h, 0.93);
  }

  async spawnBatch(l: SpawnPayload[]): Promise<void> {
    if (l !== this.#lancados) { this.#lancados = l; this.#arrumar(); }
    this.#h.spawnBatch(l);
  }

  // As paredes ficam um raio para dentro do quadro e os dados saem em fila de um lado, sem nascer um dentro do outro.
  #arrumar(): void {
    const l = this.#lancados, r = Math.max(...l.map((p) => forma(p.shape).raio)), W = this.#w - r * 1.02, H = this.#a - r * 1.02;
    this.#h.updateBarriers(this.#w, this.#a, 0.96);
    // com alvo (no canto esquerdo), o dado sai da direita e atravessa
    const lado = this.alvo ? 1 : Math.random() < 0.5 ? -1 : 1;
    const linhas = Math.max(1, Math.floor((2 * H) / (r * 2.1) + 1));
    const ordem = l.map((_, i) => i).sort(() => Math.random() - 0.5);
    l.forEach((p, i) => {
      const o = ordem[i], col = Math.floor(o / linhas), lin = o % linhas;
      const nesta = Math.min(linhas, l.length - col * linhas);
      const vao = nesta > 1 ? Math.min(2.3 * r, (2 * H) / (nesta - 1)) : 0;
      p.pos.x = lado * Math.max(-W, W - r * 0.2 - col * r * 2.15);
      p.pos.y = (lin - (nesta - 1) / 2) * vao + (nesta === 1 ? (Math.random() - 0.5) * H : 0);
      p.pos.z = r * (1.6 + Math.random() * 1.6);
      // dado grande em pano pequeno tem pouco chão, mas não pode sair devagar
      const f = Math.max(W, this.#w * 0.5) * (5.2 + Math.random() * 3.4), a = (Math.random() - 0.5) * 1.1;
      p.velocity.x = -lado * f * Math.cos(a);
      p.velocity.y = f * Math.sin(a);
      p.velocity.z = -80 - Math.random() * 250;
      const g = 10 + Math.random() * 12;
      if (p.shape.kind === 'cylinder') {
        p.velocity.z = r * 22;
        p.velocity.x *= 0.35;
        p.velocity.y *= 0.35;
        p.angle.x = 16 + Math.random() * 9;
        p.angle.y = (Math.random() - 0.5) * 6;
        p.angle.z = (Math.random() - 0.5) * 6;
      } else {
        p.angle.x = (Math.random() - 0.5) * g;
        p.angle.y = -lado * g;
        p.angle.z = (Math.random() - 0.5) * g;
      }
      const x = Math.random() - 0.5, y = Math.random() - 0.5, z = Math.random() - 0.5, m = Math.hypot(x, y, z) || 1;
      p.axis.x = x / m;
      p.axis.y = y / m;
      p.axis.z = z / m;
      p.axis.a = Math.random();
    });
  }

  // Onde cada dado deve repousar: deitado, na mesa, dentro do quadro e sem invadir o vizinho.
  #repouso(q: BodyState[]): { R: Repouso[]; nota: number } {
    const R: Repouso[] = q.map((e) => {
      const f = forma(this.#lancados[e.index].shape);
      const a = assentar(e, f), q = mul(a.ajuste, e.quaternion);
      // o que ele ocupa no pano, visto de cima
      const chao = f.tomba ? f.raio : Math.max(...f.pontas.map((p) => { const [x, y] = rodar(q, p); return Math.hypot(x, y); }));
      return { f, ...a, x: e.position.x, y: e.position.y, chao };
    });
    const minima = folga(R.length);
    let apertado = false;
    for (let v = 0; v < 80; v++) {
      let mexeu = false;
      for (let i = 0; i < R.length; i++) {
        for (let j = i + 1; j < R.length; j++) {
          const a = R[i], b = R[j];
          let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
          const m = (a.chao + b.chao) * minima;
          if (d < m) {
            if (d < 1) { dx = 1; dy = 0.3; d = 1.05; }
            const k = (m - d) / 2 / d + 0.002;
            a.x -= dx * k;
            a.y -= dy * k;
            b.x += dx * k;
            b.y += dy * k;
            mexeu = true;
          }
        }
      }
      for (const a of R) {
        const b = this.#borda(a.f), W = Math.max(0, this.#w * b - a.chao), H = Math.max(0, this.#a * b - a.chao);
        a.x = Math.max(-W, Math.min(W, a.x));
        a.y = Math.max(-H, Math.min(H, a.y));
      }
      apertado = mexeu;
      if (!mexeu) break;
    }
    if (apertado) this.#emFileiras(R);
    if (apertado || R.length > 6) {
      this.#desarrumar(R, R.map((a) => ({ x: 0, y: 0, w: this.#w * this.#borda(a.f), h: this.#a * this.#borda(a.f) })));
    }
    let nota = 0;
    R.forEach((a, i) => {
      const p = q[i].position, d = Math.hypot(a.x - p.x, a.y - p.y) / a.f.raio;
      // o passo até o lugar final se dilui no rolar: até um raio não se nota
      nota += Math.max(0, d - 1) * 2 + Math.max(0, a.inclinacao - 0.45) * 6 + Math.max(0, p.z / a.f.altura - 1.6) * (a.f.altura < 10 ? 0.3 : 4);
    });
    return { R, nota };
  }

  /** Até que parte do quadro o dado pode ir: quanto mais alto, mais perto da câmera e maior ele aparece */
  #borda(f: Medidas): number {
    return 0.95 - f.centro / (this.#a * CAMERA);
  }

  /** As casas de uma grade que sempre cabe, linha a linha: o meio e a metade dos lados de cada uma */
  #casas(R: Repouso[]): { x: number; y: number; w: number; h: number; nesta: number }[] {
    const { colunas, linhas } = grade(R.length, this.#w, this.#a, this.filas), b = Math.min(...R.map((r) => this.#borda(r.f)));
    return R.map((_, i) => {
      const lin = Math.floor(i / colunas), nesta = Math.min(colunas, R.length - lin * colunas);
      const w = (this.#w * b) / nesta, h = (this.#a * b) / linhas;
      return { x: (2 * (i % colunas) + 1 - nesta) * w, y: (linhas - 1 - 2 * lin) * h, w, h, nesta };
    });
  }

  /** Sem jeito de espalhar: cada um vai para a casa mais perto da grade */
  #emFileiras(R: Repouso[]): void {
    const casas = this.#casas(R);
    const deCima = [...R].sort((a, b) => b.y - a.y);
    for (let i = 0; i < R.length;) {
      const { nesta } = casas[i];
      deCima.slice(i, i + nesta).sort((a, b) => a.x - b.x).forEach((r, k) => Object.assign(r, { x: casas[i + k].x, y: casas[i + k].y }));
      i += nesta;
    }
  }

  /** Passos curtos ao acaso, para não parecer arrumado. Só valem os que não encostam nem saem do lugar de cada um */
  #desarrumar(R: Repouso[], lugares: { x: number; y: number; w: number; h: number }[]): void {
    const minima = folga(R.length);
    for (let v = 0; v < 40; v++) {
      R.forEach((a, i) => {
        const { x: cx, y: cy, w, h } = lugares[i], passo = a.chao * 0.5;
        const x = a.x + (Math.random() - 0.5) * passo;
        const y = a.y + (Math.random() - 0.5) * passo;
        if (Math.abs(x - cx) > w - a.chao || Math.abs(y - cy) > h - a.chao) return;
        if (R.some((o) => o !== a && Math.hypot(o.x - x, o.y - y) < (a.chao + o.chao) * minima)) return;
        a.x = x;
        a.y = y;
      });
    }
  }

  #gravar(): BodyState[][] {
    const F: BodyState[][] = [];
    const t0 = performance.now();
    let quieto = 0;
    for (let i = 0; i < 340; i++) {
      const { states } = this.#h.step(1);
      const a = F[F.length - 1];
      F.push(states);
      if (a) {
        let mexe = 0;
        for (let k = 0; k < states.length; k++) {
          const A = a[k], B = states[k];
          mexe = Math.max(mexe,
            Math.hypot(A.position.x - B.position.x, A.position.y - B.position.y, A.position.z - B.position.z) * 0.4,
            Math.hypot(A.quaternion.x - B.quaternion.x, A.quaternion.y - B.quaternion.y, A.quaternion.z - B.quaternion.z, A.quaternion.w - B.quaternion.w) * 40);
        }
        quieto = mexe < 0.12 ? quieto + 1 : 0;
        // muitos dados juntos custam caro no celular: do quase parado em diante, o assentar termina
        if (quieto > 5 || (i > 170 && mexe < 1.5 && performance.now() - t0 > this.orcamento)) break;
      }
    }
    return F;
  }

  async simulate(): ReturnType<Controlador['simulate']> {
    const t0 = performance.now();
    let melhor: { nota: number; F: BodyState[][]; R: Repouso[] } | undefined;
    let n = 0;
    do {
      if (n) this.#sacudir();
      const F = this.#gravar(), { R, nota } = this.#repouso(F[F.length - 1]);
      n++;
      if (!melhor || nota < melhor.nota) melhor = { nota, F, R };
    } while (melhor.nota > 0.8 && n < 60 && (performance.now() - t0) * (1 + 1 / n) < this.orcamento);

    const { F } = melhor;
    const R = this.filas.length ? this.#enfileirar(F, melhor.R) : melhor.R;
    const fim = F[F.length - 1], N = Math.min(F.length, 44);
    while (F.length < 60) F.push(fim);
    const peso = this.#quantoRolou(F), { giro, desvio } = this.#ficarDePe(fim, R);
    for (let i = F.length - N; i < F.length; i++) {
      let t = (i - (F.length - N) + 1) / N;
      t = t * t * (3 - 2 * t);
      F[i] = F[i].map((e, k) => {
        const r = R[k], p = fim[k].position;
        return {
          ...e,
          position: { ...e.position, z: Math.max(r.f.altura, e.position.z + (r.f.altura - p.z) * t) },
          quaternion: mul(nlerp({ x: 0, y: 0, z: 0, w: 1 }, r.ajuste, t), e.quaternion),
        };
      });
    }
    // O giro que põe o número de pé e o passo até o lugar final entram aos poucos, enquanto o dado rola:
    // parado, ele não gira nem escorrega.
    const destino = fim.map((e, k) => ({ x: R[k].x - e.position.x, y: R[k].y - e.position.y }));
    for (let i = 0; i < F.length; i++) {
      F[i] = F[i].map((e, k) => {
        const s = peso[i][k], g = (giro[k] * s) / 2;
        const W = this.#w - R[k].chao, H = this.#a - R[k].chao, ultimo = i === F.length - 1;
        const x = e.position.x + destino[k].x * s, y = e.position.y + destino[k].y * s;
        let quaternion = mul({ x: 0, y: 0, z: Math.sin(g), w: Math.cos(g) }, e.quaternion), z = e.position.z;
        if (R[k].f.tomba) {
          const t = (-TOMBO * s) / 2, sen = Math.sin(t);
          quaternion = mul({ x: Math.cos(desvio[k]) * sen, y: Math.sin(desvio[k]) * sen, z: 0, w: Math.cos(t) }, quaternion);
          z = Math.max(z, apoio(quaternion, R[k].f));
        }
        return {
          ...e,
          position: { x: ultimo ? R[k].x : Math.max(-W, Math.min(W, x)), y: ultimo ? R[k].y : Math.max(-H, Math.min(H, y)), z },
          quaternion,
        };
      });
    }
    // Desloca a jogada inteira, sem mudar o movimento, para perto do centro ou para o alvo.
    const X = R.map((r) => r.x), Y = R.map((r) => r.y);
    const cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2;
    // o d4 inclinado fica alto, e longe do meio a câmera o empurraria para a borda
    const { f } = R[0], perto = f.tomba ? 1 - (f.centro + f.raio / 2) / (this.#a * CAMERA) : 1;
    const dx = this.alvo ? this.alvo.x * perto - cx : -cx * 0.8, dy = this.alvo ? this.alvo.y * perto - cy : -cy * 0.8;
    for (let i = 0; i < F.length; i++) F[i] = F[i].map((e) => ({ ...e, position: { x: e.position.x + dx, y: e.position.y + dy, z: e.position.z } }));

    F[F.length - 1].forEach((e) => (e.sleepState = 2));
    this.#filme = F;
    this.#pos = 0;
    this.#passo = Math.min(2.2, Math.max(0.75, F.length / 120 / this.duracao));
    return { states: F[F.length - 1], allAsleep: true, collideEvents: [] };
  }

  /** De 0 a 1, em cada quadro, quanto do seu rolar cada dado já fez */
  #quantoRolou(F: BodyState[][]): number[][] {
    const soma = F[0].map(() => 0);
    const P = F.map((q, i) => q.map((e, k) => {
      if (i) {
        const a = F[i - 1][k].quaternion, b = e.quaternion;
        soma[k] += Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)));
      }
      return soma[k];
    }));
    return P.map((q, i) => q.map((v, k) => (soma[k] > 0.01 ? v / soma[k] : i / (F.length - 1))));
  }

  #ficarDePe(fim: BodyState[], R: Repouso[]): { giro: number[]; desvio: number[] } {
    const desvio = fim.map(() => (Math.random() * 2 - 1) * DESVIO);
    const giro = fim.map((e, k) => {
      const malha = this.#malhas?.[k];
      if (!malha || !this.vista) return 0;
      const falta = desvio[k] - this.vista.rumo(malha, mul(R[k].ajuste, e.quaternion));
      return Math.atan2(Math.sin(falta), Math.cos(falta));
    });
    return { giro, desvio };
  }

  // As peças de um d100 ou d1000 têm a mesma forma: basta trocar quem segue qual trajetória. A biblioteca põe o número em quem chega.
  // Elas ficam lado a lado, em casas vizinhas da mesma linha.
  #enfileirar(F: BodyState[][], R: Repouso[]): Repouso[] {
    const sozinha = this.filas.length === 1 && this.filas[0].length === R.length;
    const ordem = [...porTamanho(this.filas).flat(), ...R.keys()].filter((dado, i, l) => l.indexOf(dado) === i);
    const casas = this.#casas(R), livres = new Set(R.keys()), segue: number[] = [];
    ordem.forEach((dado, i) => {
      const longe = (k: number) => Math.hypot(R[k].x - casas[i].x, R[k].y - casas[i].y);
      const iguais = [...livres].filter((k) => R[k].f.pontas.length === R[dado].f.pontas.length && R[k].f.raio === R[dado].f.raio);
      segue[dado] = iguais.reduce((a, b) => (longe(b) < longe(a) ? b : a));
      livres.delete(segue[dado]);
    });
    const fila = segue.map((i) => ({ ...R[i] }));
    for (let i = 0; i < F.length; i++) F[i] = F[i].map((e, k) => ({ ...F[i][segue[k]], index: e.index }));
    if (sozinha) {
      const n = fila.length;
      this.filas[0].forEach((dado, k) => {
        const r = fila[dado], b = this.#borda(r.f);
        // o d100 pode parar um pouco mais alto que o vizinho; o d1000 para numa linha só
        const y = n === 2 ? (Math.random() - 0.5) * Math.min(r.chao * 0.5, 2 * Math.max(0, this.#a * b - r.chao)) : 0;
        Object.assign(r, { x: (k - (n - 1) / 2) * Math.min(r.chao * 2.3, (this.#w * 2 * b) / n), y });
      });
      return fila;
    }
    ordem.forEach((dado, i) => Object.assign(fila[dado], { x: casas[i].x, y: casas[i].y }));
    this.#desarrumar(fila, fila.map((_, k) => casas[ordem.indexOf(k)]));
    return fila;
  }

  #sacudir(): void {
    this.#arrumar();
    this.#h.clear();
    this.#h.spawnBatch(this.#lancados);
  }

  async step(n: number): ReturnType<Controlador['step']> {
    const F = this.#filme, u = F.length - 1;
    this.#pos = this.pulado ? u : Math.min(u, this.#pos + n * this.#passo);
    const i = Math.floor(this.#pos), t = this.#pos - i;
    if (i >= u) return { states: F[u], allAsleep: true, collideEvents: [] };
    const A = F[i], B = F[i + 1];
    const states = A.map((a, k) => {
      const b = B[k], p = a.position, q = b.position;
      return {
        index: a.index,
        sleepState: 0,
        position: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t },
        quaternion: nlerp(a.quaternion, b.quaternion, t),
      };
    });
    return { states, allAsleep: false, collideEvents: [] };
  }

  async remove(i: number[]): Promise<void> { this.#h.remove(i); }
  async tossReroll(): Promise<void> {
    // o sistema nunca rola um dado de novo na mesa
  }
  clear(): void { this.#h.clear(); this.vista?.aoLimpar(); }
  destroy(): void { this.#h.destroy(); this.active = false; }

  buildSpawnPayloads(d: Dados, f: Fabrica): SpawnPayload[] {
    this.#malhas = d;
    return d.map((m, index) => ({
      index, shape: f.getShapeDescriptor(m.throw!.type) as Forma, mass: m.mass, shapeTag: m.shape,
      pos: m.throw!.pos, velocity: m.throw!.velocity, angle: m.throw!.angle, axis: m.throw!.axis,
    } as SpawnPayload));
  }

  buildSettledPayloads(): SpawnPayload[] { return []; }

  applyStates(l: BodyState[], d: Dados): void {
    for (const s of l) {
      const m = d[s.index];
      if (!m) continue;
      m.position.copy(s.position);
      m.quaternion.copy(s.quaternion);
      m.body?.quaternion.copy(s.quaternion as never);
      if (m.body) m.body.sleepState = s.sleepState;
    }
    this.vista?.aoMover(d, this.#pos / Math.max(1, this.#filme.length - 1));
  }

  markAllKinematic(d: Dados): void {
    for (const m of d) if (m?.body) m.body.type = 3;
  }

  resetMeshesToInitial(_l: SpawnPayload[], d: Dados): void {
    // aqui a biblioteca já pôs o número sorteado na face de cima, e o dado está na posição final
    this.vista?.aoSortear(d);
    this.vista?.aoLancar(d);
    this.applyStates(this.#filme[0], d);
    for (const m of d) {
      if (m.body) { m.body.sleepState = 0; m.body.type = 1; }
    }
  }
}
