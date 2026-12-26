export type SituacaoProposta = 'PENDENTE' | 'APLICADA' | 'RECUSADA' | 'DESFEITA' | 'EXPIRADA' | 'FALHOU';

/** Um cadastro como estava ou como fica; dados nulos no lado em que ele não existe. */
export interface RegistroProposta {
  tipo: string;
  nome: string;
  dados: Record<string, unknown> | null;
}

/** Espelha PropostaIaResponse. `antes` e `depois` têm o mesmo tamanho e a mesma ordem. */
export interface PropostaIa {
  id: number;
  jogoId: number;
  jogoNome: string;
  origemNome: string;
  status: SituacaoProposta;
  /** O que a IA disse: texto dela, nunca HTML. */
  resumo: string | null;
  antes: RegistroProposta[];
  depois: RegistroProposta[];
  exclusoes: { tipo: string; nome: string }[];
  /** O que não terá volta. Servidor anterior ao BE-69 não manda. */
  avisos?: string[];
  fichasAfetadas: number;
  pessoasConectadas: number;
  desfazDe: number | null;
  pedidaPor: string;
  aplicadaPor: string | null;
  dataCriacao: string;
  aplicadaEm: string | null;
  expiraEm: string;
}

/** Linha do histórico. */
export interface PropostaIaResumo {
  id: number;
  origemNome: string;
  status: SituacaoProposta;
  resumo: string | null;
  fichasAfetadas: number;
  desfazDe: number | null;
  /** Só na última aplicada do jogo. */
  podeDesfazer: boolean;
  pedidaPor: string;
  aplicadaPor: string | null;
  dataCriacao: string;
  aplicadaEm: string | null;
  expiraEm: string;
}

export interface PaginaDePropostas {
  content: PropostaIaResumo[];
  totalElements: number;
}
