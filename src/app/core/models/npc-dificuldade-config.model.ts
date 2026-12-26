/**
 * Valor de atributo definido por um nível de dificuldade de NPC.
 * Alinhado com backend NpcDificuldadeAtributoResponse.
 */
export interface NpcDificuldadeAtributo {
  atributoId: number;
  atributoNome: string;
  atributoAbreviacao: string;
  valorBase: number;
}

export type FocoNpc = 'FISICO' | 'MAGICO';

export function textoDoPercentual({ percentual }: { percentual?: number | null }): string | null {
  if (percentual == null) return null;
  return percentual > 0 ? `${percentual}% da tabela` : 'Valores fixos';
}

/**
 * Configuração de nível de dificuldade para NPCs.
 * Alinhado com backend NpcDificuldadeConfigResponse.
 *
 * Endpoint: GET /api/v1/configuracoes/npc-dificuldades?jogoId={jogoId}
 */
export interface NpcDificuldadeConfig {
  id: number;
  jogoId: number;
  nome: string;
  descricao: string | null;
  foco: FocoNpc;
  ordemExibicao: number;
  valoresAtributo: NpcDificuldadeAtributo[];
  /** 0: valores fixos; 10 a 1000: segue a tabela por nível. Ausente no servidor antigo */
  percentual?: number | null;
  dataCriacao?: string;
  dataUltimaAtualizacao?: string;
}

export interface UpdateNpcDificuldadeDto {
  nome: string;
  descricao: string;
  foco: FocoNpc;
  ordemExibicao: number;
  /** No PUT substitui a lista inteira: vão todos */
  valoresAtributo: { atributoId: number; valorBase: number }[];
  percentual?: number;
}

export interface CreateNpcDificuldadeDto extends UpdateNpcDificuldadeDto {
  jogoId: number;
}
