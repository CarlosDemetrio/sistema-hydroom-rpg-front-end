import type { DadoRolado } from '@core/calculo/sorteio';

const PECAS_MAXIMAS = 12;
const DESENHAVEIS = [2, 4, 6, 8, 10, 12, 20, 100, 1000];
/** Quantos dados vão à mesa por cada dado sorteado */
const PECAS: Record<number, number> = { 100: 2, 1000: 3 };

/** Ou a jogada inteira cabe na mesa, ou nada: nunca só parte dos dados. O d100 são duas peças, o d1000 três. */
export function cabe(dados: DadoRolado[]): boolean {
  const pecas = dados.reduce((s, d) => s + (PECAS[d.faces] ?? 1), 0);
  return pecas <= PECAS_MAXIMAS && dados.every((d) => DESENHAVEIS.includes(d.faces));
}
