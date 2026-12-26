import { avaliarFormula } from '@shared/components/formula-editor/formula-parser';

const MAIOR_TOTAL = 9999;

/**
 * O menor total do atributo de carga cujo limite alcança o peso, pela fórmula que o Mestre edita.
 * Nulo sem peso, sem fórmula, com fórmula que não se calcula ou que nunca chega lá.
 */
export function forcaQueCarrega(formula: string | null | undefined, peso: number): number | null {
  if (!formula?.trim() || peso <= 0) return null;
  for (let total = 0; total <= MAIOR_TOTAL; total++) {
    const conta = avaliarFormula(formula, { total });
    if (!conta.ok || conta.resultado === undefined) return null;
    if (conta.resultado >= peso) return total;
  }
  return null;
}

/** Vazia quando a força não se calcula */
export function fraseDeForca(atributo: { nome: string; formulaImpeto?: string | null } | null | undefined, peso: number): string {
  // Em centésimos: a soma de decimais não pode pedir um ponto a mais
  const total = forcaQueCarrega(atributo?.formulaImpeto, Math.round(peso * 100) / 100);
  return total === null ? '' : `Cabe em quem tem ${atributo!.nome} ${total}`;
}
