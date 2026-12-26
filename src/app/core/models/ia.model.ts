export type NivelConexaoIa = 'LEITURA' | 'PROPOR';

/** Espelha ConexaoIaResponse. Da chave, só os quatro últimos caracteres. */
export interface ConexaoIa {
  id: number;
  nome: string;
  jogoId: number;
  jogoNome: string;
  nivel: NivelConexaoIa;
  tipo: 'CHAVE' | 'OAUTH';
  final4: string | null;
  expiraEm: string;
  ultimoUso: string | null;
  dataCriacao: string;
}

export interface CriarChaveIa {
  nome: string;
  nivel: NivelConexaoIa;
  dias: 30 | 90 | 180;
}

/** A única resposta que traz a chave: não guardar em lugar nenhum. */
export interface ChaveIa {
  conexao: ConexaoIa;
  chave: string;
}

/** O pedido de uma IA para se conectar pelo login. O nome é o que ela informou; o retorno é o que será usado. */
export interface PedidoAutorizacaoIa {
  nome: string;
  retorno: string;
  /** O retorno é um programa neste computador. */
  local: boolean;
  escopos: string[];
  /** Só os jogos em que a pessoa é Mestre. */
  jogos: { id: number; nome: string }[];
}

export interface EscolhaAutorizacaoIa {
  state: string;
  jogoId: number;
  nivel: NivelConexaoIa;
}

export interface EstadoIa {
  ligada: boolean;
  /** O que o Mestre cola na IA dele. */
  enderecoMcp: string;
}
