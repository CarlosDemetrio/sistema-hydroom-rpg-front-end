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

const um = (f: (x: number) => number) => ({ args: 1, aplicar: f });
const dois = (f: (x: number, y: number) => number) => ({ args: 2, aplicar: f });

/** min e max do back mais as funções nativas do exp4j 0.4.8. */
const FUNCOES: Record<string, { args: number; aplicar: (...a: number[]) => number }> = {
  min: dois(Math.min),
  max: dois(Math.max),
  pow: dois(Math.pow),
  floor: um(Math.floor),
  ceil: um(Math.ceil),
  abs: um(Math.abs),
  sqrt: um(Math.sqrt),
  cbrt: um(Math.cbrt),
  signum: um(Math.sign),
  exp: um(Math.exp),
  expm1: um(Math.expm1),
  log: um(Math.log),
  log1p: um(Math.log1p),
  log10: um(Math.log10),
  log2: um(Math.log2),
  sin: um(Math.sin),
  cos: um(Math.cos),
  tan: um(Math.tan),
  cot: um((x) => {
    const t = Math.tan(x);
    return t === 0 ? falhar(DIVIDE_POR_ZERO) : 1 / t;
  }),
  asin: um(Math.asin),
  acos: um(Math.acos),
  atan: um(Math.atan),
  sinh: um(Math.sinh),
  cosh: um(Math.cosh),
  tanh: um(Math.tanh),
};

/** O back só aceita estas em maiúsculas; as demais, apenas em minúsculas. */
const ACEITAM_MAIUSCULAS = ['min', 'max', 'abs', 'sqrt', 'ceil', 'floor'];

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
    const divide = op === '/' || op === '%';
    if (divide && b.constante && b.calc({}) === 0) falhar(DIVIDE_POR_ZERO);
    const contas: Record<string, (x: number, y: number) => number> = {
      '+': (x, y) => x + y,
      '-': (x, y) => x - y,
      '*': (x, y) => x * y,
      '/': (x, y) => x / y,
      '%': (x, y) => x % y,
      '^': (x, y) => x ** y,
    };
    const conta = contas[op];
    const calc: Calculo = (v) => {
      const x = a.calc(v);
      const y = b.calc(v);
      // Como no back, falha na hora: min() ou outra divisão não podem esconder o erro.
      if (divide && y === 0) falhar(DIVIDE_POR_ZERO);
      return conta(x, y);
    };
    return { calc, constante: a.constante && b.constante };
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
    if (ehNumero(t) || ehNome(t) || t === '(') {
      falhar(`Falta um sinal entre ${tokens[pos - 1]} e ${t}. Para multiplicar, use *.`);
    }
    return falhar(`O caractere ${t} não é aceito na fórmula.`);
  };

  const nome = (t: string): No => {
    const minusculo = t.toLowerCase();
    const grafiaAceita =
      t === minusculo || (t === t.toUpperCase() && ACEITAM_MAIUSCULAS.includes(minusculo));
    const funcao = grafiaAceita && Object.hasOwn(FUNCOES, minusculo) ? FUNCOES[minusculo] : undefined;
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
  paraCima = false,
): AvaliacaoResult {
  if (!compilada.calcular) return { ok: false, erro: compilada.erro };
  let bruto: number;
  try {
    bruto = compilada.calcular(valores);
  } catch (e) {
    if (e instanceof ErroDeFormula) return { ok: false, erro: e.message };
    throw e;
  }
  // No back, Math.round(NaN) dá 0 (ex.: sqrt(-1)).
  if (Number.isNaN(bruto)) return { ok: true, resultado: 0 };
  if (!Number.isFinite(bruto)) return { ok: false, erro: 'O resultado é grande demais.' };
  // Mesmo arredondamento do back: 2 casas e, no custo, para cima. O + 0 evita "-0".
  const duasCasas = Math.round(bruto * 100) / 100;
  return { ok: true, resultado: (paraCima ? Math.ceil(duasCasas) : duasCasas) + 0 };
}

export function avaliarFormula(formula: string, valores: Record<string, number>): AvaliacaoResult {
  return executar(compilarFormula(formula, Object.keys(valores)), valores);
}
