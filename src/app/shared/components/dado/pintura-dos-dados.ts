// Como o dado é pintado: número grande e limpo, vizinhos apagados quando ele para, quina arredondada e sombra no pano.
// Entra no lugar da pintura da biblioteca, que não separa o número da face nem sabe qual deles vale.
import {
  CanvasTexture, Color, LinearSRGBColorSpace, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, TextureLoader, Vector2, Vector3, Vector4,
} from 'three';

import type { Vista } from './fisica-gravada';

type Giro = { x: number; y: number; z: number; w: number };
type Forma = 'd2' | 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';
/** O que a biblioteca passa de cada tipo de dado */
interface Tipo { type: string; shape: Forma; labels: unknown[]; values: number[] }
interface Cores {
  foreground: string; background: string; edge: string; font: string;
  texture: { name: string; composite?: string; texture?: HTMLImageElement; material: string };
}
interface Grupo { start: number; count: number; materialIndex: number }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o three não traz tipos
type Tres = any;
type Malha = Tres & { shape: Forma; forcedValue: number; throw: { type: string } };

/** As partes da fábrica da biblioteca que a pintura usa ou troca */
export interface Fabrica {
  baseScale: number;
  ensure(tipo: string): Tipo;
  createDiceGeometry(v: number[][], f: number[][], raio: number, tab: number, af: number, chanfro: number): Tres;
  createMaterials(tipo: Tipo, tamanho: number, margem: number, guardar?: boolean, d4?: number): Promise<Tres[]>;
  applyColorSet(cores: Cores): void;
  disposeCachedMaterials(): void;
}

/** Quanto cada dado ocupa no pano, visto de cima, em partes do raio */
const LARGURA: Record<Forma, number> = { d2: 1, d4: 0.75, d6: 0.8, d8: 0.82, d10: 0.95, d12: 0.93, d20: 0.95 };
/** Quanto sobra da tinta dos números que não valem: a clara aparece muito mais que a escura */
const VIZINHO = { claro: 0.07, escuro: 0.3 };
/** Profundidade do número entalhado; no metal, funda demais, a borda do número treme */
const ENTALHE = { metal: 0.8, wood: 2 };
/** Altura do número, largura máxima e centro (de cima para baixo), em partes da face pintada */
const NUMERO: Record<Forma, { alto: number; largo: number; y: number }> = {
  d2: { alto: 0.46, largo: 0.6, y: 0.5 },
  d4: { alto: 0.21, largo: 0.3, y: 0.25 },
  d6: { alto: 0.4, largo: 0.5, y: 0.5 },
  d8: { alto: 0.31, largo: 0.4, y: 0.52 },
  d10: { alto: 0.29, largo: 0.4, y: 0.59 },
  d12: { alto: 0.32, largo: 0.44, y: 0.5 },
  d20: { alto: 0.35, largo: 0.54, y: 0.53 },
};
/** Para onde aponta o alto do número, em graus, no desenho da face */
const giroDoTexto = (forma: Forma, indice: number) =>
  ({ d2: 0, d4: 0, d6: 0, d8: indice % 2 ? -127.5 : -7.5, d10: 0, d12: 4.5, d20: -7.5 })[forma];
/** Posição da primeira face na lista de materiais */
const primeira = (forma: Forma) => (forma === 'd10' || forma === 'd2' ? 1 : 2);

const soma = (cor: string) => [1, 3, 5].reduce((s, i) => s + parseInt(cor.slice(i, i + 2), 16), 0);
const numeroClaro = (numero: string, dado: string) => soma(numero) > soma(dado);

const tela = (lado: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = lado;
  return { canvas, c: canvas.getContext('2d')! };
};

/** O alto e o centro do número na face, no espaço do dado */
function noDado(geom: Tres, grupo: Grupo, graus: number): { alto: Tres; centro: Tres } {
  const i = [0, 1, 2].map((k) => (geom.index ? geom.index.getX(grupo.start + k) : grupo.start + k));
  const [p0, p1, p2] = i.map((k) => new Vector3().fromBufferAttribute(geom.attributes.position, k));
  const [t0, t1, t2] = i.map((k) => new Vector2().fromBufferAttribute(geom.attributes.uv, k));
  const a = t1.sub(t0), b = t2.sub(t0), det = a.x * b.y - a.y * b.x;
  const levar = (x: number, y: number) => p1.clone().sub(p0).multiplyScalar((x * b.y - y * b.x) / det)
    .add(p2.clone().sub(p0).multiplyScalar((a.x * y - a.y * x) / det));
  const r = (graus * Math.PI) / 180;
  return { alto: levar(Math.sin(r), Math.cos(r)).normalize(), centro: levar(0.5 - t0.x, 0.5 - t0.y).add(p0) };
}

