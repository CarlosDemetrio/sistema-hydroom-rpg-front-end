/**
 * Parser das fórmulas do jogo, espelhando o FormulaEvaluatorService do back
 * (exp4j + min/max): mesma precedência, siglas sem diferença de maiúsculas,
 * funções só em minúsculas ou em maiúsculas. Não usa eval nem Function.
 */

export type Calculo = (valores: Record<string, number>) => number;

export interface FormulaCompilada {
  calcular?: Calculo;
  /** Siglas usadas, com a grafia declarada, na ordem em que aparecem. */
  usadas: string[];
  erro?: string;
}

export interface AvaliacaoResult {
  ok: boolean;
  resultado?: number;
  erro?: string;
}

export const DIVIDE_POR_ZERO = 'Divide por zero.';

const FUNCOES: Record<string, { args: number; aplicar: (...a: number[]) => number }> = {
  min: { args: 2, aplicar: Math.min },
  max: { args: 2, aplicar: Math.max },
  floor: { args: 1, aplicar: Math.floor },
  ceil: { args: 1, aplicar: Math.ceil },
  abs: { args: 1, aplicar: Math.abs },
  sqrt: { args: 1, aplicar: Math.sqrt },
};

/** Nomes que o sistema conhece, mas que nem todo cálculo recebe. */
const NOMES_DO_SISTEMA = ['total', 'nivel', 'base', 'custo_base', 'nivel_vantagem'];

interface No {
  calc: Calculo;
  constante: boolean;
}

class ErroDeFormula extends Error {}

function falhar(mensagem: string): never {
  throw new ErroDeFormula(mensagem);
}

