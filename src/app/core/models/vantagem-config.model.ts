import { VantagemEfeito } from './vantagem-efeito.model';

export type TipoPreRequisito = 'VANTAGEM' | 'RACA' | 'CLASSE' | 'ATRIBUTO' | 'NIVEL' | 'APTIDAO' | 'RENASCIMENTO' | 'ASCENSAO' | 'BONUS';

/**
 * Pré-requisito polimórfico de uma vantagem.
 * Aligned with backend VantagemPreRequisitoResponse record (campos adicionados na Spec 023).
 */
export interface VantagemPreRequisito {
  id: number;
  vantagemId: number;
  tipo: TipoPreRequisito;
  // tipo VANTAGEM
  requisitoId?: number;
  requisitoNome?: string;
  nivelMinimo?: number;
  // tipo RACA
  racaId?: number;
  racaNome?: string;
  // tipo CLASSE
  classeId?: number;
  classeNome?: string;
  // tipo ATRIBUTO
  atributoId?: number;
  atributoNome?: string;
  atributoAbreviacao?: string;
  // tipo APTIDAO
  aptidaoId?: number;
  aptidaoNome?: string;
  // tipo BONUS
  bonusId?: number;
  bonusNome?: string;
  bonusSigla?: string;
  // tipo ATRIBUTO, APTIDAO, BONUS, NIVEL, RENASCIMENTO, ASCENSAO
  valorMinimo?: number;
}

/**
 * DTO para adicionar pré-requisito polimórfico.
 */
export interface AddPreRequisitoDto {
  tipo: TipoPreRequisito;
  requisitoId?: number;
  nivelMinimo?: number;
  racaId?: number;
  classeId?: number;
  atributoId?: number;
  aptidaoId?: number;
  bonusId?: number;
  valorMinimo?: number;
}

/**
 * Configuração de Vantagem.
 * Aligned with backend VantagemResponse record.
 */
export type TipoVantagem = 'VANTAGEM' | 'INSOLITUS' | 'DESVANTAGEM' | 'TITULO';

export interface VantagemConfig {
  id: number;
  jogoId: number;
  nome: string;
  sigla: string | null;
  descricao: string | null;
  categoriaVantagemId: number;
  categoriaNome: string;
  nivelMaximo: number;
  formulaCusto: string | null;
  descricaoEfeito: string | null;
  ordemExibicao: number;
  /** VANTAGEM custa pontos, INSOLITUS é dado pelo Mestre e DESVANTAGEM devolve pontos. */
  tipoVantagem?: TipoVantagem;
  /** Só DESVANTAGEM: o jogador escolhe na criação */
  permiteEscolhaJogador?: boolean;
  /** Só DESVANTAGEM: pontos de vantagem que devolve, por nível */
  pontosDevolvidos?: number;
  /** Fora da loja e da criação: chega por item ou pelo Mestre */
  soDeItem?: boolean;
  preRequisitos: VantagemPreRequisito[];
  efeitos: VantagemEfeito[];
  dataCriacao: string;
  dataUltimaAtualizacao: string;
}

export interface CreateVantagemDto {
  jogoId: number;
  nome: string;
  sigla?: string;
  descricao?: string;
  categoriaVantagemId: number;
  nivelMaximo: number;
  formulaCusto?: string;
  descricaoEfeito?: string;
  ordemExibicao?: number;
  tipoVantagem?: TipoVantagem;
  /** Só DESVANTAGEM: o jogador escolhe na criação */
  permiteEscolhaJogador?: boolean;
  /** Só DESVANTAGEM: pontos de vantagem que devolve, por nível */
  pontosDevolvidos?: number;
  soDeItem?: boolean;
}

export interface UpdateVantagemDto {
  nome?: string;
  sigla?: string;
  descricao?: string;
  categoriaVantagemId?: number;
  nivelMaximo?: number;
  formulaCusto?: string;
  descricaoEfeito?: string;
  ordemExibicao?: number;
  tipoVantagem?: TipoVantagem;
  /** Só DESVANTAGEM: o jogador escolhe na criação */
  permiteEscolhaJogador?: boolean;
  /** Só DESVANTAGEM: pontos de vantagem que devolve, por nível */
  pontosDevolvidos?: number;
  soDeItem?: boolean;
}