const normalDa = (geom: Tres, g: Grupo) =>
  new Vector3().fromBufferAttribute(geom.attributes.normal, geom.index ? geom.index.getX(g.start) : g.start);

/** A tinta do número entra por cima da face; o resto da conta de luz é o de sempre */
const TINTA = `#include <map_fragment>
  float vale = max(step(distance(vMapUv, forte.xy), forte.z), forte.w);
  diffuseColor.rgb = mix(diffuseColor.rgb, corNumero * diffuse, (1.0 - texture2D(bumpMap, vBumpMapUv).r) * vale);`;

export class PinturaDosDados implements Vista {
  private cores!: Cores;
  private readonly numeros = new Map<string, Tres>();
  private readonly faces = new Map<string, Tres>();
  private readonly asperezas = new Map<string, Promise<Tres>>();
  private readonly sombras: Tres[] = [];
  private manchaDeSombra: Tres;

  constructor(private readonly fabrica: Fabrica, private readonly pasta: string) {
    const { createDiceGeometry, applyColorSet, disposeCachedMaterials } = fabrica;
    fabrica.createDiceGeometry = (v, f, raio, tab, af, chanfro) =>
      arredondar(createDiceGeometry.call(fabrica, v, f, raio, tab, af, 1 - (1 - chanfro) * 1.5));
    fabrica.applyColorSet = (cores) => {
      this.cores = cores;
      this.soltar(this.faces);
      applyColorSet.call(fabrica, cores);
    };
    fabrica.createMaterials = (tipo, _t, _m, _g, d4 = 0) => this.materiais(tipo, d4);
    fabrica.disposeCachedMaterials = () => {
      this.soltar(this.faces);
      this.soltar(this.numeros);
      this.asperezas.forEach((a) => void a.then((t) => t?.dispose()));
      this.asperezas.clear();
      this.sombras.forEach((s) => { s.geometry.dispose(); s.material.dispose(); });
      this.manchaDeSombra?.dispose();
      disposeCachedMaterials.call(fabrica);
    };
  }

  /** A luz vem mais de lado, com a mesma força na face de cima, e a sombra alcança a mesa inteira */
  iluminar(cena: Tres, w: number, h: number): void {
    cena.traverse((o: Tres) => {
      if (o.isMesh && o.material.isShadowMaterial) o.material.opacity = 0.3;
      if (!o.isDirectionalLight) return;
      const longe = 6 * Math.max(w, h), direcao = new Vector3(-0.3, 0.42, 1).normalize();
      o.position.copy(direcao).multiplyScalar(longe);
      o.intensity = 1.5 / direcao.z;
      const lado = Math.hypot(w, h) * 1.05, camera = o.shadow.camera;
      Object.assign(camera, { left: -lado, right: lado, top: lado, bottom: -lado, near: longe / 10, far: longe * 2 });
      camera.updateProjectionMatrix();
      o.shadow.radius = Math.min(5, 1600 / lado);
      o.shadow.bias = -0.0006;
    });
  }

  /** Quanto o número que vale está girado para quem olha: 0 é de pé */
  rumo(malha: Malha, giro: Giro): number {
    const { alto } = this.queVale(malha, giro);
    return Math.atan2(-alto.x, alto.y);
  }

  aoLancar(malhas: Malha[]): void {
    for (const m of malhas) this.destacar(m, 1);
  }

  aoMover(malhas: Malha[], progresso: number): void {
    const t = Math.min(1, Math.max(0, (progresso - 0.75) / 0.25));
    const resta = numeroClaro(this.cores.foreground, this.cores.background) ? VIZINHO.claro : VIZINHO.escuro;
    malhas.forEach((m, i) => {
      if (m.userData.vale) this.destacar(m, 1 - (1 - resta) * t);
      this.sombrear(m, i);
    });
  }

  aoLimpar(): void {
    for (const s of this.sombras) s.visible = false;
  }

  /** Só depois de a biblioteca pôr o número sorteado na face de cima */
  aoSortear(malhas: Malha[]): void {
    for (const m of malhas) m.userData.vale = this.queVale(m, m.quaternion);
  }

  private destacar(malha: Malha, forca: number): void {
    const { indices, uv } = malha.userData.vale ?? { indices: [], uv: null };
    malha.material.forEach((mat: Tres, i: number) => {
      const forte = mat.userData.forte;
      if (!forte) return;
      const vale = indices.includes(i);
      if (malha.shape === 'd4') {
        const p = vale && uv.get(i);
        forte.set(p ? p.x : 0, p ? p.y : 0, p ? 0.2 : 0, forca);
      } else {
        forte.w = vale ? 1 : forca;
        mat.bumpScale = mat.userData.entalhe * Math.max(forte.w, VIZINHO.escuro);
      }
    });
  }

