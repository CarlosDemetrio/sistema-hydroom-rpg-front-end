/** O cartão (ou a área) de onde veio o toque */
export const cartaoDe = (evento?: Event): HTMLElement | null =>
  (evento?.target as HTMLElement | null)?.closest<HTMLElement>('[tabindex="-1"]') ?? null;

/**
 * O botão desligado durante o pedido perde o foco: devolve ao mesmo botão ou, se ele
 * saiu ou travou, à área. Não puxa o foco de quem já foi para outro lugar.
 */
export function devolverFoco(area: HTMLElement | null, acao: string): void {
  const ativo = document.activeElement;
  if (!area?.isConnected || (ativo && ativo !== document.body && !area.contains(ativo))) return;
  const botao = area.querySelector<HTMLButtonElement>(`[data-acao="${acao}"] button:not(:disabled)`);
  (botao ?? area).focus({ preventScroll: true });
}
