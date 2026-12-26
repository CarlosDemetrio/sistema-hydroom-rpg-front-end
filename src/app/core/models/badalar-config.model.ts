export type TipoBadalar = 'FUNDAMENTAL' | 'AVANCADO';

export const TIPOS_BADALAR: { valor: TipoBadalar; rotulo: string }[] = [
  { valor: 'FUNDAMENTAL', rotulo: 'Fundamental' },
  { valor: 'AVANCADO', rotulo: 'Avançado' },
];

/** Fundamento usado como ingrediente para montar uma habilidade */
export interface BadalarConfig {
  id: number;
  jogoId: number;
  nome: string;
  descricao: string | null;
  tipo: TipoBadalar;
  custoAtivacao: number | null;
  custoTurno: number | null;
  bonusUsados: string | null;
  bonusConcedido: string | null;
  efeitoEscala: string | null;
  contramedida: string | null;
  treino: string | null;
  ordemExibicao: number;
}
