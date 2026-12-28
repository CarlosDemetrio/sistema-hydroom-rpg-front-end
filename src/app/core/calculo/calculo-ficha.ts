/**
 * Cálculos da ficha para a tela responder na hora. O servidor tem a palavra final;
 * os casos de casos-calculo.json mantêm os dois lados iguais.
 *
 * Efeitos de vantagem, item, raça e classe não são refeitos aqui: já vêm somados
 * no snapshot do servidor, e só a diferença é aplicada sobre ele.
 */
import type { OrigemValor } from '../models/ficha.model';
import { compilarFormula, executar } from '../../shared/components/formula-editor/formula-parser';

export type ModoCusto = 'TOTAL' | 'POR_NIVEL';

/** Espelho do FichaPreviewResponse do back, mais as aptidões e os valores atuais. */
export interface SnapshotFicha {
  fichaId: number;
  nivel: number | null;
  xp: number | null;
  rascunho?: boolean;
  atributos: {
    fichaAtributoId: number;
    atributoConfigId: number;
    nome: string;
    abreviacao: string | null;
    base: number;
    nivel: number;
    outros: number;
    total: number;
    ajuste?: number | null;
    impeto: number;
  }[];
  aptidoes: {
    id: number;
    aptidaoConfigId: number;
    aptidaoNome: string;
    base: number;
    sorte: number;
    classe: number;
    total: number;
    ajuste?: number | null;
  }[];
  bonus: {
    fichaBonusId: number;
    bonusConfigId: number;
    nome: string;
    sigla: string | null;
    base: number;
    vantagens: number;
    classe: number;
    itens: number;
    gloria: number;
    outros: number;
    total: number;
    ajuste?: number | null;
  }[];
  vida: {
    vt: number;
    outros: number;
    vidaTotal: number;
    /** Antes do corte em zero; vem do resumo */
    bruta?: number;
    ajuste?: number | null;
    vidaAtual?: number;
    membros: {
      fichaVidaMembroId: number;
      membroConfigId: number;
      nome: string;
      vida: number;
      danoRecebido?: number;
      perdido?: boolean;
    }[];
  };
  /** Essência e ameaça vêm `null` quando o Mestre as desligou */
  essencia: { vantagens: number; outros: number; total: number; bruta?: number; ajuste?: number | null; essenciaAtual?: number } | null;
  ameaca: { itens: number; titulos: number; renascimentos: number; outros: number; total: number; ajuste?: number | null } | null;
}

/** O que das regras do jogo os cálculos precisam. As chaves são os ids das configurações. */
export interface RegrasCalculo {
  atributoVidaId: number | null;
  atributoEssenciaId: number | null;
  formulasImpeto: Record<number, string | null>;
  formulasBonus: Record<number, string | null>;
  porcentagensMembros: Record<number, number>;
}

/** Valores novos, com as chaves FichaAtributo.id e FichaAptidao.id (como no preview). */
export interface MudancasDistribuicao {
  atributos: Record<number, { base?: number; nivel?: number }>;
  aptidoes: Record<number, number>;
}

export function arred2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Como no back, fórmula ausente ou com erro vale 0. */
export function valorDaFormula(
  formula: string | null | undefined,
  valores: Record<string, number>,
): number {
  return executar(compilarFormula(formula ?? '', Object.keys(valores)), valores).resultado ?? 0;
}

export function baseDoBonus(
  formula: string | null | undefined,
  valores: Record<string, number>,
): number {
  return Math.round(valorDaFormula(formula, valores));
}

/** Quanto das parcelas de um número vem de cada um destes tipos de origem. */
export function somaDasOrigens(origens: OrigemValor[] | undefined, ...tipos: OrigemValor['origem'][]): number {
  return (origens ?? []).reduce((s, o) => s + (tipos.includes(o.origem) ? o.valor : 0), 0);
}

export function atributoTotal(p: { base: number; nivel: number; outros: number; ajuste?: number | null }): number {
  return p.base + p.nivel + p.outros + (p.ajuste ?? 0);
}

export function aptidaoTotal(p: {
  base: number;
  sorte: number;
  classe: number;
  outros: number;
  ajuste?: number | null;
}): number {
  return p.base + p.sorte + p.classe + p.outros + (p.ajuste ?? 0);
}

