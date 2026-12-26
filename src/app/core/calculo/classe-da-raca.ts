import { ClassePersonagem, Raca } from '@core/models/config.models';

/** A raça aceita a classe e a classe aceita a raça. Lista vazia aceita todas. */
export function classeServe(classe: ClassePersonagem, raca: Raca | null | undefined): boolean {
  if (!raca) return true;
  const daRaca = raca.classesPermitidas ?? [];
  const daClasse = classe.racaIds ?? [];
  return (!daRaca.length || daRaca.some((c) => c.classeId === classe.id))
    && (!daClasse.length || daClasse.includes(raca.id));
}

/** As que a pessoa pode escolher: só da raça primeiro. A insólita é do Mestre; a que a ficha já tem fica. */
export function classesParaEscolher(
  classes: ClassePersonagem[], raca: Raca | null | undefined, mestre: boolean, atualId: number | null,
): ClassePersonagem[] {
  const servem = classes.filter((c) => classeServe(c, raca) && (mestre || !c.insolita || c.id === atualId));
  return [...servem.filter((c) => c.racaIds?.length), ...servem.filter((c) => !c.racaIds?.length)];
}
