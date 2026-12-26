/**
 * Tipo de anotação em uma ficha.
 * Alinhado com backend TipoAnotacao enum.
 *
 * JOGADOR → anotação pessoal do jogador
 * MESTRE  → anotação do Mestre (pode ser marcada como visível para o jogador)
 */
export type TipoAnotacao = 'JOGADOR' | 'MESTRE';

/**
 * Anotação de ficha de personagem.
 * Alinhado com backend AnotacaoResponse record.
 *
 * Regras de visibilidade:
 * - Mestre vê todas as anotações da ficha.
 * - Jogador vê apenas as próprias e as do Mestre com visivelParaJogador=true.
 * - visivelParaTodos: qualquer usuário com permissão de edição pode marcar.
 * - pastaPaiId: null = anotação na raiz (sem pasta).
 */
export interface Anotacao {
  id: number;
  fichaId: number;
  autorId: number;
  autorNome: string;
  titulo: string;
  conteudo: string;
  tipoAnotacao: TipoAnotacao;
  visivelParaJogador: boolean;
  visivelParaTodos: boolean;
  pastaPaiId: number | null;
  dataCriacao: string;
  dataUltimaAtualizacao: string;
}

/**
 * DTO para criação de anotação.
 * Alinhado com backend CriarAnotacaoRequest record.
 */
export interface CriarAnotacaoDto {
  titulo: string;
  conteudo: string;
  tipoAnotacao: TipoAnotacao;
  visivelParaJogador?: boolean;
  visivelParaTodos?: boolean;
  /** Pasta onde a anotação nasce; ausente = raiz. */
  pastaPaiId?: number;
}

/**
 * DTO para atualização parcial de anotação.
 * Alinhado com backend AtualizarAnotacaoRequest record.
 *
 * tipoAnotacao é imutável — não incluso no DTO de atualização.
 * pastaPaiId null = mover anotação para a raiz (sem pasta).
 */
export interface AtualizarAnotacaoDto {
  titulo?: string;
  conteudo?: string;
  visivelParaJogador?: boolean;
  visivelParaTodos?: boolean;
  pastaPaiId?: number | null;
}

export type TipoDaBusca = 'TODOS' | 'NPC' | 'PERSONAGEM' | 'COMPANHEIRO';

/** Um achado de GET /jogos/{id}/anotacoes/busca */
export interface AnotacaoAchada {
  fichaId: number;
  fichaNome: string;
  tipoFicha: Exclude<TipoDaBusca, 'TODOS'>;
  /** Nulo quando o achado é a descrição da ficha */
  anotacaoId: number | null;
  titulo: string;
  trecho: string;
  pasta: string | null;
  atualizadaEm: string | null;
}

export interface BuscaDeAnotacoes {
  total: number;
  resultados: AnotacaoAchada[];
}
