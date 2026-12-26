/**
 * Habilidade de Configuração do Jogo.
 * Alinhado com backend HabilidadeConfigResponse record.
 *
 * Diferença crítica: MESTRE e JOGADOR têm as mesmas permissões (GET, POST, PUT, DELETE).
 * Endpoint: /api/jogos/{jogoId}/config/habilidades
 */
export interface HabilidadeConfig {
  id: number;
  jogoId: number;
  nome: string;
  descricao: string | null;
  danoEfeito: string | null;
  /** 0 a 999; nulo não gasta. Opcional em respostas guardadas de antes */
  custoEssencia?: number | null;
  ordemExibicao: number;
  tags?: string[];
  /** Nomes dos Badalares usados para montar */
  badalares?: string[];
  /** Vazio: qualquer classe. Os três: servidor antigo não manda */
  classeIds?: number[];
  /** Nulo: fora da progressão */
  nivelMinimo?: number | null;
  evoluiDeId?: number | null;
  dataCriacao: string;
  dataUltimaAtualizacao: string;
}

export interface CreateHabilidadeConfigDto {
  nome: string;
  descricao?: string | null;
  danoEfeito?: string | null;
  /** Ausente ou nulo APAGA o custo no servidor: mandar sempre */
  custoEssencia?: number | null;
  ordemExibicao: number;
  /** Ausente mantém; [] limpa */
  tags?: string[];
  badalares?: string[];
  classeIds?: number[];
  /** No PUT: ausente mantém; 0 e [] limpam */
  nivelMinimo?: number | null;
  evoluiDeId?: number | null;
}

export interface UpdateHabilidadeConfigDto {
  nome?: string;
  descricao?: string | null;
  danoEfeito?: string | null;
  /** Ausente ou nulo APAGA o custo no servidor: mandar sempre */
  custoEssencia?: number | null;
  ordemExibicao?: number;
  tags?: string[];
  badalares?: string[];
  classeIds?: number[];
  /** No PUT: ausente mantém; 0 e [] limpam */
  nivelMinimo?: number | null;
  evoluiDeId?: number | null;
}

/** Quantas habilidades prontas uma classe do jogo ainda não tem */
export interface HabilidadesProntas {
  classeId: number;
  classe: string;
  total: number;
  faltam: number;
}
