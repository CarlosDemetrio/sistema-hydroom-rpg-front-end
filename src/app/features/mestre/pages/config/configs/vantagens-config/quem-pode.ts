import { AddPreRequisitoDto, VantagemPreRequisito } from '@core/models/vantagem-config.model';

/** "Elfo, Anão ou Orc" */
function alternativas(nomes: string[]): string {
  if (nomes.length < 2) return nomes[0] ?? '';
  return `${nomes.slice(0, -1).join(', ')} ou ${nomes.at(-1)}`;
}

/** Dentro do tipo vale OU; entre raça e classe vale E (mesma regra do servidor). */
export function fraseQuemPode(racas: string[], classes: string[]): string {
  if (!racas.length && !classes.length) return 'Todos podem ter.';
  if (racas.length && classes.length) {
    return `Só ${alternativas(racas)} que também seja ${alternativas(classes)}.`;
  }
  return `Só ${alternativas(racas.length ? racas : classes)}.`;
}

/** Etiqueta da lista: "Elfo + Mago". Vazio quando todos podem. */
export function rotuloQuemPode(racas: string[], classes: string[]): string {
  return [alternativas(racas), alternativas(classes)].filter(Boolean).join(' + ');
}

export interface MudancasQuemPode {
  adicionar: AddPreRequisitoDto[];
  remover: number[];
}

export function mudancasQuemPode(
  atuais: VantagemPreRequisito[],
  racaIds: number[],
  classeIds: number[],
): MudancasQuemPode {
  const salvos = atuais.filter((p) => p.tipo === 'RACA' || p.tipo === 'CLASSE');
  const temRaca = new Set(salvos.map((p) => p.racaId));
  const temClasse = new Set(salvos.map((p) => p.classeId));

  return {
    adicionar: [
      ...racaIds.filter((id) => !temRaca.has(id)).map((racaId) => ({ tipo: 'RACA' as const, racaId })),
      ...classeIds
        .filter((id) => !temClasse.has(id))
        .map((classeId) => ({ tipo: 'CLASSE' as const, classeId })),
    ],
    remover: salvos
      .filter((p) =>
        p.tipo === 'RACA' ? !racaIds.includes(p.racaId!) : !classeIds.includes(p.classeId!),
      )
      .map((p) => p.id),
  };
}
