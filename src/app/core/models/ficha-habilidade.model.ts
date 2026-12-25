/** Habilidade de um personagem: do cadastro do jogo ou só dele (`propria`). */
export interface FichaHabilidade {
  id: number;
  habilidadeConfigId: number | null;
  propria: boolean;
  nome: string;
  danoEfeito: string | null;
  descricao: string | null;
  custoEssencia: number | null;
}

/** Os quatro campos da habilidade própria; o PUT troca todos */
export interface HabilidadePropriaDto {
  nome: string;
  danoEfeito: string | null;
  descricao: string | null;
  custoEssencia: number | null;
}

export type CriarFichaHabilidadeDto = { habilidadeConfigId: number } | HabilidadePropriaDto;
