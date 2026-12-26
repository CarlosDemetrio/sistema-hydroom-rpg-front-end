import { baseDoBonus } from '@core/calculo/calculo-ficha';
import { OrigemValor, OrigensDeUmNumero } from '@core/models/ficha.model';

export interface Parcela {
  rotulo: string;
  valor: number;
  /** Só na parcela de fórmula: a fórmula e os atributos usados */
  conta?: string;
}

export interface EntradaParcelas {
  /** `origens` do preview; ausente em servidor antigo */
  origens?: OrigemValor[];
  total: number;
  /** Pontos distribuídos na tela: valem sobre os gravados */
  pontos?: number;
  /** Só usado sem `origens` */
  nivel?: number;
  /** Cálculo local da fórmula do bônus, que vale sobre o gravado */
  formula?: { base: number; valores: Record<string, number> };
  /** Mostra a fórmula com os valores no lugar das siglas */
  trocar?: boolean;
}

const PREFIXO: Partial<Record<OrigemValor['origem'], string>> = {
  RACA: 'Raça',
  CLASSE: 'Classe',
  ITEM: 'Equipamento',
  GLORIA: 'Glória',
  AJUSTE: 'Ajuste do Mestre',
  CONDICAO: 'Condição',
};

function rotuloDe({ origem, nome, insolitus }: OrigemValor): string {
  if (origem === 'PONTOS') return 'Seus pontos';
  if (origem === 'NIVEL') return 'Nível';
  if (origem === 'FORMULA') return 'Atributos';
  const prefixo = origem === 'VANTAGEM' ? (insolitus ? 'Insólitus' : 'Vantagem') : PREFIXO[origem];
  // Origem que o servidor criar depois: o nome já diz
  if (!prefixo) return nome || 'Outros';
  return nome ? `${prefixo}: ${nome}` : prefixo;
}

const trocada = (formula: string, atributos: Record<string, number>) =>
  formula.replace(/\p{L}[\p{L}\p{N}_]*/gu, (nome) =>
    !(nome in atributos) ? nome : atributos[nome] < 0 ? `(${atributos[nome]})` : String(atributos[nome]));

const conta = (formula: string | null, atributos: Record<string, number> | null, trocar?: boolean) =>
  formula && trocar && atributos
    ? `${formula} = ${trocada(formula, atributos)}`
    : formula
    ? [formula, Object.entries(atributos ?? {}).map(([sigla, v]) => `${sigla} ${v}`).join(', ')]
        .filter(Boolean)
        .join(', com ')
    : undefined;

/** De onde vem um total. `null` quando o servidor não soube dizer. */
export function parcelasDe({ origens, total, pontos, nivel, formula, trocar }: EntradaParcelas): Parcela[] | null {
  if (!origens) {
    const partes: Parcela[] = [
      { rotulo: 'Seus pontos', valor: pontos ?? 0 },
      { rotulo: 'Nível', valor: nivel ?? 0 },
      { rotulo: 'Atributos', valor: formula?.base ?? 0 },
    ];
    const resto = total - partes.reduce((s, p) => s + p.valor, 0);
    return [...partes, { rotulo: 'Outros', valor: resto }].filter((p) => p.valor !== 0);
  }
  if (!origens.length && total !== 0 && !pontos && !formula?.base) return null;

  const lista: Parcela[] = [];
  if (pontos) lista.push({ rotulo: 'Seus pontos', valor: pontos });
  if (formula?.base) {
    const gravada = origens.find((o) => o.origem === 'FORMULA');
    lista.push({
      rotulo: 'Atributos',
      valor: formula.base,
      conta: conta(gravada?.formula ?? null, formula.valores),
    });
  }
  for (const o of origens) {
    if (o.origem === 'PONTOS' && pontos !== undefined) continue;
    if (o.origem === 'FORMULA' && formula) continue;
    lista.push({ rotulo: rotuloDe(o), valor: o.valor, conta: conta(o.formula, o.atributos, trocar) });
  }
  return lista;
}

/** A conta de um número do resumo, pronta para a gaveta */
export function contaDoNumero(
  n: Pick<OrigensDeUmNumero, 'nome' | 'total' | 'origens'>,
  regra?: () => RegraDoBonus | null,
) {
  return {
    nome: n.nome,
    total: n.total,
    parcelas: parcelasDe({ origens: comFormulaZerada(n.origens, regra), total: n.total, trocar: true }),
  };
}

export interface RegraDoBonus {
  formula: string | null | undefined;
  valores: Record<string, number>;
}

/**
 * O servidor não manda parcela zerada. A fórmula que dá zero entra pela regra do jogo, para o
 * jogador ver por quê; como soma zero, a conta continua fechando com o total.
 */
function comFormulaZerada(origens: OrigemValor[], regra?: () => RegraDoBonus | null): OrigemValor[] {
  if (origens.some((o) => o.origem === 'FORMULA')) return origens;
  const { formula, valores } = regra?.() ?? {};
  if (!formula || !valores || baseDoBonus(formula, valores) !== 0) return origens;
  const zerada: OrigemValor = { origem: 'FORMULA', nome: 'Fórmula', valor: 0, insolitus: false, formula, atributos: valores };
  return [zerada, ...origens];
}
