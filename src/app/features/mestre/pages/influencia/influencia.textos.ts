import { AcaoInfluencia, ConfigInfluencia } from '@core/services/api/influencia-api.service';

export const sinal = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** A mesma conta do servidor: ganho e perda limitados em separado */
export function somaLimitada(acoes: AcaoInfluencia[], config: ConfigInfluencia): number {
  const ganho = acoes.reduce((t, a) => t + Math.max(a.pontos, 0), 0);
  const perda = acoes.reduce((t, a) => t + Math.max(-a.pontos, 0), 0);
  return Math.min(ganho, config.maximoGanho) - Math.min(perda, config.maximoPerda);
}

/** "2026-12-26" vira "26/12/2026" sem passar por fuso */
export const diaDe = (iso: string) => iso.split('-').reverse().join('/');

export function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
