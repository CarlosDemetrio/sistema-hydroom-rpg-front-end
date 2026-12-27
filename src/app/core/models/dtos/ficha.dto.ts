/**
 * DTO para criar uma ficha de jogador.
 * Alinhado com backend CreateFichaRequest.
 */
export interface CreateFichaDto {
  jogoId: number;
  nome: string;
  jogadorId?: number | null;
  racaId?: number | null;
  classeId?: number | null;
  generoId?: number | null;
  indoleId?: number | null;
  presencaId?: number | null;
  isNpc?: boolean;
}

/**
 * DTO para criar um NPC.
 * Alinhado com backend NpcCreateRequest.
 */
export interface NpcCreateDto {
  jogoId: number;
  nome: string;
  racaId?: number | null;
  classeId?: number | null;
  generoId?: number | null;
  indoleId?: number | null;
  presencaId?: number | null;
  descricao?: string;
  visivelGlobalmente?: boolean;
  tags?: string[];
  semLimiteDePontos?: boolean;
}

/**
 * DTO para atualizar uma ficha.
 * Alinhado com backend UpdateFichaRequest.
 */
export interface UpdateFichaDto {
  nome?: string;
  racaId?: number | null;
  classeId?: number | null;
  generoId?: number | null;
  indoleId?: number | null;
  presencaId?: number | null;
  xp?: number;
  renascimentos?: number;
  descricao?: string | null;
  /** Só em companheiro */
  tipoCompanheiro?: string;
  /** Só o Mestre, e só em NPC e companheiro */
  semLimiteDePontos?: boolean;
}

export interface CriarCompanheiroDto {
  nome: string;
  /** Com `modeloId`, só vai quando difere do nome do modelo */
  tipo?: string;
  modeloId?: number;
  descricao?: string;
  atributos?: { atributoConfigId: number; base: number }[];
}

/**
 * DTO para duplicar uma ficha.
 * Alinhado com backend DuplicarFichaRequest.
 */
export interface DuplicarFichaDto {
  novoNome: string;
  manterJogador: boolean;
}
