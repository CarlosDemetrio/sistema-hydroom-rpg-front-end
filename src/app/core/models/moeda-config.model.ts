/**
 * Moeda do jogo.
 * Endpoint: /api/v1/configuracoes/moedas
 */
export interface MoedaConfig {
  id: number;
  jogoId: number;
  nome: string;
  cor: string; // hex #RRGGBB
  /** Menor = moeda menor */
  ordemExibicao: number;
  /**
   * Quantas da moeda com valor abaixo vale 1 desta; nulo = sem valor fixo.
   * Na menor é a guardada para quando ela subir, e não vale na conta.
   */
  relacao: number | null;
  /** Quanto 1 desta vale na menor moeda; nulo = sem valor fixo */
  valorBase: number | null;
  /** É nesta moeda o preço do catálogo de itens */
  precoCatalogo: boolean;
  dataCriacao: string;
  dataUltimaAtualizacao: string;
}

export interface CreateMoedaDto {
  jogoId: number;
  nome: string;
  cor: string;
  ordemExibicao: number;
  relacao: number | null;
  precoCatalogo: boolean;
}

/** `relacao` vai sempre: ausente tira o valor fixo */
export interface UpdateMoedaDto {
  nome?: string;
  cor?: string;
  ordemExibicao?: number;
  relacao: number | null;
  precoCatalogo?: boolean;
}

export interface DinheiroInicialItem {
  moedaId: number;
  quantidade: number;
}

export interface DinheiroInicial extends DinheiroInicialItem {
  nome: string;
  cor: string;
}
