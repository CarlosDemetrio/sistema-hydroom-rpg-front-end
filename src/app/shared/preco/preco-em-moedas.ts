import { MoedaConfig } from '@core/models/moeda-config.model';

const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false });

/** Quanto do preço fica numa moeda; sem moeda marcada no jogo, só o número */
export interface ParteDoPreco {
  quantidade: number;
  moeda: MoedaConfig | null;
}

/**
 * O preço do catálogo dividido entre as moedas com valor fixo, da maior para a menor, só as
 * que não são zero. Sem moeda marcada ou sem valor fixo nela, fica o número como o Mestre gravou.
 */
export function partesDoPreco(valor: number, moedas: MoedaConfig[]): ParteDoPreco[] {
  const marcada = moedas.find((m) => m.precoCatalogo) ?? null;
  if (!marcada?.valorBase) return [{ quantidade: valor, moeda: marcada }];

  const comValor = moedas.filter((m) => !!m.valorBase).sort((a, b) => b.valorBase! - a.valorBase!);
  // Em centésimos: a sobra de um preço quebrado não se perde na conta
  let resto = Math.round(valor * marcada.valorBase * 100);
  const partes: ParteDoPreco[] = [];
  comValor.forEach((moeda, i) => {
    const unidade = moeda.valorBase! * 100;
    const quantidade = i === comValor.length - 1 ? resto / unidade : Math.floor(resto / unidade);
    resto -= quantidade * unidade;
    if (quantidade > 0) partes.push({ quantidade, moeda });
  });
  return partes;
}

/** O preço como frase; zero é dito na moeda do catálogo */
export function precoEmMoedas(valor: number, moedas: MoedaConfig[]): string {
  const marcada = moedas.find((m) => m.precoCatalogo);
  if (!marcada) return `${valor}`;
  if (!marcada.valorBase) return `${valor} ${marcada.nome}`;

  const partes = partesDoPreco(valor, moedas).map((p) => `${NUMERO.format(p.quantidade)} ${p.moeda!.nome}`);
  if (!partes.length) return `0 ${marcada.nome}`;
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0];
}