export function compilarFormula(formula: string, siglas: string[]): FormulaCompilada {
  const tokens = formula.match(/\d+(?:\.\d+)?|\.\d+|[\p{L}_][\p{L}\p{N}_]*|\S/gu) ?? [];
  const porNome = new Map(siglas.map((s) => [s.toLowerCase(), s]));
  const usadas = new Set<string>();
  let pos = 0;

  const atual = (): string | undefined => tokens[pos];
  const ehNumero = (t: string) => /^\.?\d/.test(t);
  const ehNome = (t: string) => /^[\p{L}_]/u.test(t);

  const binario = (op: string, a: No, b: No): No => {
    if ((op === '/' || op === '%') && b.constante && b.calc({}) === 0) falhar(DIVIDE_POR_ZERO);
    const contas: Record<string, (x: number, y: number) => number> = {
      '+': (x, y) => x + y,
      '-': (x, y) => x - y,
      '*': (x, y) => x * y,
      '/': (x, y) => x / y,
      '%': (x, y) => x % y,
      '^': (x, y) => x ** y,
    };
    const conta = contas[op];
    return { calc: (v) => conta(a.calc(v), b.calc(v)), constante: a.constante && b.constante };
  };

  const soma = (): No => {
    let no = produto();
    while (atual() === '+' || atual() === '-') {
      const op = tokens[pos++];
      no = binario(op, no, produto());
    }
    return no;
  };

  const produto = (): No => {
    let no = sinal();
    while (atual() === '*' || atual() === '/' || atual() === '%') {
      const op = tokens[pos++];
      no = binario(op, no, sinal());
    }
    return no;
  };

  const sinal = (): No => {
    const t = atual();
    // Dois sinais de mais seguidos são quase sempre erro de digitação.
    if (t === '+' && tokens[pos - 1] === '+') falhar('Falta um número entre os dois +.');
    if (t === '-' || t === '+') {
      pos++;
      const no = sinal();
      return t === '-' ? { calc: (v) => -no.calc(v), constante: no.constante } : no;
    }
    return potencia();
  };

  const potencia = (): No => {
    const no = valor();
    if (atual() !== '^') return no;
    pos++;
    return binario('^', no, sinal());
  };

  const valor = (): No => {
    const t = atual();
    const anterior = tokens[pos - 1];

    if (t === undefined) {
      if (anterior === undefined) falhar('Escreva a fórmula.');
      if (anterior === '(') falhar('Falta fechar um parêntese.');
      falhar(`Falta um número depois do ${anterior}.`);
    }
    pos++;

    if (ehNumero(t)) {
      const n = Number(t);
      return { calc: () => n, constante: true };
    }
    if (t === '(') {
      const no = soma();
      fechar();
      return no;
    }
    if (ehNome(t)) return nome(t);
    if ('*/%^,'.includes(t)) falhar(`Falta um número antes do ${t}.`);
    if (t === ')') falhar('Falta um número antes do ).');
    return falhar(`O caractere ${t} não é aceito na fórmula.`);
  };

  const fechar = (): void => {
    const t = atual();
    if (t === ')') {
      pos++;
      return;
    }
    if (t === undefined) falhar('Falta fechar um parêntese.');
    sobrou(t);
  };

  const sobrou = (t: string): never => {
    if (t === ',') falhar('Use ponto nos números decimais (1.5), não vírgula.');
    if (t === ')') falhar('Há um ) sem o ( correspondente.');
    if (ehNumero(t) || ehNome(t) || t === '(') falhar(`Falta um sinal entre ${tokens[pos - 1]} e ${t}.`);
    return falhar(`O caractere ${t} não é aceito na fórmula.`);
  };

  const nome = (t: string): No => {
    const funcao = t === t.toLowerCase() || t === t.toUpperCase() ? FUNCOES[t.toLowerCase()] : undefined;
    const sigla = porNome.get(t.toLowerCase());

    // Como no back, nome seguido de parêntese é função, mesmo que exista sigla igual.
    if (atual() === '(' && funcao) return chamada(t.toLowerCase(), funcao);
    if (sigla) {
      usadas.add(sigla);
      return { calc: (v) => v[sigla], constante: false };
    }
    if (funcao) falhar(`Depois de ${t} vem um parêntese.`);
    if (NOMES_DO_SISTEMA.includes(t.toLowerCase())) falhar(`${t} não pode ser usado nesta fórmula.`);
    if (atual() === '(') falhar(`A função ${t} não existe. Use min, max, floor, ceil, abs ou sqrt.`);
    return falhar(`A sigla ${t} não existe neste jogo.`);
  };

  const chamada = (nomeFuncao: string, funcao: (typeof FUNCOES)[string]): No => {
    const aridade =
      funcao.args === 1
        ? `${nomeFuncao} recebe 1 valor.`
        : `${nomeFuncao} precisa de ${funcao.args} valores separados por vírgula.`;
    pos++; // (
    const args = [soma()];
    while (atual() === ',') {
      pos++;
      args.push(soma());
    }
    if (atual() === ')' && args.length !== funcao.args) falhar(aridade);
    fechar();
    return {
      calc: (v) => funcao.aplicar(...args.map((a) => a.calc(v))),
      constante: args.every((a) => a.constante),
    };
  };

  try {
    const raiz = soma();
    const resto = atual();
    if (resto !== undefined) sobrou(resto);
    return { calcular: raiz.calc, usadas: [...usadas] };
  } catch (e) {
    if (e instanceof ErroDeFormula) return { erro: e.message, usadas: [...usadas] };
    throw e;
  }
}

export function executar(
  compilada: FormulaCompilada,
  valores: Record<string, number>,
): AvaliacaoResult {
  if (!compilada.calcular) return { ok: false, erro: compilada.erro };
  const bruto = compilada.calcular(valores);
  if (!Number.isFinite(bruto)) return { ok: false, erro: DIVIDE_POR_ZERO };
  // Mesmo arredondamento do back: 2 casas.
  return { ok: true, resultado: Math.round(bruto * 100) / 100 };
}

export function avaliarFormula(formula: string, valores: Record<string, number>): AvaliacaoResult {
  return executar(compilarFormula(formula, Object.keys(valores)), valores);
}
