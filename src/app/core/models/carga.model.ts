/** Espelho de AlvoEfeito do back. */
export type AlvoEfeito = 'ATRIBUTO' | 'APTIDAO' | 'BONUS' | 'VIDA' | 'ESSENCIA' | 'AMEACA';

export interface PenalidadeCarga {
  alvo: AlvoEfeito;
  /** Nulo em vida, essência e ameaça */
  alvoConfigId: number | null;
  /** Só na leitura */
  alvoNome?: string;
  /** Quanto cai, sempre positivo */
  valor: number;
}

export interface FaixaCarga {
  /** % do limite; vale acima dele */
  aPartirDe: number;
  penalidades: PenalidadeCarga[];
}

/** Espelho de CargaResponse: vem na mochila e no estado de combate. Limite zero é sem limite. */
export interface Carga {
  peso: number;
  limite: number;
  temFaixas: boolean;
  faixa: FaixaCarga | null;
  /** Quanto tirar para sair da faixa alcançada */
  aliviar: number | null;
}
