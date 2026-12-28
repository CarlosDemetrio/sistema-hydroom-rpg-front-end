/** Contratos da mesa online (`/api/v1/jogos/{jogoId}/mesa`). Campo nulo não vem no JSON. */

export type TipoJogada = 'APTIDAO' | 'BONUS' | 'LIVRE';
export type VisibilidadeJogada = 'ESCONDIDA' | 'SO_TOTAL' | 'ABERTA';
export type SituacaoChamada = 'ESPERANDO' | 'ROLOU' | 'AGORA_NAO';

export interface DadosLivres {
  grupos: { faces: number; quantos: number }[];
  soma: number;
}

export interface DadoDaJogada {
  faces: number;
  valor: number;
  nome?: string;
}

export interface Dano {
  acaoId: string;
  fichaId: number;
  nome: string;
  valor: number;
  desfeito: boolean;
  podeDesfazer: boolean;
  motivo?: string;
}

export interface JogadaAVista {
  id: string;
  quem: string;
  titulo: string;
  tipo: TipoJogada;
  dados: DadoDaJogada[];
  bonus: number;
  ajuste: number;
  total: number;
  em: string;
  fisico: boolean;
  sorte: boolean;
  minha: boolean;
  anulada: boolean;
  motivo?: string;
  soTotal?: false;
  /** Daqui para baixo, só o Mestre recebe */
  visibilidade?: VisibilidadeJogada;
  fichaId?: number;
  npc?: boolean;
  pedidoId?: string;
  danos?: Dano[];
}

/** O que o jogador recebe da jogada em que o Mestre mostrou só o total */
export interface JogadaSoTotal {
  id: string;
  quem: string;
  total: number;
  em: string;
  soTotal: true;
  anulada: boolean;
}

export type Jogada = JogadaAVista | JogadaSoTotal;

export interface PessoaDaMesa {
  nome: string;
  imagem?: string;
  foto?: string;
  mestre: boolean;
  eu: boolean;
  fora: boolean;
  /** Só o Mestre recebe os três */
  fichaId?: number;
  conta?: string;
  querRolar?: boolean;
}

export interface Chamada {
  /** O servidor mais antigo não manda */
  situacao?: 'ESPERANDO' | 'AGORA_NAO';
  id: string;
  fichaId: number;
  titulo: string;
  tipo: TipoJogada;
  configId?: number;
  ajuste: number;
  livre?: DadosLivres;
}

export interface Pedido {
  id: string;
  titulo: string;
  /** O que rolar; o servidor mais antigo não manda */
  tipo?: TipoJogada;
  configId?: number;
  livre?: DadosLivres;
  ajuste: number;
  dificuldade?: number;
  em: string;
  respostas: { fichaId: number; nome: string; situacao: SituacaoChamada; jogadaId?: string }[];
}

/** Fechada, vem só `aberta`. O jogador recebe `chamadas`; o Mestre, `pedidos`. */
export interface EstadoDaMesa {
  aberta: boolean;
  codigo?: string;
  rolagemLivre?: boolean;
  entrei?: boolean;
  queroRolar?: boolean;
  pessoas?: PessoaDaMesa[];
  chamadas?: Chamada[];
  pedidos?: Pedido[];
  /** Só o Mestre: danos dados sem jogada */
  danosSemJogada?: Dano[];
  jogadas?: Jogada[];
  temMais?: boolean;
}

export interface MesaAnterior {
  codigo: string;
  abertaEm: string;
  encerradaEm: string;
}

export interface PaginaDeJogadas {
  jogadas: Jogada[];
  temMais: boolean;
}

export interface JogarRequest {
  chave: string;
  fichaId?: number;
  tipo: TipoJogada;
  configId?: number;
  livre?: DadosLivres;
  titulo?: string;
  ajuste?: number;
  fisicos?: number[];
  visibilidade?: VisibilidadeJogada;
  pedidoId?: string;
}

export interface ChamarRequest {
  chave: string;
  fichaIds: number[];
  tipo: TipoJogada;
  configId?: number;
  livre?: DadosLivres;
  titulo?: string;
  ajuste?: number;
  dificuldade?: number;
}

export interface DanoRequest {
  acaoId: string;
  fichaId: number;
  valor: number;
  membroId?: number;
  jogadaId?: string;
}
