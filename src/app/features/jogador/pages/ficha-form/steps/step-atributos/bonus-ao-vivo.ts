import { baseDoBonus } from '@core/calculo/calculo-ficha';

/** A sigla aparece na fórmula como palavra inteira: INT não casa com INTU */
export function alimenta(formula: string | null | undefined, sigla: string): boolean {
  return ((formula?.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []) as string[]).includes(sigla);
}

export const juntar = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');

/** O primeiro atributo em que um único ponto faz um bônus subir */
export function faltaUmPara(
  atributos: { sigla: string; nome: string; total: number }[],
  bonus: { nome: string; formula: string | null | undefined }[],
  nivel: number,
): { atributo: string; bonus: string } | null {
  const valores = { ...Object.fromEntries(atributos.map((a) => [a.sigla, a.total])), nivel };
  for (const a of atributos) {
    const depois = { ...valores, [a.sigla]: a.total + 1 };
    const sobe = bonus.find(
      (b) => alimenta(b.formula, a.sigla) && baseDoBonus(b.formula, depois) > baseDoBonus(b.formula, valores),
    );
    if (sobe) return { atributo: a.nome, bonus: sobe.nome };
  }
  return null;
}
