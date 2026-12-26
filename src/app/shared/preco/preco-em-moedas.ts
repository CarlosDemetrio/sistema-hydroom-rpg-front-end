import { MoedaConfig } from '@core/models/moeda-config.model';

const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false });

/**
 * O preço do catálogo dividido entre as moedas com valor fixo, da maior para a menor.
 * Sem moeda marcada ou sem valor fixo nela, fica o número como o Mestre gravou.
 */
export function precoEmMoedas(valor: number, moedas: MoedaConfig[]): string {
  const marcada = moedas.find((m) => m.precoCatalogo);
  if (!marcada) return `${valor}`;
  if (!marcada.valorBase) return `${valor} ${marcada.nome}`;

  const comValor = moedas.filter((m) => !!m.valorBase).sort((a, b) => b.valorBase! - a.valorBase!);
  // Em centésimos: a sobra de um preço quebrado não se perde na conta
  let resto = Math.round(valor * marcada.valorBase * 100);
  const partes: string[] = [];
  comValor.forEach((m, i) => {
    const unidade = m.valorBase! * 100;
    const quantidade = i === comValor.length - 1 ? resto / unidade : Math.floor(resto / unidade);
    resto -= quantidade * unidade;
    if (quantidade > 0) partes.push(`${NUMERO.format(quantidade)} ${m.nome}`);
  });

  if (!partes.length) return `0 ${marcada.nome}`;
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0];
}
