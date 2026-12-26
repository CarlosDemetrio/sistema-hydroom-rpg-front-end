import { WritableSignal, linkedSignal } from '@angular/core';

/** Índice (a partir de 0) da última página que existe; lista vazia tem a primeira */
export const ultimaPagina = (total: number, porPagina: number): number =>
  Math.max(0, Math.ceil(total / porPagina) - 1);

/**
 * Primeira linha de uma lista paginada, sempre numa página que existe (FE-178).
 * Mudou o `recorte` (jogo, busca, filtro, tag, agrupamento, ordenação): primeira página.
 * Só o total encolheu: última página que existe. Lista vazia não mexe: pode ser só uma recarga.
 */
export function primeiraLinhaDaLista(lista: {
  total: () => number;
  porPagina: () => number;
  recorte?: () => unknown;
}): WritableSignal<number> {
  return linkedSignal<{ total: number; porPagina: number; recorte: string }, number>({
    source: () => ({
      total: lista.total(),
      porPagina: lista.porPagina(),
      recorte: JSON.stringify(lista.recorte?.() ?? null),
    }),
    computation: ({ total, porPagina, recorte }, antes) => {
      if (!antes || antes.source.recorte !== recorte) return 0;
      if (total === 0 || antes.value < total) return antes.value;
      return ultimaPagina(total, porPagina) * porPagina;
    },
  });
}
