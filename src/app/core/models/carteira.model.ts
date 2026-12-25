/** Dinheiro do personagem: espelho de /api/v1/fichas/{id}/carteira e /configuracoes/moedas */
export interface Moeda {
  id: number;
  nome: string;
  cor: string;
  ordemExibicao: number;
}

export interface MoedaDaCarteira {
  moedaId: number;
  nome: string;
  cor: string;
  /** null: moeda sem valor fixo, fora da troca */
  valorBase: number | null;
  quantidade: number;
}

export interface Carteira {
  moedas: MoedaDaCarteira[];
  podeEditar: boolean;
}

/** `id` nasce com a ação e se repete em todo reenvio: o servidor conta uma vez só */
export interface MovimentoDaCarteira {
  id: string;
  motivo?: string;
  itens: { moedaId: number; valor: number }[];
}

export interface TrocaDeMoedas {
  id: string;
  deMoedaId: number;
  paraMoedaId: number;
  /** quanto SAI */
  quantidade: number;
}

export interface LinhaDoExtrato {
  movimentoId: string;
  tipo: 'GANHO' | 'GASTO' | 'TROCA' | 'INICIAL';
  moedaNome: string;
  delta: number;
  saldoDepois: number;
  motivo: string | null;
  autor: string;
  criadoEm: string;
}

export interface PaginaDoExtrato {
  content: LinhaDoExtrato[];
  totalElements: number;
}
