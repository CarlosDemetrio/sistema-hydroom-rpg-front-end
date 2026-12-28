/** Luta entre dois grupos de NPCs. O servidor resolve tudo: a tela só mostra. */
export type Vencedor = 'A' | 'B' | 'EMPATE';
export type EstadoConflito = 'NAO_APLICADO' | 'APLICADO' | 'DESFEITO';

export interface LadoPedido {
  nome: string;
  fichaIds: number[];
}

export interface PedidoConflito {
  ladoA: LadoPedido;
  ladoB: LadoPedido;
}

export interface Participante {
  fichaId: number;
  nome: string;
  nivel: number;
  lado: 'A' | 'B';
  vidaAntes: number;
  vidaDepois: number;
  vidaTotal: number;
  iniciativa: number;
  ataque: number;
  magico: boolean;
  defesa: number;
  reducaoFisica: number;
  reducaoMagica: number;
  arma: string;
  magias: number;
}

export interface DeFora {
  fichaId: number;
  nome: string;
  lado: 'A' | 'B';
  motivo: string;
}

export interface PreviaConflito {
  nomeA: string;
  nomeB: string;
  participantes: Participante[];
  deFora: DeFora[];
}

export interface ItemConflito {
  id: number;
  nomeA: string;
  nomeB: string;
  vencedor: Vencedor;
  rodadas: number;
  peloLimite: boolean;
  estado: EstadoConflito;
  criadoEm: string;
}

export interface ListaConflitos {
  itens: ItemConflito[];
  total: number;
  pagina: number;
}

export interface Conflito extends ItemConflito {
  aplicadoPor: string | null;
  aplicadoEm: string | null;
  desfeitoEm: string | null;
  participantes: Participante[];
  naoMudaram: { nome: string; motivo: string }[];
}

export type Desfecho =
  | 'ACERTOU' | 'DEFENDEU' | 'SUPER_ACERTO' | 'SUPER_DEFESA' | 'ERRO_FATAL' | 'DESCUIDO_FATAL'
  | 'DOIS_ERROS' | 'COMECA_MAGIA' | 'PREPARA_MAGIA' | 'PERDE_MAGIA' | 'SOLTA_MAGIA';

/** `lado` 0 é A e 1 é B; `quem` e `alvo` são posições nos lados (`alvo` -1: sem alvo). */
export interface Lance {
  rodada: number;
  lado: number;
  quem: number;
  alvo: number;
  d20Ataque: number;
  ataque: number;
  d20Defesa: number;
  defesa: number;
  desfecho: Desfecho;
  danoNoAlvo: number;
  danoEmQuem: number;
  vidaDoAlvo: number;
  vidaDeQuem: number;
  /** A diferença dos bônus passou do limite; ausente em luta antiga */
  limitada?: boolean;
}

export interface RelatoConflito {
  lances: Lance[];
  total: number;
  pagina: number;
}

export interface ConfigConflito {
  iniciativa: string;
  ataqueFisico: string;
  ataqueMagico: string | null;
  defesas: string[];
  reducaoFisica: string | null;
  reducaoMagica: string | null;
  superSucesso: boolean;
  erroFatal: boolean;
  rodadas: number;
  preparoMagia: number;
  /** Faces do dado; 0 desliga a magia de grande porte */
  dadoMagia: number;
  /** Teto da diferença entre ataque e defesa; 0 desliga. Servidor antigo não manda */
  limiteDiferenca?: number;
}

export type CampoConfigConflito =
  | 'iniciativa' | 'ataqueFisico' | 'ataqueMagico' | 'defesas' | 'reducaoFisica' | 'reducaoMagica';

export interface RegrasDaLuta {
  config: ConfigConflito;
  faltando: CampoConfigConflito[];
}

/** O que a escolha dos lados usa dos grupos da cena (`GET /jogos/{jogoId}/cena`) */
export interface GrupoDaLuta {
  id: number;
  nome: string;
  cor: string;
  emCena: boolean;
  fichaIds: number[];
}
