import { compilarFormula, executar } from '@shared/components/formula-editor/formula-parser';

/** O resultado da fórmula em cada nível, de 1 até `ate`; `null` se algum não fecha aqui */
export function valoresDaFormula(formula: string, ate: number): number[] | null {
  const compilada = compilarFormula(formula, ['nivel', 'nivel_vantagem']);
  const contas = Array.from({ length: ate }, (_, i) =>
    executar(compilada, { nivel: i + 1, nivel_vantagem: i + 1 }, true),
  );
  return contas.every((c) => c.ok) ? contas.map((c) => c.resultado as number) : null;
}

export interface CustoDoNivel { nivel: number; paga: number; total: number; }

/** De vantagem comum: cada nível custa no mínimo 1, como no servidor */
export function custosPorNivel(
  formula: string | null | undefined,
  nivelMaximo: number,
  porNivel: boolean,
): CustoDoNivel[] | null {
  if (!formula?.trim()) return null;
  const valores = valoresDaFormula(formula, nivelMaximo);
  if (!valores) return null;
  let soma = 0;
  return valores.map((valor, i) => {
    const paga = Math.max(1, porNivel ? valor : valor - soma);
    soma += paga;
    return { nivel: i + 1, paga, total: soma };
  });
}
