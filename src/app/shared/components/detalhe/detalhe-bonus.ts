import { BonusConfig } from '@core/models/config.models';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

/** "FOR = Força" de cada sigla usada na conta; a que não tem cadastro fica só na fórmula */
function legenda(formula: string, { dados }: ContextoDetalhe): string[] {
  const usadas = new Set((formula.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []).map((s) => s.toUpperCase()));
  return [...usadas].flatMap((sigla) => {
    const atributo = dados?.atributos.find((a) => a.abreviacao?.toUpperCase() === sigla);
    return atributo ? [`${atributo.abreviacao} = ${atributo.nome}`] : [];
  });
}

export function detalheBonus(bonus: BonusConfig, contexto: ContextoDetalhe): Detalhe {
  const formula = bonus.formulaBase?.trim();
  return montarDetalhe({
    nome: bonus.nome,
    apoio: bonus.sigla ? [bonus.sigla] : [],
    descricao: bonus.descricao,
    secoes: [{ titulo: 'Como se calcula', linhas: formula ? linhas(formula, ...legenda(formula, contexto)) : [] }],
  });
}
