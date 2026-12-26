/** Um atributo do modelo: o valor no nível 1 e o que soma a cada nível */
export interface CompanheiroModeloAtributo {
  atributoId: number;
  atributoNome: string;
  atributoAbreviacao: string;
  valorBase: number;
  porNivel: number;
}

/**
 * Modelo de companheiro ("Lobo"), cadastrado uma vez pelo Mestre.
 * Endpoint: /api/v1/configuracoes/companheiro-modelos?jogoId={jogoId}
 */
export interface CompanheiroModeloConfig {
  id: number;
  jogoId: number;
  nome: string;
  descricao: string | null;
  ordemExibicao: number;
  valoresAtributo: CompanheiroModeloAtributo[];
  dataCriacao?: string;
  dataUltimaAtualizacao?: string;
}

export interface UpdateCompanheiroModeloDto {
  nome: string;
  descricao: string;
  ordemExibicao: number;
  /** No PUT substitui a lista inteira: vão todos */
  valoresAtributo: { atributoId: number; valorBase: number; porNivel: number }[];
}

export interface CreateCompanheiroModeloDto extends UpdateCompanheiroModeloDto {
  jogoId: number;
}
