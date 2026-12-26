import { FichaResumo } from '@core/models/ficha.model';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { RegraDoBonus } from '@shared/components/parcelas/parcelas';

/** A fórmula do bônus no pacote de regras guardado, com os valores do resumo */
export function regraDoBonus(
  regras: RegrasJogoService,
  jogoId: number | undefined,
  configId: number | null,
  resumo: FichaResumo,
): RegraDoBonus | null {
  if (!jogoId || configId === null) return null;
  const formula = regras.regrasDeCalculo(jogoId)?.formulasBonus[configId];
  return { formula, valores: { ...resumo.atributosTotais, nivel: resumo.nivel ?? 1 } };
}
