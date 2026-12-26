/** Só quem está em cena, por nome. `dePe`: ficha ativa com vida acima de zero */
export interface NpcEmCena {
  fichaId: number;
  nome: string;
  vidaAtual: number;
  vidaTotal: number;
  dePe: boolean;
}

export interface GrupoNpc {
  id: number;
  nome: string;
  cor: string;
  emCena: boolean;
  fichaIds: number[];
}

/** Toda rota da cena devolve a cena inteira */
export interface Cena {
  npcs: NpcEmCena[];
  grupos: GrupoNpc[];
}

export interface GrupoNpcDto {
  nome: string;
  cor: string;
  fichaIds: number[];
}
