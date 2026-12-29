import { HabilidadeConfig } from './habilidade-config.model';

/** Habilidade de um personagem: do cadastro do jogo ou só dele (`propria`). */
export interface FichaHabilidade {
  id: number;
  habilidadeConfigId: number | null;
  propria: boolean;
  nome: string;
  danoEfeito: string | null;
  descricao: string | null;
  custoEssencia: number | null;
  /** Nomes das que ela substituiu, da mais antiga à mais nova */
  anteriores?: string[];
  /** Falso quando ela é de outras classes */
  daClasse?: boolean;
  /** Nomes dos itens equipados que dão ou elevam isto; vazia ou ausente quando nenhum */
  pelosItens?: string[];
}

export type EntregaHabilidade = 'JOGADOR_ADICIONA' | 'SOZINHA' | 'MESTRE_ENTREGA';

/** O que o personagem alcançou e o que ainda vem */
export interface ProgressaoHabilidades {
  entrega: EntregaHabilidade;
  podeAdicionar: boolean;
  disponiveis: HabilidadeConfig[];
  proximas: HabilidadeConfig[];
}

/** Os quatro campos da habilidade própria; o PUT troca todos */
export interface HabilidadePropriaDto {
  nome: string;
  danoEfeito: string | null;
  descricao: string | null;
  custoEssencia: number | null;
}

export type CriarFichaHabilidadeDto = { habilidadeConfigId: number } | HabilidadePropriaDto;
