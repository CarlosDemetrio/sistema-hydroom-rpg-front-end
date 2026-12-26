import { HabilidadeConfig } from '@core/models/habilidade-config.model';

const antes = (a: HabilidadeConfig, b: HabilidadeConfig) =>
  (a.nivelMinimo ?? Infinity) - (b.nivelMinimo ?? Infinity) || a.ordemExibicao - b.ordemExibicao;

/** Os degraus de uma habilidade, do primeiro ao último, seguindo `evoluiDeId` */
export function escadaDe(id: number, todas: HabilidadeConfig[]): HabilidadeConfig[] {
  const porId = new Map(todas.map((h) => [h.id, h]));
  const atual = porId.get(id);
  if (!atual) return [];
  const vistos = new Set([id]);
  const escada = [atual];
  for (let h = porId.get(atual.evoluiDeId ?? 0); h && !vistos.has(h.id); h = porId.get(h.evoluiDeId ?? 0)) {
    vistos.add(h.id);
    escada.unshift(h);
  }
  const depoisDe = (anterior: number) =>
    todas.filter((h) => h.evoluiDeId === anterior && !vistos.has(h.id)).sort(antes)[0];
  for (let h = depoisDe(id); h; h = depoisDe(h.id)) {
    vistos.add(h.id);
    escada.push(h);
  }
  return escada;
}

/** "Guerreiro", "Guerreiro e mais 2" ou vazio (qualquer classe) */
export function classesDe(ids: number[] | undefined, nomes: ReadonlyMap<number, string>): string {
  const [primeira, ...outras] = (ids ?? []).map((id) => nomes.get(id) ?? 'Classe excluída');
  if (!primeira) return '';
  return outras.length ? `${primeira} e mais ${outras.length}` : primeira;
}
