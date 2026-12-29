import type { Mao } from './sorteio';

const CADEIA = /(?<![\p{L}\d])(\d{0,2})d(\d{1,4})(?:\s*[+−-]\s*(?:\d{0,2}d\d{1,4}|\d{1,3}(?!\d|\s*(?:de|em)\s)))*(?![\p{L}\d])/giu;

/** A mão que o texto pede, ou nulo se não dá para montar com certeza. */
export function lerDado(texto: string | null | undefined): Mao | null {
  const t = (texto ?? '').trim();
  const achados = [...t.matchAll(CADEIA)];
  if (achados.length !== 1) return null;
  const [trecho] = achados[0];
  const antes = t.slice(0, achados[0].index);
  const depois = t.slice(achados[0].index! + trecho.length);
  if (/\barma\b/i.test(t) || /\bou\b/i.test(t) || /\bpor (?!rodada|turno)/i.test(t)) return null;
  if (/[\p{L}\d)]\s*[+−*/×-]\s*$/u.test(antes)) return null;
  if (/^\s*[+−*/×-]/.test(depois) || /[+*/×]\s*\p{L}/u.test(t)) return null;

  const grupos = new Map<number, number>();
  let soma = 0;
  for (const m of trecho.matchAll(/([+−-]?)\s*(?:(\d*)d(\d+)|(\d+))/giu)) {
    const menos = m[1] === '−' || m[1] === '-';
    if (m[3]) {
      if (menos) return null;
      grupos.set(+m[3], (grupos.get(+m[3]) ?? 0) + +(m[2] || 1));
    } else soma += menos ? -m[4] : +m[4];
  }
  const total = [...grupos.values()].reduce((a, b) => a + b, 0);
  if (!total || total > 30 || Math.abs(soma) > 999) return null;
  if ([...grupos].some(([faces, quantos]) => faces < 2 || faces > 1000 || quantos < 1)) return null;
  return {
    grupos: [...grupos].map(([faces, quantos]) => ({ faces, quantos })).sort((a, b) => a.faces - b.faces),
    soma,
    vale: 'todos',
  };
}

/** "1d3 + 1d10 − 1", como a tela Dados escreve */
export function textoDoDado({ grupos, soma }: Mao): string {
  const dados = grupos.map((g) => `${g.quantos}d${g.faces}`).join(' + ');
  return soma ? `${dados} ${soma < 0 ? '−' : '+'} ${Math.abs(soma)}` : dados;
}
