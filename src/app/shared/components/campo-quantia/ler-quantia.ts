/** Teto de qualquer valor em dinheiro, o mesmo do servidor */
export const MAXIMO_DE_DINHEIRO = 1_000_000_000_000;

/**
 * Inteiro, com ou sem ponto de milhar ("1500", "1.500"). Vazio vale 0.
 * O resto ("1,5", "1.50", "0.500", "-3", acima do teto) é null: nada é adivinhado.
 */
export function lerQuantia(texto: string, maximo: number): number | null {
  const limpo = texto.trim();
  if (!limpo) return 0;
  if (!/^(\d+|[1-9]\d{0,2}(\.\d{3})+)$/.test(limpo)) return null;
  const valor = Number(limpo.replaceAll('.', ''));
  return valor > maximo ? null : valor;
}
