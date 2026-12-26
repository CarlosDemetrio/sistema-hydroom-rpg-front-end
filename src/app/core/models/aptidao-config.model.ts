import { TipoPreRequisito } from './vantagem-config.model';

/** Uma opção de uma exigência: as de mesmo `grupo` valem uma pela outra */
export interface AptidaoRequisito {
  id?: number;
  grupo: number;
  tipo: TipoPreRequisito;
  requisitoId?: number | null;
  requisitoNome?: string | null;
  nivelMinimo?: number | null;
  racaId?: number | null;
  racaNome?: string | null;
  classeId?: number | null;
  classeNome?: string | null;
  atributoId?: number | null;
  atributoNome?: string | null;
  atributoAbreviacao?: string | null;
  aptidaoId?: number | null;
  aptidaoNome?: string | null;
  valorMinimo?: number | null;
  secreto?: boolean;
}

/**
 * Configuração de Aptidão.
 * Aligned with backend AptidaoResponse record.
 */
export interface AptidaoConfig {
  id: number;
  jogoId: number;
  tipoAptidaoId: number;
  tipoAptidaoNome: string;
  nome: string;
  descricao: string | null;
  ordemExibicao: number;
  /** Ausente (guardado antigo do aparelho) = sem exigência */
  requisitos?: AptidaoRequisito[];
  dataCriacao: string;
  dataUltimaAtualizacao: string;
}

export interface CreateAptidaoDto {
  jogoId: number;
  nome: string;
  tipoAptidaoId: number;
  descricao?: string;
  ordemExibicao?: number;
  /** Ausente mantém o gravado; [] limpa */
  requisitos?: AptidaoRequisito[];
}

export interface UpdateAptidaoDto {
  nome?: string;
  tipoAptidaoId?: number;
  descricao?: string;
  ordemExibicao?: number;
  /** Ausente mantém o gravado; [] limpa */
  requisitos?: AptidaoRequisito[];
}