export function bonusTotal(p: {
  base: number;
  vantagens: number;
  classe: number;
  itens: number;
  gloria: number;
  outros: number;
  ajuste?: number | null;
}): number {
  return p.base + p.vantagens + p.classe + p.itens + p.gloria + p.outros + (p.ajuste ?? 0);
}

export function vidaTotal(p: {
  vig: number;
  nivel: number;
  vt: number;
  itens: number;
  renascimentos: number;
  outros: number;
  ajuste?: number | null;
  inicial?: number | null;
}): number {
  return Math.max(
    0,
    p.vig + p.nivel + p.vt + p.itens + p.renascimentos + p.outros + (p.ajuste ?? 0) + (p.inicial ?? 0),
  );
}

/** A porcentagem entra como inteiro: 100 * 0.29 em ponto flutuante daria 28. */
export function vidaDoMembro(vidaTotal: number, porcentagem: number, bonus: number): number {
  return Math.max(0, Math.floor((vidaTotal * Math.round(porcentagem * 100)) / 100) + bonus);
}

const baseDaEssencia = (vig: number, sab: number) => Math.floor((vig + sab) / 2);

export function essenciaTotal(p: {
  vig: number;
  sab: number;
  nivel: number;
  renascimentos: number;
  vantagens: number;
  itens: number;
  outros: number;
  ajuste?: number | null;
}): number {
  return Math.max(
    0,
    baseDaEssencia(p.vig, p.sab) +
      p.nivel +
      p.renascimentos +
      p.vantagens +
      p.itens +
      p.outros +
      (p.ajuste ?? 0),
  );
}

export function ameacaDasEtapas(p: {
  renascimentos: number;
  ascensoes: number;
  porRenascimento: number;
  porAscensao: number;
}): number {
  return p.renascimentos * p.porRenascimento + p.ascensoes * p.porAscensao;
}

export function ameacaTotal(p: {
  nivel: number;
  itens: number;
  titulos: number;
  renascimentos: number;
  outros: number;
  ajuste?: number | null;
}): number {
  return Math.max(0, p.nivel + p.itens + p.titulos + p.renascimentos + p.outros + (p.ajuste ?? 0));
}

/**
 * Pontos que a vantagem custa no total até o nível dado; null se não der para calcular.
 * TOTAL: a fórmula dá esse custo. POR_NIVEL: ela dá o de cada nível, e eles somam.
 */
export function custoVantagem(p: {
  formula: string | null | undefined;
  custoBase: number | null | undefined;
  nivel: number;
  modo: ModoCusto;
}): number | null {
  const compilada = compilarFormula(p.formula ?? '', ['custo_base', 'nivel_vantagem', 'nivel']);
  let soma = 0;
  for (let nivel = p.modo === 'TOTAL' ? p.nivel : 1; nivel <= p.nivel; nivel++) {
    const valores = { custo_base: p.custoBase ?? 0, nivel_vantagem: nivel, nivel };
    const { resultado } = executar(compilada, valores, true);
    if (resultado === undefined) return null;
    soma += resultado;
  }
  return soma;
}

/**
 * Vida atual depois de gravar, como o vidaAtualAposGravar do back: valor informado é o final (até o
 * total); sem ele, o dano novo sai da vida atual (negativo devolve), entre zero e o total.
 */
export function vidaAtualAposGravar(p: {
  vidaTotal: number;
  vidaAtual: number;
  informada: number | null;
  danoNovo: number;
}): number {
  if (p.informada !== null) return Math.min(p.informada, p.vidaTotal);
  return Math.max(0, Math.min(p.vidaTotal, p.vidaAtual - p.danoNovo));
}

/** Membro perdido: tem vida e o dano chegou nela */
export function membroPerdido(vida: number, dano: number): boolean {
  return vida > 0 && dano >= vida;
}

/**
 * Golpe (negativo) ou cura (positivo) numa parte, como o golpeNoMembro do back: o que mudou nela,
 * o dano a gravar e o que vai para a vida.
 */
export function golpeNoMembro(vida: number, dano: number, valor: number, continua: boolean) {
  const cheia = Math.max(0, vida);
  const efetivo = Math.min(Math.max(0, dano), cheia);
  if (valor < 0) {
    const entra = Math.min(-valor, cheia - efetivo);
    return { membro: entra ? -entra : 0, danoNovo: dano + entra, naVida: continua ? valor : entra ? -entra : 0 };
  }
  const volta = Math.min(valor, efetivo);
  return { membro: volta, danoNovo: volta ? efetivo - volta : dano, naVida: volta };
}

