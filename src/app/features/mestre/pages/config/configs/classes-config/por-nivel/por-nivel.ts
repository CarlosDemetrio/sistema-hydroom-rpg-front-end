import { comSinal } from '../resumo-config';

export type TipoDeGanho = 'HABILIDADE' | 'VANTAGEM' | 'PONTOS';

/** nivel nulo: "Sem nível: o Mestre entrega" */
export interface Ganho { tipo: TipoDeGanho; id: number; nivel: number | null; nome: string; apoio: string; pontos?: { atributo: number; vantagem: number }; }

export interface NivelComGanhos { nivel: number | null; ganhos: Ganho[]; }

const ORDEM: Record<TipoDeGanho, number> = { HABILIDADE: 0, VANTAGEM: 1, PONTOS: 2 };

/** Níveis em ordem, o sem nível no fim; dentro do nível: habilidade, vantagem, pontos */
export function porNivel(ganhos: Ganho[]): NivelComGanhos[] {
  const niveis = new Map<number | null, Ganho[]>();
  for (const ganho of ganhos) niveis.set(ganho.nivel, [...(niveis.get(ganho.nivel) ?? []), ganho]);
  return [...niveis]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([nivel, lista]) => ({ nivel, ganhos: [...lista].sort((a, b) => ORDEM[a.tipo] - ORDEM[b.tipo]) }));
}

/** Os pontos de um nível são um ganho só; 0 e 0 também aparece, para poder ser tirado */
export function ganhoDePontos(p: { id: number; nivel: number; pontosAtributo: number; pontosVantagem: number }): Ganho {
  const partes = [
    p.pontosAtributo ? `${comSinal(p.pontosAtributo)} de atributo` : '',
    p.pontosVantagem ? `${comSinal(p.pontosVantagem)} de vantagem` : '',
  ].filter(Boolean);
  return { tipo: 'PONTOS', id: p.id, nivel: p.nivel, nome: partes.join(', ') || 'Sem pontos a mais', apoio: 'Pontos',
    pontos: { atributo: p.pontosAtributo, vantagem: p.pontosVantagem } };
}
