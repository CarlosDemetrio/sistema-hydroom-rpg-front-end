import { SituacaoProposta } from '@core/models/proposta-ia.model';

/** Nome curto e cor da etiqueta: as quatro cores por sentido dos padrões de tela. */
export const SITUACOES: Record<SituacaoProposta, { nome: string; cor: 'warn' | 'success' | 'secondary' }> = {
  PENDENTE: { nome: 'Aguardando você', cor: 'warn' },
  APLICADA: { nome: 'Aplicada', cor: 'success' },
  RECUSADA: { nome: 'Recusada', cor: 'secondary' },
  DESFEITA: { nome: 'Desfeita', cor: 'secondary' },
  EXPIRADA: { nome: 'Vencida', cor: 'secondary' },
  FALHOU: { nome: 'Não vale mais', cor: 'secondary' },
};

export const FORMATO_DATA = "dd/MM/yyyy 'às' HH:mm";