/** Vida ou essência atual depois que o total muda, como o ajustarAtual do back. */
function ajustarAtual(rascunho: boolean, atual: number, antes: number, depois: number): number {
  if (!rascunho) return Math.min(atual, depois);
  const perdido = Math.max(0, antes - atual);
  return Math.max(0, depois - perdido);
}

/** Junta à prévia o total antes do corte em zero, que só o resumo manda (servidor antigo não manda). */
export function comBrutos<T extends { vida: object; essencia?: object | null }>(
  previa: T,
  resumo: { vidaBruta?: number; essenciaBruta?: number | null },
): T {
  return {
    ...previa,
    vida: { ...previa.vida, bruta: resumo.vidaBruta },
    essencia: previa.essencia && { ...previa.essencia, bruta: resumo.essenciaBruta ?? undefined },
  };
}

export function aplicarDistribuicao(
  base: SnapshotFicha,
  mudancas: MudancasDistribuicao,
  regras: RegrasCalculo,
): SnapshotFicha {
  const atributos = base.atributos.map((a) => {
    const mudanca = mudancas.atributos[a.fichaAtributoId];
    const novaBase = mudanca?.base ?? a.base;
    const novoNivel = mudanca?.nivel ?? a.nivel;
    const total = a.total + (novaBase - a.base) + (novoNivel - a.nivel);
    const impeto =
      total === a.total
        ? a.impeto
        : valorDaFormula(regras.formulasImpeto[a.atributoConfigId], { total });
    return { ...a, base: novaBase, nivel: novoNivel, total, impeto };
  });

  const aptidoes = base.aptidoes.map((a) => {
    const novaBase = mudancas.aptidoes[a.id] ?? a.base;
    return { ...a, base: novaBase, total: a.total + novaBase - a.base };
  });

  const variaveis = (lista: SnapshotFicha['atributos']): Record<string, number> => ({
    ...Object.fromEntries(
      lista.filter((a) => a.abreviacao).map((a) => [a.abreviacao as string, a.total]),
    ),
    nivel: base.nivel ?? 1,
  });
  const antes = variaveis(base.atributos);
  const depois = variaveis(atributos);
  // O que passa da fórmula (vantagem, item, classe) fica como o servidor mandou.
  const bonus = base.bonus.map((b) => {
    const formula = regras.formulasBonus[b.bonusConfigId];
    const variacao = baseDoBonus(formula, depois) - baseDoBonus(formula, antes);
    return { ...b, base: b.base + variacao, total: b.total + variacao };
  });

  const total = (lista: SnapshotFicha['atributos'], configId: number | null) =>
    lista.find((a) => a.atributoConfigId === configId)?.total ?? 0;
  const { atributoVidaId: vidaId, atributoEssenciaId: essenciaId } = regras;

  // O total vem cortado em zero. Sem o bruto do resumo (servidor antigo), ele é refeito com as
  // partes que o preview manda (equipamento e renascimento não vêm: com os dois em zero é exato)
  const bruto = (cortado: number, partes: number) => (cortado > 0 ? cortado : Math.min(0, partes));
  const vidaBruta = base.vida.bruta ?? bruto(
    base.vida.vidaTotal,
    total(base.atributos, vidaId) + (base.nivel ?? 1) + base.vida.vt + base.vida.outros + (base.vida.ajuste ?? 0),
  );
  const vidaTotalNova = Math.max(0, vidaBruta + total(atributos, vidaId) - total(base.atributos, vidaId));
  const membros = base.vida.membros.map((m) => {
    const porcentagem = regras.porcentagensMembros[m.membroConfigId];
    let vida = m.vida;
    if (porcentagem !== undefined) {
      const extra = m.vida - vidaDoMembro(base.vida.vidaTotal, porcentagem, 0);
      vida = vidaDoMembro(vidaTotalNova, porcentagem, extra);
    }
    const membro = { ...m, vida };
    if (m.danoRecebido !== undefined) membro.perdido = membroPerdido(vida, m.danoRecebido);
    return membro;
  });

  const rascunho = base.rascunho === true;
  const vida = { ...base.vida, vidaTotal: vidaTotalNova, membros };
  if (base.vida.vidaAtual !== undefined) {
    vida.vidaAtual = ajustarAtual(
      rascunho,
      base.vida.vidaAtual,
      base.vida.vidaTotal,
      vidaTotalNova,
    );
  }
  let essencia = base.essencia;
  if (base.essencia) {
    const essenciaBruta = base.essencia.bruta ?? bruto(
      base.essencia.total,
      baseDaEssencia(total(base.atributos, vidaId), total(base.atributos, essenciaId)) +
        (base.nivel ?? 1) + base.essencia.vantagens + base.essencia.outros + (base.essencia.ajuste ?? 0),
    );
    const essenciaNova = Math.max(
      0,
      essenciaBruta +
        baseDaEssencia(total(atributos, vidaId), total(atributos, essenciaId)) -
        baseDaEssencia(total(base.atributos, vidaId), total(base.atributos, essenciaId)),
    );
    essencia = { ...base.essencia, total: essenciaNova };
    if (base.essencia.essenciaAtual !== undefined) {
      essencia.essenciaAtual = ajustarAtual(
        rascunho,
        base.essencia.essenciaAtual,
        base.essencia.total,
        essenciaNova,
      );
    }
  }

  return { ...base, atributos, aptidoes, bonus, vida, essencia };
}

