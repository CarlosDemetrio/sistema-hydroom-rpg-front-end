import { CategoriaItem } from './tipo-item-config.model';
import { ImagemCadastro } from './imagem-cadastro.model';
import type { PedidoDadiva } from '@shared/components/campos-dadiva/dadiva';

/**
 * Tipos de efeito de item — alinhado com backend TipoItemEfeito enum.
 */
export type TipoItemEfeito =
  | 'BONUS_ATRIBUTO'
  | 'BONUS_APTIDAO'
  | 'BONUS_DERIVADO'
  | 'BONUS_VIDA'
  | 'BONUS_ESSENCIA'
  | 'BONUS_CARGA'
  | 'FORMULA_CUSTOMIZADA'
  | 'EFEITO_DADO'
  | 'DA_VANTAGEM'
  | 'DA_CONDICAO'
  | 'DA_HABILIDADE';

export type TipoRequisito =
  | 'NIVEL'
  | 'ATRIBUTO'
  | 'BONUS'
  | 'APTIDAO'
  | 'VANTAGEM'
  | 'CLASSE'
  | 'RACA';

export const TIPO_EFEITO_LABELS: Record<TipoItemEfeito, string> = {
  BONUS_ATRIBUTO: 'Bônus em Atributo',
  BONUS_APTIDAO: 'Bônus em Aptidão',
  BONUS_DERIVADO: 'Bônus em Bônus Derivado',
  BONUS_VIDA: 'Bônus de Vida',
  BONUS_ESSENCIA: 'Bônus de Essência',
  BONUS_CARGA: 'Carga máxima (kg)',
  FORMULA_CUSTOMIZADA: 'Fórmula Customizada',
  EFEITO_DADO: 'Dado próprio do item',
  DA_VANTAGEM: 'Dá vantagem',
  DA_CONDICAO: 'Dá condição',
  DA_HABILIDADE: 'Dá habilidade',
};

export const TIPO_REQUISITO_LABELS: Record<TipoRequisito, string> = {
  NIVEL: 'Nível Mínimo',
  ATRIBUTO: 'Atributo Mínimo',
  BONUS: 'Bônus Mínimo',
  APTIDAO: 'Aptidão Mínima',
  VANTAGEM: 'Possui Vantagem',
  CLASSE: 'Classe Específica',
  RACA: 'Raça Específica',
};

/**
 * Efeito de item.
 * Alinhado com backend ItemEfeitoResponse record.
 */
export interface ItemEfeitoResponse extends PedidoDadiva {
  id: number;
  tipoEfeito: TipoItemEfeito;
  atributoAlvoId?: number | null;
  aptidaoAlvoId?: number | null;
  bonusAlvoId?: number | null;
  valorFixo?: number | null;
  formula?: string | null;
  descricaoEfeito?: string | null;
  /** FORMULA_CUSTOMIZADA que soma em Vida ou Essência, sem cadastro de alvo */
  alvoFormula?: 'VIDA' | 'ESSENCIA' | null;
  dadoNome?: string | null;
  dadoFaces?: number | null;
  dadoQuantidade?: number | null;
  /** Efeito antigo que ficou fora da conta, e por quê */
  problema?: string | null;
  vantagemAlvoNome?: string | null;
  condicaoAlvoNome?: string | null;
  habilidadeAlvoNome?: string | null;
}

/**
 * DTO para criação/atualização de efeito de item.
 * Alinhado com backend ItemEfeitoRequest record.
 */
export interface ItemEfeitoRequest extends PedidoDadiva {
  tipoEfeito: TipoItemEfeito;
  atributoAlvoId?: number | null;
  aptidaoAlvoId?: number | null;
  bonusAlvoId?: number | null;
  valorFixo?: number | null;
  formula?: string | null;
  descricaoEfeito?: string | null;
  /** FORMULA_CUSTOMIZADA que soma em Vida ou Essência, sem cadastro de alvo */
  alvoFormula?: 'VIDA' | 'ESSENCIA' | null;
  dadoNome?: string | null;
  dadoFaces?: number | null;
  dadoQuantidade?: number | null;
}

/**
 * Requisito de item.
 * Alinhado com backend ItemRequisitoResponse record.
 */
export interface ItemRequisitoResponse {
  id: number;
  tipo: TipoRequisito;
  alvo?: string | null;
  valorMinimo?: number | null;
}

/**
 * DTO para criação de requisito de item.
 */
export interface ItemRequisitoRequest {
  tipo: TipoRequisito;
  alvo?: string | null;
  valorMinimo?: number | null;
}

