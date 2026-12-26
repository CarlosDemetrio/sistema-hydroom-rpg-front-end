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

/** Cena separada do grupo; um personagem ou NPC está em no máximo uma */
export interface CenaDoJogo {
  id: number;
  nome: string;
  fichaIds: number[];
}

export interface Cenas {
  cenas: CenaDoJogo[];
}

export interface GrupoNpcDto {
  nome: string;
  cor: string;
  fichaIds: number[];
}
