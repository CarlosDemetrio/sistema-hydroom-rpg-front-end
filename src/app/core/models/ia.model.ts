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

export interface EstadoIa {
  ligada: boolean;
  /** O que o Mestre cola na IA dele. */
  enderecoMcp: string;
}
