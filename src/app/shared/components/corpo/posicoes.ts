import { PosicaoNoCorpo } from '@core/models/ficha.model';

export const POSICOES: { valor: PosicaoNoCorpo; nome: string }[] = [
  { valor: 'CABECA', nome: 'Cabeça' },
  { valor: 'TRONCO', nome: 'Tronco' },
  { valor: 'BRACO_DIREITO', nome: 'Braço direito' },
  { valor: 'BRACO_ESQUERDO', nome: 'Braço esquerdo' },
  { valor: 'MAO_DIREITA', nome: 'Mão direita' },
  { valor: 'MAO_ESQUERDA', nome: 'Mão esquerda' },
  { valor: 'PERNA_DIREITA', nome: 'Perna direita' },
  { valor: 'PERNA_ESQUERDA', nome: 'Perna esquerda' },
  { valor: 'PE_DIREITO', nome: 'Pé direito' },
  { valor: 'PE_ESQUERDO', nome: 'Pé esquerdo' },
  { valor: 'FORA', nome: 'Fora do desenho' },
];

export const nomeDaPosicao = (p?: PosicaoNoCorpo | null) => POSICOES.find((o) => o.valor === p)?.nome ?? '';
