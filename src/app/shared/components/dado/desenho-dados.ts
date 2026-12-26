// O desenho 3D. Só entra por `import()` na primeira rolagem: nada daqui pode ir para a abertura do site.
import { createDiceBox, createDiceRegistries, type DiceBox, type DiceRegistries } from '@diegesis/dice';

import type { DadoRolado } from '@core/calculo/sorteio';
import type { TemaId } from '../../../theme/temas';
import type { Desenho } from './aparencia-do-dado';
import { FisicaGravada } from './fisica-gravada';

const PASTA = '/dados-3d/';
const SEGUNDOS = 1.5;
/** Na linha da gaveta: tamanho e duração da demonstração */
const NA_LINHA = { escala: 58, segundos: 1.05 };

/** Fonte dos números, por tema, em public/fontes */
const FONTES: Record<TemaId, string> = {
  escama: 'almendra-latin-700-normal.2a702770',
  runa: 'grenze-latin-700-normal.389cf92f',
  animus: 'macondo-swash-caps-latin-400-normal.e46c905c',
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
  return dados.flatMap(({ faces, valor }) => {
    if (faces !== 100 && faces !== 1000) return [{ faces, results: [valor] }];
    const dezena = { faces: { kind: 'percentile' as const }, results: [Math.floor((valor % 100) / 10) * 10 || 100] };
    const unidade = { faces: 10, results: [valor % 10 || 10] };
    // a biblioteca não tem face de centena: é um d10 comum, o primeiro da fila
    return faces === 100 ? [dezena, unidade] : [{ faces: 10, results: [Math.floor((valor % 1000) / 100) || 10] }, dezena, unidade];
  });
}

/** Em que posições da mesa estão os três dados de cada d1000 */
function trios(dados: DadoRolado[]): number[][] {
  let i = 0;
  return dados.flatMap(({ faces }) => {
    const n = faces === 1000 ? 3 : faces === 100 ? 2 : 1;
    i += n;
    return n === 3 ? [[i - 3, i - 2, i - 1]] : [];
  });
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
  private registros?: DiceRegistries;
  private chave = '';
  /** A cor e o material que a mesa tem agora */
  private pintura = '';
  private luz = 1;
  /** Muda a cada fecha(): quem estava abrindo desiste */
  private geracao = 0;
  private vez = 0;
  private pulado = false;

  constructor(private readonly el: HTMLElement, private readonly naLinha = false) {}

  async rolar(dados: DadoRolado[], tema: TemaId, direto: boolean, desenho: Desenho): Promise<void> {
    const vez = ++this.vez;
    this.pulado = direto;
    const lances = lancamentos(dados);
    const { clientWidth: w, clientHeight: h } = this.el;
    const escala = this.naLinha ? NA_LINHA.escala : Math.round(Math.min(h * 0.62, 150, Math.sqrt((w * h) / lances.length) * 0.52));
    const chave = `${tema} ${escala}`;
    const pintura = JSON.stringify(desenho);
    if (!this.aberta || chave !== this.chave) {
      this.fecha();
      this.chave = chave;
      this.pintura = pintura;
      this.aberta = this.abre(tema, escala, desenho);
    } else if (pintura !== this.pintura) {
      // a mesma mesa: criar outra a cada cor deixava memória para trás
      this.pintura = pintura;
      this.aberta = this.aberta.then(() => this.pinta(tema, desenho));
    }
    const geracao = this.geracao;
    try {
      await this.aberta;
      if (vez !== this.vez || geracao !== this.geracao) return;
      this.fisica!.pulado = this.pulado;
      this.fisica!.duracao = this.naLinha ? NA_LINHA.segundos : SEGUNDOS * (lances.length > 5 ? 1.2 : 1);
      // a 34 px da borda esquerda e 36 do topo; a biblioteca mede em dobro, com o zero no meio
      this.fisica!.alvo = this.naLinha ? { x: (34 - w / 2) * 2, y: (h / 2 - 36) * 2 } : null;
      this.fisica!.trios = trios(dados);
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

  private async abre(tema: TemaId, escala: number, desenho: Desenho): Promise<void> {
    const geracao = this.geracao;
    const familia = await fonte(tema);
    if (geracao !== this.geracao) return;
    this.registros = createDiceRegistries();
    const colorset = this.colorset(familia, desenho);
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
      environmentIntensity: (this.luz = desenho.luz),
      queueMode: 'replace',
      customColorset: colorset,
      deps: { registries: this.registros, physics: this.fisica as never },
    });
    await this.box.ready;
  }

  private async pinta(tema: TemaId, desenho: Desenho): Promise<void> {
    const geracao = this.geracao;
    const familia = await fonte(tema);
    const box = this.box;
    if (!box || geracao !== this.geracao) return;
    box.clear();
    // a luz só vai quando muda: mandar de novo recarrega o ambiente
    const luz = desenho.luz === this.luz ? {} : { environmentIntensity: (this.luz = desenho.luz) };
    await box.configure({ customColorset: this.colorset(familia, desenho), ...luz });
  }

  private colorset(familia: string, { textura, mistura, material, corDado, corNumero, corBorda }: Desenho) {
    // o nome muda com a mistura: a biblioteca guarda a textura pelo nome
    const nome = !textura ? 'none' : mistura === 'source-over' ? textura : `${textura}-${mistura}`;
    if (textura) {
      this.registros!.registerTexture(nome, { name: nome, composite: mistura, source: `textures/${textura}.webp`, source_bump: '', material: 'stone' });
    }
    return {
      outline: 'none', foreground: corNumero, background: corDado, edge: corBorda, texture: nome, material,
      font: familia, labels: ROTULOS,
    };
  }
}
