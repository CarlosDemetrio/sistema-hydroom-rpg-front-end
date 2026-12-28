import type { JogadaAVista } from '@core/models/mesa.model';

/** O que o dado do teste tem de especial. A linha e a peça do dado dizem o mesmo. */
export function destaques(jogada: JogadaAVista): string[] {
  const primeiro = jogada.dados[0];
  const natural = jogada.tipo !== 'LIVRE' && primeiro?.faces === 20 && (primeiro.valor === 20 || primeiro.valor === 1);
  return [...(natural ? [`${primeiro.valor} natural`] : []), ...(jogada.sorte ? ['Número da sorte!'] : [])];
}
