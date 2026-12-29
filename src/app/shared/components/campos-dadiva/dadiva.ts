/** "Dá vantagem / condição / habilidade": o que o cadastro do item e o "Dar efeito" da ficha têm em comum. */
import type { TipoItemEfeito } from '@core/models/item-config.model';

export type TipoDadiva = Extract<TipoItemEfeito, 'DA_VANTAGEM' | 'DA_CONDICAO' | 'DA_HABILIDADE'>;

/** Os campos como o servidor os recebe */
export interface PedidoDadiva {
  vantagemAlvoId?: number | null;
  vantagemNivel?: number | null;
  condicaoAlvoId?: number | null;
  habilidadeAlvoId?: number | null;
  habilidadeNome?: string | null;
  habilidadeDano?: string | null;
  habilidadeDescricao?: string | null;
  habilidadeCusto?: number | null;
}

/** Os mesmos campos enquanto estão sendo preenchidos */
export interface Dadiva {
  vantagemId: number | null;
  nivel: number | null;
  condicaoId: number | null;
  /** De onde vem a habilidade */
  origem: 'LISTA' | 'ITEM';
  habilidadeId: number | null;
  nome: string;
  dano: string;
  custo: number | null;
  descricao: string;
}

export interface ErroDadiva {
  /** "alvo" é o campo principal do tipo */
  campo: 'alvo' | 'nivel' | 'custo';
  mensagem: string;
}

export const JA_DA_ISSO = 'Este item já dá isso.';

export const ehDadiva = (tipo: TipoItemEfeito | null | undefined): tipo is TipoDadiva =>
  tipo === 'DA_VANTAGEM' || tipo === 'DA_CONDICAO' || tipo === 'DA_HABILIDADE';

export const dadivaVazia = (): Dadiva => ({
  vantagemId: null, nivel: 1, condicaoId: null, origem: 'LISTA', habilidadeId: null,
  nome: '', dano: '', custo: null, descricao: '',
});

export const dadivaDe = (p: PedidoDadiva): Dadiva => ({
  vantagemId: p.vantagemAlvoId ?? null,
  nivel: p.vantagemNivel ?? 1,
  condicaoId: p.condicaoAlvoId ?? null,
  origem: p.habilidadeNome ? 'ITEM' : 'LISTA',
  habilidadeId: p.habilidadeAlvoId ?? null,
  nome: p.habilidadeNome ?? '',
  dano: p.habilidadeDano ?? '',
  custo: p.habilidadeCusto ?? null,
  descricao: p.habilidadeDescricao ?? '',
});

/** Só os campos do tipo: o que era de outro não vai */
export function pedidoDaDadiva(tipo: TipoDadiva, d: Dadiva): PedidoDadiva {
  if (tipo === 'DA_VANTAGEM') return { vantagemAlvoId: d.vantagemId, vantagemNivel: d.nivel };
  if (tipo === 'DA_CONDICAO') return { condicaoAlvoId: d.condicaoId };
  if (d.origem === 'LISTA') return { habilidadeAlvoId: d.habilidadeId };
  return {
    habilidadeNome: d.nome.trim(),
    habilidadeDano: d.dano.trim() || null,
    habilidadeDescricao: d.descricao.trim() || null,
    habilidadeCusto: d.custo,
  };
}

/** O que dá para recusar sem perguntar ao servidor, com as frases dele */
export function conferirDadiva(
  tipo: TipoDadiva,
  d: Dadiva,
  vantagens: { id: number; nivelMaximo: number }[],
): ErroDadiva | null {
  const falta = (mensagem: string): ErroDadiva => ({ campo: 'alvo', mensagem });
  if (tipo === 'DA_CONDICAO') return d.condicaoId ? null : falta('Escolha a condição que o item dá.');
  if (tipo === 'DA_VANTAGEM') {
    const vantagem = vantagens.find((v) => v.id === d.vantagemId);
    if (!vantagem) return falta('Escolha a vantagem que o item dá.');
    return d.nivel !== null && d.nivel >= 1 && d.nivel <= vantagem.nivelMaximo
      ? null
      : { campo: 'nivel', mensagem: `O nível vai de 1 a ${vantagem.nivelMaximo}.` };
  }
  const escolhida = d.origem === 'LISTA' ? !!d.habilidadeId : !!d.nome.trim();
  if (!escolhida) return falta('Escolha uma habilidade da lista ou escreva uma só deste item.');
  return d.origem === 'ITEM' && (d.custo ?? 0) < 0
    ? { campo: 'custo', mensagem: 'O custo de essência não pode ser negativo.' }
    : null;
}

/** O mesmo alvo duas vezes: a habilidade escrita no item se compara pelo nome */
export const mesmaDadiva = (a: PedidoDadiva, b: PedidoDadiva): boolean =>
  (!!a.vantagemAlvoId && a.vantagemAlvoId === b.vantagemAlvoId)
  || (!!a.condicaoAlvoId && a.condicaoAlvoId === b.condicaoAlvoId)
  || (!!a.habilidadeAlvoId && a.habilidadeAlvoId === b.habilidadeAlvoId)
  || (!!a.habilidadeNome && a.habilidadeNome.toLowerCase() === b.habilidadeNome?.toLowerCase());

/** "Dá a habilidade Punho de Pedra: 2D8 de dano, 3 de essência". O nome e o dano vêm de fora quando são da lista. */
export function textoDaDadiva(
  tipo: TipoDadiva,
  p: PedidoDadiva,
  nomes: { vantagem?: string | null; condicao?: string | null; habilidade?: string | null; dano?: string | null; custo?: number | null },
): string | null {
  if (tipo === 'DA_VANTAGEM') return nomes.vantagem ? `Dá a vantagem ${nomes.vantagem}, nível ${p.vantagemNivel}` : null;
  if (tipo === 'DA_CONDICAO') return nomes.condicao ? `Dá a condição ${nomes.condicao}` : null;
  const nome = p.habilidadeNome || nomes.habilidade;
  if (!nome) return null;
  const dano = p.habilidadeNome ? p.habilidadeDano : nomes.dano;
  const custo = p.habilidadeNome ? p.habilidadeCusto : nomes.custo;
  const partes = [dano, custo ? `${custo} de essência` : null].filter(Boolean).join(', ');
  return `Dá a habilidade ${nome}${partes ? `: ${partes}` : ''}`;
}