  /** A face de cima; no d4, o número no bico, que se lê em três faces */
  private queVale(malha: Malha, giro: Giro): { indices: number[]; alto: Tres; uv: Map<number, Tres> } {
    const geom = malha.geometry, grupos: Grupo[] = geom.groups.filter((g: Grupo) => g.materialIndex > 0);
    const z = (g: Grupo) => normalDa(geom, g).applyQuaternion(giro).z;
    const uv = new Map<number, Tres>();
    if (malha.shape !== 'd4') {
      const cima = grupos.reduce((a, b) => (z(b) > z(a) ? b : a));
      const { values, shape } = this.fabrica.ensure(malha.throw.type);
      const graus = giroDoTexto(shape, values.indexOf(malha.forcedValue) + primeira(shape));
      return { indices: [cima.materialIndex], alto: noDado(geom, cima, graus).alto.applyQuaternion(giro), uv };
    }
    const baixo = grupos.reduce((a, b) => (z(b) < z(a) ? b : a));
    let alto: Tres;
    const indices: number[] = [];
    for (const g of grupos) {
      if (g === baixo) continue;
      const [bico, graus] = [0, 120, 240].map((r) => [noDado(geom, g, r).alto.applyQuaternion(giro), r] as const)
        .reduce((a, b) => (b[0].z > a[0].z ? b : a));
      // dos três, o que precisa girar menos
      if (!alto || bico.y > alto.y) alto = bico;
      const r = (graus * Math.PI) / 180, d = 0.5 - NUMERO.d4.y;
      uv.set(g.materialIndex, new Vector2(0.5 + Math.sin(r) * d, 0.5 + Math.cos(r) * d));
      indices.push(g.materialIndex);
    }
    return { indices, alto, uv };
  }

