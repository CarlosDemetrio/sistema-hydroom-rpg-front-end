import { HabilidadeConfig, UpdateHabilidadeConfigDto } from '@core/models/habilidade-config.model';

/** Aviso fixo das sem nível, como o dono pediu */
const SEM_NIVEL = 'Sem nível: o Mestre entrega';

export interface GrupoDeNivel {
  nivel: number | null;
  titulo: string;
  habilidades: HabilidadeConfig[];
}

const porNivel = (a: HabilidadeConfig, b: HabilidadeConfig) =>
  (a.nivelMinimo ?? Infinity) - (b.nivelMinimo ?? Infinity) || a.ordemExibicao - b.ordemExibicao;

/** As que citam a classe, por nível; as de qualquer classe (lista vazia) só são contadas */
export function habilidadesDaClasse(todas: HabilidadeConfig[], classeId: number) {
  const proprias = todas.filter((h) => h.classeIds?.includes(classeId)).sort(porNivel);
  const grupos: GrupoDeNivel[] = [];
  for (const h of proprias) {
    const nivel = h.nivelMinimo || null;
    let grupo = grupos.at(-1);
    if (!grupo || grupo.nivel !== nivel) {
      grupo = { nivel, titulo: nivel ? `Nível ${nivel}` : SEM_NIVEL, habilidades: [] };
      grupos.push(grupo);
    }
    grupo.habilidades.push(h);
  }
  return { grupos, total: proprias.length, deTodas: todas.filter((h) => !h.classeIds?.length).length };
}

export function fraseDeTodas(quantas: number): string {
  if (!quantas) return '';
  return quantas === 1
    ? '1 habilidade vale para qualquer classe.'
    : `${quantas} habilidades valem para qualquer classe.`;
}

/** Custo de essência e começo do efeito, sem o nome */
export function resumoDe(h: HabilidadeConfig, comEssencia: boolean): string {
  const efeito = h.danoEfeito ?? '';
  return [
    comEssencia && h.custoEssencia ? `${h.custoEssencia} de essência` : '',
    efeito.length > 60 ? `${efeito.slice(0, 60)}...` : efeito,
  ].filter(Boolean).join(' · ');
}

/** Os nomes das outras classes que usam a habilidade; classe excluída não conta */
export function outrasClasses(h: HabilidadeConfig, classeId: number, nomes: ReadonlyMap<number, string>): string[] {
  return (h.classeIds ?? []).filter((id) => id !== classeId).flatMap((id) => nomes.get(id) ?? []);
}

export function juntarNomes(nomes: string[]): string {
  return nomes.length < 2 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
}

export const evoluemDe = (id: number, todas: HabilidadeConfig[]) => todas.filter((h) => h.evoluiDeId === id);

/** "Quebra evolui desta." ou vazio */
export function avisoDeEvolucao(id: number, todas: HabilidadeConfig[]): string {
  const nomes = evoluemDe(id, todas).map((h) => h.nome);
  if (!nomes.length) return '';
  return `${juntarNomes(nomes)} ${nomes.length === 1 ? 'evolui' : 'evoluem'} desta.`;
}

/** Por que este nível não pode: a evolução nunca fica antes da anterior */
export function nivelRecusado(h: HabilidadeConfig, nivel: number | null, todas: HabilidadeConfig[]): string | null {
  if (nivel === null) return null;
  const anterior = todas.find((o) => o.id === h.evoluiDeId);
  if (anterior?.nivelMinimo && nivel < anterior.nivelMinimo) {
    return `${h.nome} evolui de ${anterior.nome}, que chega no nível ${anterior.nivelMinimo}: não pode vir antes.`;
  }
  const seguinte = evoluemDe(h.id, todas).find((o) => o.nivelMinimo && o.nivelMinimo < nivel);
  return seguinte
    ? `${seguinte.nome} evolui desta e chega no nível ${seguinte.nivelMinimo}: o nível não pode passar desse.`
    : null;
}

/**
 * O PUT inteiro de uma habilidade já gravada, com a troca pedida. Custo ausente apagaria o custo;
 * 0 limpa nível e evolução.
 */
export function corpoDoPut(
  h: HabilidadeConfig,
  troca: { classeIds?: number[]; nivelMinimo?: number | null },
): UpdateHabilidadeConfigDto {
  const classeIds = troca.classeIds ?? h.classeIds ?? [];
  // Vazia é "qualquer classe": tirar a última classe nunca passa por aqui
  if (!classeIds.length) throw new Error('classeIds vazio daria a habilidade a todas as classes');
  const nivel = troca.nivelMinimo === undefined ? h.nivelMinimo : troca.nivelMinimo;
  return {
    nome: h.nome,
    descricao: h.descricao ?? '',
    danoEfeito: h.danoEfeito ?? '',
    custoEssencia: h.custoEssencia ?? null,
    ordemExibicao: h.ordemExibicao,
    tags: h.tags ?? [],
    ...(h.badalares?.length ? { badalares: h.badalares } : {}),
    classeIds,
    nivelMinimo: nivel ?? 0,
    evoluiDeId: h.evoluiDeId ?? 0,
  };
}
