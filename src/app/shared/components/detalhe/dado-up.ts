/** O que se rola no nível, pela mesma regra do servidor */
export function textoDoDado(sequencia: { numeroFaces: number }[], nivel: number, reinicia: boolean): string {
  const tamanho = sequencia.length;
  if (!tamanho) return '';
  const n = nivel - 1;
  const voltas = reinicia ? Math.floor(n / tamanho) : 0;
  const resto = `1D${sequencia[reinicia ? n % tamanho : Math.min(n, tamanho - 1)].numeroFaces}`;
  return voltas ? `${voltas}D${sequencia[tamanho - 1].numeroFaces} + ${resto}` : resto;
}