  /** Mancha escura e macia embaixo do dado: é ela que o prende ao pano. Some quando ele sobe. */
  private sombrear(malha: Malha, i: number): void {
    if (!malha.parent) return;
    let s = this.sombras[i];
    if (!s) {
      s = this.sombras[i] = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({
        map: (this.manchaDeSombra ??= mancha()), color: 0, transparent: true, depthWrite: false, toneMapped: false,
      }));
      s.renderOrder = -1;
    }
    if (s.parent !== malha.parent) malha.parent.add(s);
    const raio = malha.geometry.boundingSphere?.radius ?? this.fabrica.baseScale;
    const altura = Math.max(0, malha.position.z / raio - (malha.shape === 'd2' ? 0 : 0.6));
    s.visible = true;
    s.position.set(malha.position.x + raio * 0.05, malha.position.y - raio * 0.08, 0.5);
    s.scale.setScalar(raio * (2 * LARGURA[malha.shape as Forma] + 0.25 + altura * 0.5));
    s.material.opacity = 0.6 / (1 + altura * 2.5);
  }

  private async materiais(tipo: Tipo, d4: number): Promise<Tres[]> {
    const { foreground, background, edge, texture } = this.cores;
    const metal = texture.material === 'metal';
    const entalhe = metal ? ENTALHE.metal : ENTALHE.wood;
    const aspereza = await this.aspereza(metal ? 'metal' : 'wood');
    const base = { color: 0xb5b5b5, roughness: 1, metalness: metal ? 1 : 0, roughnessMap: aspereza };
    const corNumero = new Color().setStyle(foreground, LinearSRGBColorSpace);
    const rotulos = (tipo.shape === 'd4' ? tipo.labels[d4] : tipo.labels) as (string | string[])[];
    return rotulos.map((rotulo, i) => {
      if (i < primeira(tipo.shape)) {
        return new MeshStandardMaterial({ ...base, map: this.face(edge, texture.composite !== 'source-over') });
      }
      const mat = new MeshStandardMaterial({
        ...base, flatShading: true, map: this.face(background, true), bumpMap: this.numero(tipo.shape, rotulo, i), bumpScale: entalhe,
      });
      mat.userData.entalhe = entalhe;
      const forte = (mat.userData.forte = new Vector4(0, 0, 0, 1));
      mat.onBeforeCompile = (s: Tres) => {
        s.uniforms.forte = { value: forte };
        s.uniforms.corNumero = { value: corNumero };
        s.fragmentShader = 'uniform vec4 forte;\nuniform vec3 corNumero;\n' + s.fragmentShader.replace('#include <map_fragment>', TINTA);
      };
      return mat;
    });
  }

  private aspereza(nome: string): Promise<Tres> {
    let pronta = this.asperezas.get(nome);
    if (!pronta) {
      pronta = new TextureLoader().loadAsync(`${this.pasta}roughness-map/${nome}.webp`).then((t: Tres) => {
        t.wrapS = t.wrapT = RepeatWrapping;
        return t;
      }).catch(() => null);
      this.asperezas.set(nome, pronta!);
    }
    return pronta!;
  }

  /** A face sem número: uma só para todos os lados */
  private face(cor: string, comTextura: boolean): Tres {
    const { texture: t } = this.cores, chave = `${cor} ${comTextura}`;
    return guardar(this.faces, chave, () => {
      const { canvas, c } = tela(t.texture && comTextura ? 512 : 4);
      c.fillStyle = cor;
      c.fillRect(0, 0, canvas.width, canvas.height);
      if (t.texture && comTextura) {
        c.globalCompositeOperation = (t.composite || 'source-over') as GlobalCompositeOperation;
        c.drawImage(t.texture, 0, 0, canvas.width, canvas.height);
      }
      return new CanvasTexture(canvas);
    });
  }

  /** O número em preto no branco: serve de entalhe e diz onde vai a tinta */
  private numero(forma: Forma, rotulo: string | string[], i: number): Tres {
    const giro = giroDoTexto(forma, i), textos = Array.isArray(rotulo) ? rotulo : [rotulo];
    return guardar(this.numeros, `${forma} ${giro} ${textos} ${this.cores.font}`, () => {
      const lado = this.fabrica.baseScale > 45 ? 512 : 256;
      const { canvas, c } = tela(lado), n = NUMERO[forma];
      c.fillStyle = '#fff';
      c.fillRect(0, 0, lado, lado);
      c.fillStyle = '#000';
      textos.forEach((texto, k) => {
        c.setTransform(1, 0, 0, 1, lado / 2, lado / 2);
        c.rotate(((giro + 120 * k) * Math.PI) / 180);
        c.font = `100px "${this.cores.font}"`;
        const zero = c.measureText('0'), m = c.measureText(texto);
        const largura = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
        const escala = Math.min((n.alto * lado) / (zero.actualBoundingBoxAscent + zero.actualBoundingBoxDescent), (n.largo * lado) / largura);
        c.translate(0, (n.y - 0.5) * lado);
        c.scale(escala, escala);
        const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        c.fillText(texto, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y);
        // o ponto diz qual é o lado de baixo do 6 e do 9
        if (/^[69]$/.test(texto) && forma !== 'd4' && forma !== 'd2') {
          c.beginPath();
          c.arc(largura / 2 + 13, y - 7, 8, 0, 7);
          c.fill();
        }
      });
      const t = new CanvasTexture(canvas);
      t.anisotropy = 4;
      return t;
    });
  }

  private soltar(guardadas: Map<string, Tres>): void {
    guardadas.forEach((t) => t.dispose());
    guardadas.clear();
  }
}

function guardar(onde: Map<string, Tres>, chave: string, criar: () => Tres): Tres {
  let t = onde.get(chave);
  if (!t) onde.set(chave, (t = criar()));
  return t;
}

function mancha(): Tres {
  const { canvas, c } = tela(64), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#000');
  g.addColorStop(0.62, 'rgba(0,0,0,.8)');
  g.addColorStop(0.82, 'rgba(0,0,0,.25)');
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/** A quina passa de uma face à outra sem degrau, e cada face vira um desenho só: são quase seis vezes menos por dado */
function arredondar(geom: Tres): Tres {
  const { position: p, normal: n } = geom.attributes, daFace = new Map<string, number[]>();
  const chave = (i: number) => `${p.getX(i)} ${p.getY(i)} ${p.getZ(i)}`;
  const juntos: Grupo[] = [];
  for (const g of geom.groups as Grupo[]) {
    for (let i = g.start; i < g.start + g.count; i++) {
      if (g.materialIndex > 0) daFace.set(chave(i), [n.getX(i), n.getY(i), n.getZ(i)]);
    }
    const ultimo = juntos[juntos.length - 1];
    if (ultimo?.materialIndex === g.materialIndex) ultimo.count += g.count;
    else juntos.push({ ...g });
  }
  for (const g of juntos) {
    if (g.materialIndex > 0) continue;
    for (let i = g.start; i < g.start + g.count; i++) n.setXYZ(i, ...(daFace.get(chave(i)) ?? [n.getX(i), n.getY(i), n.getZ(i)]));
  }
  geom.groups = juntos;
  // a biblioteca guarda uma normal por grupo, e os grupos mudaram
  geom.faceNormals = undefined;
  return geom;
}
