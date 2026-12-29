/** O que vem só de item não está gravado na ficha: o servidor manda id negativo, e nada nele se edita. */
export const soDoItem = (id: number): boolean => id < 0;

/** "Pelo item: Anel da Força" ou "Pelos itens: Anel da Força e Botas Leves"; nulo quando nenhum item dá */
export function pelosItens(nomes: string[] | null | undefined): string | null {
  if (!nomes?.length) return null;
  if (nomes.length === 1) return `Pelo item: ${nomes[0]}`;
  return `Pelos itens: ${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/** O nível pago; o que está valendo pode ser maior por causa de um item */
export const nivelDaCompra = (v: { nivelAtual: number; nivelComprado?: number | null }): number =>
  v.nivelComprado ?? v.nivelAtual;

/** Para quem monta a criação: sem o que só vem de item, e o elevado no nível pago */
export function soAsCompradas<T extends { id: number; nivelAtual: number; nivelComprado?: number | null }>(lista: T[]): T[] {
  return lista.filter((v) => !soDoItem(v.id)).map((v) => ({ ...v, nivelAtual: nivelDaCompra(v) }));
}

/** A comprada que um item elevou: de onde vem o nível a mais e qual é o pago */
export function textoDaElevada(nomes: string[] | undefined, comprado: number, mestre: boolean): string {
  return `${pelosItens(nomes)}. ${mestre ? 'Comprado:' : 'Você comprou o'} nível ${comprado}.`;
}
