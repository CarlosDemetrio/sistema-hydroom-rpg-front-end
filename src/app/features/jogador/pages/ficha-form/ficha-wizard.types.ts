import { RequisitoDaFicha } from '@core/models/ficha.model';
import { Aparencia } from '@core/models/aparencia.model';

/**
 * Tipos usados pelo FichaWizardComponent e seus steps.
 */

export type EstadoSalvamento = 'idle' | 'salvando' | 'salvo' | 'erro';

export interface FormPasso1 {
  nome: string;
  generoId: number | null;
  racaId: number | null;
  classeId: number | null;
  indoleId: number | null;
  presencaId: number | null;
  isNpc: boolean;
  descricao: string | null;
  /** Gravada à parte, em /fichas/{id}/aparencia */
  aparencia?: Aparencia;
}

export interface FormPasso2 {
  descricao: string | null;
}

/**
 * Representa um atributo da ficha no estado editavel do Passo 3.
 * Mapeada a partir de FichaAtributoResponse para uso no wizard.
 */
export interface FichaAtributoEditavel {
  /** ID do registro FichaAtributo (chave do preview). */
  id?: number;
  /** Pontos gastos no nível: contam no teto e no saldo, não são editáveis. */
  nivel?: number;
  /** ID da configuração do atributo (usado na atualização em lote). */
  atributoConfigId: number;
  atributoNome: string;
  atributoAbreviacao: string;
  /** Pontos base distribuídos pelo jogador. Editável. */
  base: number;
  /** Outros bônus: raça, vantagens e itens (somente leitura). */
  outros: number;
}

/**
 * Representa uma aptidao da ficha no estado editavel do Passo 4.
 * Mapeada a partir de FichaAptidaoResponse + AptidaoConfig para uso no wizard.
 * Apenas `base` é editável — `sorte` e `classe` são somente leitura.
 */
export interface FichaAptidaoEditavel {
  /** ID do registro FichaAptidao (chave do preview). */
  id?: number;
  aptidaoConfigId: number;
  aptidaoNome: string;
  /** Nome do tipo de aptidão para agrupamento visual. Vem do AptidaoConfig (join no frontend). */
  tipoAptidaoNome: string;
  /** Pontos base distribuídos pelo jogador. Editável. */
  base: number;
  /** Pontos de sorte (somente leitura). */
  sorte: number;
  /** Pontos de classe (somente leitura). */
  classe: number;
  /** O que o servidor exige para pôr pontos */
  requisitos?: RequisitoDaFicha[];
}

/**
 * Agrupamento de aptidões por tipo para exibição no StepAptidoesComponent.
 */
export interface TipoAptidaoComAptidoes {
  tipoNome: string;
  aptidoes: FichaAptidaoEditavel[];
}