const somar = (valores: number[]) => valores.reduce((a, b) => a + b, 0);

/**
 * Saldo do servidor menos o que mudou na tela; pode ser negativo.
 * Com semLimites (NPC) não há saldo: null.
 */
export function saldoDePontos(
  saldoServidor: number,
  valoresNoServidor: number[],
  valoresNaTela: number[],
  semLimites = false,
): number | null {
  if (semLimites) return null;
  return saldoServidor - (somar(valoresNaTela) - somar(valoresNoServidor));
}

/** adicionados são os pontos ainda não salvos em base ou nivel. */
export function cabeNoTeto(
  valores: { base: number; nivel: number; adicionados: number },
  limitador: number | null | undefined,
  semLimites = false,
): boolean {
  if (semLimites || limitador == null) return true;
  return valores.base + valores.nivel + valores.adicionados <= limitador;
}

/** Título, desvantagem e Insólitus podem custar 0; vantagem comum, nunca */
const custoMinimo = (tipo: string | null | undefined) => (!tipo || tipo === 'VANTAGEM' ? 1 : 0);

interface FormulaDeCusto {
  formula: string | null | undefined;
  custoBase: number | null | undefined;
  modo: ModoCusto;
  /** Sem ele, vantagem comum */
  tipo?: string | null;
}

/**
 * Como no back: o preço do próximo nível. POR_NIVEL: só o dele, f(n+1). TOTAL: a
 * diferença para o custoPago da ficha (0 em vantagem dada). Vantagem comum custa ao menos 1.
 * nivelAtual 0 é quem ainda não a tem.
 * Não olha o nível máximo; null se a fórmula falhar.
 */
export function custoProximoNivel(p: FormulaDeCusto & { nivelAtual: number; custoPago: number }): number | null {
  // O modo TOTAL de custoVantagem é a fórmula num nível só
  const proximo = custoVantagem({ ...p, nivel: p.nivelAtual + 1, modo: 'TOTAL' });
  if (proximo === null) return null;
  const preco = p.modo === 'POR_NIVEL' || p.nivelAtual === 0 ? proximo : proximo - p.custoPago;
  return Math.max(custoMinimo(p.tipo), preco);
}

/**
 * O que fica pago ao baixar para `nivel`: o preço até ali, e nunca mais do que foi pago.
 * `primeiroPago` é 2 quando o nível 1 veio de graça. null se a fórmula falhar.
 */
export function custoAposBaixar(
  p: FormulaDeCusto & { nivel: number; custoPago: number; primeiroPago: number },
): number | null {
  if (p.custoPago === 0) return 0;
  let ate = 0;
  for (let nivel = p.primeiroPago; nivel <= p.nivel; nivel++) {
    const paga = custoProximoNivel({ ...p, nivelAtual: nivel - 1, custoPago: ate });
    if (paga === null) return null;
    ate += paga;
  }
  return Math.min(p.custoPago, ate);
}
