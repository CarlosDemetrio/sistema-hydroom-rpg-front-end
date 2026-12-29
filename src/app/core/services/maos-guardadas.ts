/** A última mão de dados e as guardadas com nome, só neste aparelho e por conta. */
import type { Mao } from '@core/calculo/sorteio';

export interface MaoGuardada { nome: string; mao: Mao }
export interface Guardado { ultima: Mao | null; comNome: MaoGuardada[] }

export const MAXIMO_DE_MAOS = 12;

const inteiro = (v: unknown, de: number, ate: number): v is number =>
  Number.isInteger(v) && (v as number) >= de && (v as number) <= ate;

/** A mão só com o que estas telas sabem rolar; null para a estragada */
function conferir(v: unknown): Mao | null {
  const m = v as Partial<Mao> | null;
  if (!m || !Array.isArray(m.grupos) || !inteiro(m.soma, -999, 999)) return null;
  if (m.vale !== 'todos' && m.vale !== 'maior' && m.vale !== 'menor') return null;
  let total = 0;
  for (const g of m.grupos) {
    if (!g || !inteiro(g.faces, 2, 1000) || !inteiro(g.quantos, 1, 30)) return null;
    total += g.quantos;
  }
  if (total > 30) return null;
  return { grupos: m.grupos.map((g) => ({ faces: g.faces, quantos: g.quantos })), soma: m.soma, vale: m.vale };
}

const chave = (id: number) => `dados-maos:${id}`;

export function lerMaos(id: number): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(chave(id)) ?? 'null') as Partial<Guardado> | null;
    const comNome = (Array.isArray(g?.comNome) ? g.comNome : []).flatMap((item) => {
      const mao = conferir(item?.mao);
      return mao && typeof item.nome === 'string' && item.nome ? [{ nome: item.nome, mao }] : [];
    });
    return { ultima: conferir(g?.ultima), comNome: comNome.slice(0, MAXIMO_DE_MAOS) };
  } catch {
    return { ultima: null, comNome: [] };
  }
}

export function guardarMaos(id: number, guardado: Guardado): void {
  try {
    localStorage.setItem(chave(id), JSON.stringify(guardado));
  } catch {
    // Sem armazenamento, vale até recarregar
  }
}
