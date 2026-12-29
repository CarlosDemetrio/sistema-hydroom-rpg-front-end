import { menos } from '@shared/sinal-de-menos';

/** Condições temporárias (BE-19A). */

export type DuracaoCondicao = 'RODADAS' | 'ATE_DESCANSAR' | 'ATE_RETIRAR';
export type AlvoCondicao = 'ATRIBUTO' | 'APTIDAO' | 'BONUS' | 'VIDA' | 'ESSENCIA' | 'AMEACA';

export interface EfeitoCondicaoConfig {
  alvo: AlvoCondicao;
  alvoConfigId: number | null;
  valor: number;
}

export interface CondicaoConfig {
  id: number;
  jogoId: number;
  nome: string;
  descricao: string | null;
  cor: string;
  duracaoTipo: DuracaoCondicao;
  duracaoRodadas: number | null;
  acumula: boolean;
  jogadorPodeAplicar: boolean;
  danoPorRodada: number | null;
  ordemExibicao: number;
  efeitos: EfeitoCondicaoConfig[];
}

/** Condição valendo numa ficha; efeitos e dano já vêm multiplicados pelos acúmulos */
export interface FichaCondicao {
  id: number;
  condicaoId: number;
  nome: string;
  cor: string;
  descricao: string | null;
  duracaoTipo: DuracaoCondicao;
  rodadasRestantes: number | null;
  acumulos: number;
  efeitos: { alvoNome: string; valor: number }[];
  danoPorRodada: number | null;
  podeRemover: boolean;
  /** Nomes dos itens equipados que dão ou elevam isto; vazia ou ausente quando nenhum */
  pelosItens?: string[];
}

/** Do que se pode aplicar; efeitos e dano de um acúmulo. Servidor antigo só manda id e nome. */
export interface CondicaoAplicavel {
  condicaoId: number;
  nome: string;
  descricao?: string | null;
  duracaoTipo?: DuracaoCondicao;
  duracaoRodadas?: number | null;
  danoPorRodada?: number | null;
  efeitos?: { alvoNome: string; valor: number }[];
}

export interface CondicoesDaFicha {
  fichaId: number;
  condicoes: FichaCondicao[];
}

export interface AplicarCondicaoDto {
  condicaoId: number;
  duracaoTipo?: DuracaoCondicao | null;
  rodadas?: number | null;
}

export interface ResultadoCondicaoEmLote {
  fichaId: number;
  motivo: string | null;
}

export interface AvancoRodada {
  fichaId: number;
  sairam: string[];
  avisos: string[];
}

export const DURACOES: { valor: DuracaoCondicao; rotulo: string }[] = [
  { valor: 'RODADAS', rotulo: 'Por algumas rodadas' },
  { valor: 'ATE_DESCANSAR', rotulo: 'Até descansar' },
  { valor: 'ATE_RETIRAR', rotulo: 'Até alguém retirar' },
];

/** "faltam 2 rodadas", "até descansar" */
export function ateQuando(tipo: DuracaoCondicao, rodadas: number | null): string {
  if (tipo === 'ATE_DESCANSAR') return 'até descansar';
  if (tipo === 'ATE_RETIRAR') return 'até retirar';
  return rodadas === 1 ? 'falta 1 rodada' : `faltam ${rodadas} rodadas`;
}

/** "Vigor −5": o sinal vai sempre escrito */
export const comSinal = (valor: number) => (valor < 0 ? menos(valor) : `+${valor}`);
