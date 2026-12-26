import { ImagemCadastro } from './imagem-cadastro.model';

/** Kit inicial da classe e da raça: espelho de GET/PUT /api/v1/fichas/{id}/kit-inicial */
export type OrigemKit = 'CLASSE' | 'RACA';

export interface ItemDoKit {
  origem: OrigemKit;
  origemNome: string;
  equipamentoId: number;
  itemConfigId: number;
  /** null: ainda não entregue */
  fichaItemId: number | null;
  nome: string;
  quantidade: number;
  descricao: string | null;
  propriedades: string | null;
  peso: number | null;
  categoria: string | null;
  raridadeNome: string | null;
  raridadeCor: string | null;
  efeitos: string[];
  equipavel: boolean;
  podeEquipar: boolean;
  motivos: string[];
  equipado: boolean;
  icone?: string | null;
  imagem?: ImagemCadastro | null;
}

export interface GrupoDoKit {
  origem: OrigemKit;
  origemNome: string;
  grupo: number;
  /** equipamentoId da opção escolhida */
  escolhidoId: number | null;
  opcoes: ItemDoKit[];
}

export interface DinheiroDoKit {
  moedaId: number;
  nome: string;
  cor: string;
  quantidade: number;
  origem: OrigemKit;
  origemNome: string;
}

export interface KitInicial {
  dinheiro?: DinheiroDoKit[];
  temKit: boolean;
  editavel: boolean;
  pulado: boolean;
  podePular: boolean;
  pendencias: { origem: OrigemKit; origemNome: string; grupo: number }[];
  fixos: ItemDoKit[];
  grupos: GrupoDoKit[];
}

export interface ChaveDoItem {
  origem: OrigemKit;
  equipamentoId: number;
}

/** O estado inteiro: ausente mantém, lista vazia limpa */
export interface SalvarKitDto {
  pular?: boolean;
  escolhas?: ChaveDoItem[];
  equipados?: ChaveDoItem[];
}
