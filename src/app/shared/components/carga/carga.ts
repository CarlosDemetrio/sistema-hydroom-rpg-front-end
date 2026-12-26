import { Carga } from '@core/models/carga.model';

export const kg = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export const linhaDoPeso = ({ peso, limite }: Carga) =>
  limite > 0 ? `Peso ${kg(peso)} de ${kg(limite)} kg` : `Peso ${kg(peso)} kg`;

/** O que dizer a quem passou do limite; `null` dentro dele. */
export function avisoDaCarga(carga: Carga): string | null {
  const { peso, limite, faixa, aliviar, temFaixas } = carga;
  if (limite <= 0 || peso <= limite) return null;
  const linha = `${linhaDoPeso(carga)}.`;
  if (!temFaixas) return `${linha} Sem penalidade neste jogo.`;
  if (!faixa?.penalidades.length || aliviar === null) return `${linha} Acima do limite, ainda sem penalidade.`;
  const caiu = faixa.penalidades.map((p) => `${p.alvoNome} −${p.valor}`).join(', ');
  // Sair de uma faixa mais alta ainda deixa a anterior valendo
  const para = faixa.aPartirDe === 100 ? 'voltar ao normal' : 'sair desta penalidade';
  return `${linha} ${caiu}. Alivie ${kg(aliviar)} kg para ${para}.`;
}
