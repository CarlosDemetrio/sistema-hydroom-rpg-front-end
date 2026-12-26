/** O que se rola no nível, pela mesma regra do servidor */
export function textoDoDado(sequencia: { numeroFaces: number }[], nivel: number, reinicia: boolean): string {
  const tamanho = sequencia.length;
  if (!tamanho) return '';
  const n = nivel - 1;
  const voltas = reinicia ? Math.floor(n / tamanho) : 0;
  const resto = `1D${sequencia[reinicia ? n % tamanho : Math.min(n, tamanho - 1)].numeroFaces}`;
  return voltas ? `${voltas}D${sequencia[tamanho - 1].numeroFaces} + ${resto}` : resto;
}

/** A sequência de dados do efeito: a própria ("3,4,5") ou a dos dados do jogo, na ordem deles */
export function sequenciaDoDado(
  efeito: { dadoFaces?: string | null },
  doJogo: { numeroFaces: number; ordemExibicao?: number }[] | undefined,
): { numeroFaces: number }[] {
  const proprias = (efeito.dadoFaces ?? '').split(',').map(Number).filter((f) => f > 0);
  return proprias.length
    ? proprias.map((numeroFaces) => ({ numeroFaces }))
    : [...(doJogo ?? [])].sort((a, b) => (a.ordemExibicao ?? 0) - (b.ordemExibicao ?? 0));
}
