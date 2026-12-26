import { ImagemCadastro } from './imagem-cadastro.model';

/** Kit de aventureiro: /api/v1/configuracoes/kits */
export interface PecaDoKit {
  itemConfigId: number;
  nome: string;
  icone?: string | null;
  imagem?: ImagemCadastro | null;
  quantidade: number;
  peso: number | null;
  valor: number | null;
}

export interface KitConfig {
  id: number;
  jogoId: number;
  nome: string;
  descricao?: string | null;
  icone?: string | null;
  ordemExibicao: number;
  pesoTotal: number;
  /** Nulo quando falta o preço de alguma peça */
  valorTotal: number | null;
  jogadorPodeAbrir: boolean;
  pecas: PecaDoKit[];
  dataUltimaAtualizacao?: string;
}

export interface PecaDoKitDto {
  itemConfigId: number;
  quantidade: number;
}

export interface CreateKitDto {
  jogoId: number;
  nome: string;
  descricao?: string;
  icone?: string;
  ordemExibicao?: number;
  pecas: PecaDoKitDto[];
}

/** Ausente mantém; "" apaga descrição e ícone; `pecas` substitui */
export type UpdateKitDto = Partial<Omit<CreateKitDto, 'jogoId'>>;
