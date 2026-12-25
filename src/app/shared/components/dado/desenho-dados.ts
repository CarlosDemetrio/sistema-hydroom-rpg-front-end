// O desenho 3D. Só entra por `import()` na primeira rolagem: nada daqui pode ir para a abertura do site.
import { createDiceBox, createDiceRegistries, type DiceBox } from '@diegesis/dice';

import type { DadoRolado } from '@core/calculo/sorteio';
import type { TemaId } from '../../../theme/temas';
import { FisicaGravada } from './fisica-gravada';

/** Material do dado. Trocar aqui: a textura fica em public/dados/textures. */
const MATERIAL = { outline: 'none', foreground: '#1c0f06', background: '#a88652', edge: '#b8965e', texture: 'osso', material: 'wood' };
const LUZ = 1;
const PASTA = '/dados-3d/';
const SEGUNDOS = 1.5;

/** Fonte dos números, por tema, em public/fontes */
const FONTES: Record<TemaId, string> = {
  escama: 'almendra-latin-700-normal',
  runa: 'grenze-latin-700-normal',
  animus: 'macondo-swash-caps-latin-400-normal',
};

const de1a = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));
const comPonto = (l: string[]) => l.map((x) => (/^[69]$/.test(x) ? x + '.' : x));
const ROTULOS = {
  d6: comPonto(de1a(6)),
  d8: comPonto(de1a(8)),
  d10: comPonto([...de1a(9), '0']),
  d12: comPonto(de1a(12)),
  d20: comPonto(de1a(20)),
};

export const TEM_3D = (() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
})();

/** O que a biblioteca recebe: o d100 vira dois dados, dezena e unidade */
export function lancamentos(dados: DadoRolado[]) {
  return dados.flatMap(({ faces, valor }) => (faces === 100
    ? [
        { faces: { kind: 'percentile' as const }, results: [Math.floor((valor % 100) / 10) * 10 || 100] },
        { faces: 10, results: [valor % 10 || 10] },
      ]
    : [{ faces, results: [valor] }]));
}

const fontes = new Map<TemaId, Promise<string>>();
function fonte(tema: TemaId): Promise<string> {
  let pronta = fontes.get(tema);
  if (!pronta) {
    const familia = `Dado-${tema}`;
    pronta = new FontFace(familia, `url(/fontes/${FONTES[tema]}.woff2)`).load().then((face) => {
      document.fonts.add(face);
      return familia;
    });
    pronta.catch(() => fontes.delete(tema));
    fontes.set(tema, pronta);
  }
  return pronta;
}

/** Uma mesa dentro de um elemento, reaproveitada entre as rolagens */
export class MesaA {
  private box?: DiceBox;
  private fisica?: FisicaGravada;
  private aberta?: Promise<void>;
  private chave = '';
  /** Muda a cada fecha(): quem estava abrindo desiste */
  private geracao = 0;
  private vez = 0;
  private pulado = false;

  constructor(private readonly el: HTMLElement) {}

  async rolar(dados: DadoRolado[], tema: TemaId, direto: boolean): Promise<void> {
    const vez = ++this.vez;
    this.pulado = direto;
    const lances = lancamentos(dados);
    const { clientWidth: w, clientHeight: h } = this.el;
    const escala = Math.round(Math.min(h * 0.62, 150, Math.sqrt((w * h) / lances.length) * 0.52));
    const chave = `${tema} ${escala}`;
    if (!this.aberta || chave !== this.chave) {
      this.fecha();
      this.chave = chave;
      this.aberta = this.abre(tema, escala);
    }
    const geracao = this.geracao;
    try {
      await this.aberta;
      if (vez !== this.vez || geracao !== this.geracao) return;
      this.fisica!.pulado = this.pulado;
      this.fisica!.duracao = SEGUNDOS * (lances.length > 5 ? 1.2 : 1);
      await this.box!.roll(lances);
    } catch (erro) {
      if ((erro as { code?: string }).code === 'ROLL_CANCELLED' || geracao !== this.geracao) return;
      this.fecha();
      throw erro;
    }
  }

  pular(): void {
    this.pulado = true;
    if (this.fisica) this.fisica.pulado = true;
  }

  fecha(): void {
    this.geracao++;
    this.box?.destroy();
    this.box = undefined;
    this.fisica = undefined;
    this.aberta = undefined;
    this.el.replaceChildren();
  }

  private async abre(tema: TemaId, escala: number): Promise<void> {
    const geracao = this.geracao;
    const familia = await fonte(tema);
    if (geracao !== this.geracao) return;
    const registros = createDiceRegistries();
    registros.registerTexture(MATERIAL.texture, {
      name: MATERIAL.texture, composite: 'source-over', source: `textures/${MATERIAL.texture}.webp`, source_bump: '', material: 'stone',
    });
    this.fisica = new FisicaGravada();
    this.box = createDiceBox(this.el as HTMLDivElement, {
      assetPath: PASTA,
      // o worker embutido é bloqueado pela nossa CSP
      worker: false,
      sounds: false,
      shadows: 'medium',
      antialias: 'msaa',
      baseScale: escala,
      timestep: 1 / 120,
      environment: { source: 'environments/estudio.hdr' },
      environmentIntensity: LUZ,
      queueMode: 'replace',
      customColorset: { ...MATERIAL, font: familia, labels: ROTULOS },
      deps: { registries: registros, physics: this.fisica as never },
    });
    await this.box.ready;
  }
}
