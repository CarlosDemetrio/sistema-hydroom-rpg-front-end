/** O efeito especial não é um campo: é um parágrafo da descrição do item. */
export interface EfeitoEspecial {
  nome: string;
  frase: string;
  contrapartida: string | null;
}

const ESPECIAL = /(?:^|\n\n)Efeito especial · ([^:\n]{1,40}): ([^\n]+)(?:\n\nContrapartida: ([^\n]+))?/;

/** Separa o efeito especial do resto da descrição; sem ele, o texto volta igual. */
export function separarEfeitoEspecial(descricao: string | null | undefined): { texto: string; especial: EfeitoEspecial | null } {
  const texto = descricao ?? '';
  const m = ESPECIAL.exec(texto);
  if (!m) return { texto, especial: null };
  return {
    texto: (texto.slice(0, m.index) + texto.slice(m.index + m[0].length)).trim(),
    especial: { nome: m[1], frase: m[2], contrapartida: m[3] ?? null },
  };
}
