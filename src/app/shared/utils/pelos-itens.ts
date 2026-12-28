/** O que vem só de item não está gravado na ficha: o servidor manda id negativo, e nada nele se edita. */
export const soDoItem = (id: number): boolean => id < 0;

/** "Pelo item: Anel da Força" ou "Pelos itens: Anel da Força e Botas Leves"; nulo quando nenhum item dá */
export function pelosItens(nomes: string[] | null | undefined): string | null {
  if (!nomes?.length) return null;
  if (nomes.length === 1) return `Pelo item: ${nomes[0]}`;
  return `Pelos itens: ${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}
