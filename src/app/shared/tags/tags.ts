import { comparavel } from '@core/calculo/aparencia';

/** Limites do servidor, com as mesmas mensagens. */
export const MAXIMO_DE_TAGS = 20;
export const MAXIMO_DE_CARACTERES = 40;

export interface ComTags {
  tags?: string[] | null;
}

/** A regra do servidor: espaços juntados, repetida (sem caixa nem acento) fica a primeira. */
export function limparTags(lista: readonly string[]): { tags: string[]; erro: string } {
  const limpas = new Map<string, string>();
  let erro = '';
  for (const tag of lista) {
    const limpa = tag.replace(/\s+/g, ' ').trim();
    if (!limpa || limpas.has(comparavel(limpa))) continue;
    if (limpa.length > MAXIMO_DE_CARACTERES) erro = `Cada tag pode ter no máximo ${MAXIMO_DE_CARACTERES} caracteres.`;
    else if (limpas.size >= MAXIMO_DE_TAGS) erro = `Use no máximo ${MAXIMO_DE_TAGS} tags.`;
    else limpas.set(comparavel(limpa), limpa);
  }
  return { tags: [...limpas.values()], erro };
}

/** As tags já usadas, sem repetir: das mais usadas para as menos e depois por nome. */
export function tagsUsadas(registros: readonly ComTags[]): string[] {
  const usos = new Map<string, { tag: string; vezes: number }>();
  for (const tag of registros.flatMap((r) => r.tags ?? [])) {
    const chave = comparavel(tag);
    const uso = usos.get(chave) ?? { tag, vezes: 0 };
    usos.set(chave, { ...uso, vezes: uso.vezes + 1 });
  }
  return [...usos.values()]
    .sort((a, b) => b.vezes - a.vezes || a.tag.localeCompare(b.tag, 'pt-BR'))
    .map((u) => u.tag);
}

export function temTodas(registro: ComTags, tags: readonly string[]): boolean {
  const dele = new Set((registro.tags ?? []).map(comparavel));
  return tags.every((t) => dele.has(comparavel(t)));
}

export function achaPorTag(registro: ComTags, busca: string): boolean {
  const procurado = comparavel(busca);
  return (registro.tags ?? []).some((t) => comparavel(t).includes(procurado));
}

/** Como a tela mostra: texto de apoio, sem etiqueta. */
export const textoDasTags = (tags: readonly string[] | null | undefined) => tags?.join(' · ') ?? '';
