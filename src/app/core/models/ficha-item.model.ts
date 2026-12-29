import type { PedidoDadiva, TipoDadiva } from '@shared/components/campos-dadiva/dadiva';
import { Carga } from './carga.model';
import { AlvoAjuste } from './ficha.model';
import { ImagemCadastro } from './imagem-cadastro.model';

/**
 * Modelos de FichaItem.
 * Alinhados com backend FichaItemResponse, FichaInventarioResponse,
 * FichaItemAdicionarRequest, FichaItemCustomizadoRequest, FichaItemDuracaoRequest.
 *
 * Endpoint base: /api/v1/fichas/{fichaId}/itens
 */

// ---------------------------------------------------------------------------
// Response DTOs (alinhados com o backend)
// ---------------------------------------------------------------------------

/**
 * Item do inventario de uma ficha.
 * Alinhado com backend FichaItemResponse record.
 */
export interface FichaItemResponse {
  id: number;
  fichaId: number;
  itemConfigId: number | null;
  nome: string;
  equipado: boolean;
  duracaoAtual: number | null;
  duracaoPadrao: number | null;
  quantidade: number;
  peso: number | null;
  pesoEfetivo: number | null;
  notas: string | null;
  adicionadoPor: string;
  raridadeId: number | null;
  raridadeNome: string | null;
  raridadeCor: string | null;
  dataCriacao: string;
  categoria?: string | null;
  /** Item que se gasta jogando: ganha "Usar" no lugar de "Equipar" */
  consumivel?: boolean;
  /** O que o catálogo diz que o item faz, já em texto */
  efeitos?: string[];
  /** Só deste personagem */
  efeitosProprios?: ItemEfeitoProprio[];
  /** Vantagem, condição ou habilidade que o Mestre deu só a este exemplar */
  dadivas?: FichaItemDadiva[];
  /** Vem só com o item equipado e inteiro */
  dados?: { nome: string | null; dado: string }[];
  podeEquipar?: boolean;
  motivos?: string[];
  /** Vem do cadastro do item; item próprio do personagem não tem */
  descricao?: string | null;
  imagem?: ImagemCadastro | null;
  icone?: string | null;
}

export interface ItemEfeitoProprio extends ItemEfeitoProprioDto {
  id: number;
  alvoNome: string;
}

/** Corpo de POST e PUT .../itens/{itemId}/efeitos */
export interface ItemEfeitoProprioDto {
  alvo: AlvoAjuste;
  alvoConfigId: number | null;
  valor: number;
  nome: string;
}

/**
 * Inventario completo de uma ficha.
 * Alinhado com backend FichaInventarioResponse record.
 */
export interface FichaInventarioResponse {
  equipados: FichaItemResponse[];
  inventario: FichaItemResponse[];
  pesoTotal: number | null;
  capacidadeCarga: number | null;
  sobrecarregado: boolean;
  /** Nulo com peso e carga desligados; ausente em servidor antigo */
  carga?: Carga | null;
}

// ---------------------------------------------------------------------------
// Passar e gastar
// ---------------------------------------------------------------------------

export interface DestinoDeItem {
  id: number;
  nome: string;
  tipo: 'PERSONAGEM' | 'COMPANHEIRO' | 'NPC';
}

export interface DestinosDeItem {
  /** Falso: o jogo não deixa quem está vendo passar itens */
  podePassar: boolean;
  destinos: DestinoDeItem[];
}

export interface GastoDeItem {
  movimentoId: number;
  itemId: number;
  nome: string;
  /** Zero: a linha saiu da mochila */
  restante: number;
}

export interface MovimentoDeItem {
  id: number;
  tipo: 'PASSOU' | 'RECEBEU' | 'GASTOU';
  itemId: number;
  itemNome: string;
  quantidade: number;
  /** Nulo no gasto e quando o jogador não pode saber quem é */
  outraFichaNome: string | null;
  quem: string | null;
  quando: string;
  desfeito: boolean;
}

// ---------------------------------------------------------------------------
// Request DTOs
// ---------------------------------------------------------------------------

/**
 * Request para adicionar item do catalogo.
 * Alinhado com backend FichaItemAdicionarRequest record.
 */
export interface AdicionarFichaItemRequest {
  itemConfigId: number;
  quantidade: number;
  notas?: string;
  forcarAdicao: boolean;
  /** Só na compra; ausente é "ganhei" */
  forma?: FormaDePegar;
  compraId?: string;
}

export type FormaDePegar = 'GANHEI' | 'COMPREI';

/** O que o pedido do item e o do kit levam na compra */
export interface Compra {
  forma: FormaDePegar;
  compraId: string;
}

/**
 * Request para adicionar item customizado (apenas Mestre).
 * Alinhado com backend FichaItemCustomizadoRequest record.
 */
export interface AdicionarFichaItemCustomizadoRequest {
  nome: string;
  raridadeId: number;
  peso: number;
  quantidade: number;
  notas?: string;
}

/**
 * Request para ajustar durabilidade de item (apenas Mestre).
 * Alinhado com backend FichaItemDuracaoRequest record.
 */
export interface AlterarDurabilidadeRequest {
  decremento: number;
  restaurar: boolean;
}

// ---------------------------------------------------------------------------
// ViewModel — enriquece FichaItemResponse para uso nos componentes
// ---------------------------------------------------------------------------

export interface FichaItemViewModel extends FichaItemResponse {
  /** Cor do chip de raridade (fallback cinza quando customizado) */
  raridadeCorEfetiva: string;
  /** Se duracaoAtual === 0 (item com durabilidade quebrado) */
  estaQuebrado: boolean;
  /** Se e item customizado (sem itemConfigId) */
  isCustomizado: boolean;
}

const DE_VESTIR = ['ARMA', 'ARMADURA', 'ACESSORIO'];

/**
 * "Equipar" só faz sentido no que se veste ou dá algo enquanto está vestido.
 * Sem categoria (item só desta ficha ou servidor antigo) continua equipável.
 */
export function daParaEquipar(
  i: Pick<FichaItemViewModel, 'equipado' | 'efeitos' | 'efeitosProprios' | 'dadivas' | 'dados'> & { categoria?: string | null },
): boolean {
  return i.equipado || !i.categoria || DE_VESTIR.includes(i.categoria)
    || !!(i.efeitos?.length || i.efeitosProprios?.length || i.dadivas?.length || i.dados?.length);
}

// ---------------------------------------------------------------------------
// Utilitarios de icone por categoria (usado no dialog de adicao)
// ---------------------------------------------------------------------------

export const CATEGORIA_ICONE: Record<string, string> = {
  ARMA: 'pi pi-hammer',
  ARMADURA: 'pi pi-shield',
  ACESSORIO: 'pi pi-star',
  CONSUMIVEL: 'pi pi-heart',
  FERRAMENTA: 'pi pi-wrench',
  AVENTURA: 'pi pi-box',
};

export function getCategoriaIcone(categoria?: string): string {
  return CATEGORIA_ICONE[categoria ?? ''] ?? 'pi pi-box';
}

/** O que o Mestre dá a um só exemplar. O PUT troca tudo. */
export interface ItemDadivaDto extends PedidoDadiva {
  tipo: TipoDadiva;
}

/** Insólitus que a pessoa não conhece chega só com o texto, sem id nem nome */
export interface FichaItemDadiva extends PedidoDadiva {
  id: number;
  tipo: TipoDadiva;
  texto: string;
  vantagemAlvoNome?: string | null;
  condicaoAlvoNome?: string | null;
  habilidadeAlvoNome?: string | null;
}