/**
 * ItemConfig resumido — usado em listagens paginadas.
 * Alinhado com backend ItemConfigResumoResponse record.
 */
export interface ItemConfigResumo {
  tags?: string[];
  id: number;
  jogoId: number;
  nome: string;
  raridadeId: number;
  raridadeNome: string;
  raridadeCor: string;
  tipoId: number;
  tipoNome: string;
  categoria: CategoriaItem;
  peso: number;
  valor?: number | null;
  nivelMinimo: number;
  propriedades?: string | null;
  ordemExibicao: number;
  descricao?: string | null;
  imagem?: ImagemCadastro | null;
  /** "autor/nome" do desenho do item */
  icone?: string | null;
  /** O que ele dá é só do Mestre entregar; ausente vale falso */
  soOMestreEntrega?: boolean;
}

/**
 * ItemConfig completo — usado na tela de detalhe/edição.
 * Alinhado com backend ItemConfigResponse record.
 */
export interface ItemConfigResponse {
  tags?: string[];
  id: number;
  jogoId: number;
  nome: string;
  raridadeId: number;
  raridadeNome: string;
  raridadeCor: string;
  tipoId: number;
  tipoNome: string;
  categoria: CategoriaItem;
  peso: number;
  valor?: number | null;
  duracaoPadrao?: number | null;
  nivelMinimo: number;
  propriedades?: string | null;
  descricao?: string | null;
  ordemExibicao: number;
  efeitos: ItemEfeitoResponse[];
  requisitos: ItemRequisitoResponse[];
  dataCriacao: string;
  dataUltimaAtualizacao: string;
  imagem?: ImagemCadastro | null;
  icone?: string | null;
  /** O que ele dá é só do Mestre entregar; ausente vale falso */
  soOMestreEntrega?: boolean;
}

/**
 * DTO para criação de ItemConfig.
 * Alinhado com backend ItemConfigRequest record.
 */
export interface CreateItemConfigDto {
  tags?: string[];
  jogoId: number;
  nome: string;
  raridadeId: number;
  tipoId: number;
  peso: number;
  valor?: number | null;
  duracaoPadrao?: number | null;
  nivelMinimo: number;
  propriedades?: string | null;
  descricao?: string | null;
  ordemExibicao: number;
  /** Gravados junto com o item, na mesma transação */
  efeitos?: ItemEfeitoRequest[];
  requisitos?: ItemRequisitoRequest[];
}

/**
 * DTO para atualização de ItemConfig.
 * Alinhado com backend ItemConfigUpdateRequest record.
 */
export interface UpdateItemConfigDto {
  tags?: string[];
  nome?: string;
  raridadeId?: number | null;
  tipoId?: number | null;
  peso?: number;
  valor?: number | null;
  duracaoPadrao?: number | null;
  nivelMinimo?: number;
  propriedades?: string | null;
  descricao?: string | null;
  ordemExibicao?: number;
  /** Ausente ou nulo mantém o gravado */
  icone?: string | null;
}

/**
 * Resposta paginada do backend (Spring Page<T>)
 */
export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

/** Item do catálogo padrão visto de um jogo: GET /configuracoes/itens/padrao */
export interface ItemDoPadrao {
  nome: string;
  tipo: string;
  raridade: string;
  descricao?: string | null;
  icone?: string | null;
  peso: number | null;
  /** Já na moeda dos preços do jogo */
  preco: number | null;
  moeda: string | null;
  situacao: 'NOVO' | 'JA_EXISTE' | 'APAGADO';
  /** Só vêm em item NOVO */
  avisos: string[];
}

export interface ItensDoPadraoResultado {
  criados: number;
  restaurados: number;
  ignorados: number;
  avisos: string[];
}

/** Item pronto que o catálogo mudou: GET /configuracoes/itens/padrao/atualizacao */
export interface ItemAAtualizar {
  id: number;
  nome: string;
  tipo: string;
  raridade: string;
  icone: string | null;
  /** ALTERADO é o que o Mestre mexeu: nunca muda */
  situacao: 'ATUALIZA' | 'ALTERADO';
  entra: string[];
  sai: string[];
  descricao: string | null;
  avisos: string[];
}

export interface AtualizacaoDeItens {
  itens: ItemAAtualizar[];
  /** Itens do padrão que o jogo ainda não tem */
  novos: number;
}

export interface ItensAtualizadosResultado {
  atualizados: number;
  ignorados: number;
  avisos: string[];
}
