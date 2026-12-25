import { FichaResumo } from '@core/models/ficha.model';

/** O que a ficha acrescenta ao dado dos testes */
export interface DadoDaFicha {
  ascensao: { nome: string; faces: number } | null;
  /** Nome do dado que se gasta para anular o erro crítico; nulo sem ascensão ou com PROSPECCAO desligada */
  anulaCom: string | null;
  sorte: number | null;
}

/** Nulo quando não há nada a acrescentar: a tabela fica como sempre */
export function dadoDaFicha(resumo: FichaResumo | null | undefined, comProspeccao: boolean): DadoDaFicha | null {
  const dado = resumo?.renascimento?.dadoAscensao ?? null;
  const sorte = resumo?.numeroSorte ?? null;
  if (!dado && sorte === null) return null;
  return {
    ascensao: dado ? { nome: dado.nome, faces: dado.faces } : null,
    anulaCom: dado && comProspeccao ? (resumo!.renascimento!.dadoProspeccao?.nome ?? null) : null,
    sorte,
  };
}
