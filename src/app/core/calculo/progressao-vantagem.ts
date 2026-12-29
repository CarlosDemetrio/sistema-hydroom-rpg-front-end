/** O que muda na ficha quando a vantagem sobe de nível, e a escada de todos os níveis. */
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { VantagemEfeito } from '@core/models/vantagem-efeito.model';
import type { Parte } from '@core/services/regras/partes.catalogo';
import { sequenciaDoDado, textoDoDado } from '@shared/components/detalhe/dado-up';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { compilarFormula, executar } from '@shared/components/formula-editor/formula-parser';
import {
  aplicarDistribuicao,
  custoProximoNivel,
  ModoCusto,
  RegrasCalculo,
  SnapshotFicha,
  vidaDoMembro,
} from './calculo-ficha';

export interface Mudanca { nome: string; de: number | string | null; para: number | string; piora: boolean }
export interface Degrau { nivel: number; paga: number | null; total: number | null; da: string[] }
export interface DadosDoJogo {
  dadosProspeccao: { numeroFaces: number; ordemExibicao?: number }[];
  ligada: (parte: Parte) => boolean;
}
/** Outra vantagem da ficha no nível que vale; `itens` são os equipados que o dão */
export interface Outra { config: VantagemConfig; nivel: number; itens?: string[] }

/**
 * Vale o maior entre o comprado e o do item, sem somar: se o item já dá o nível que a compra daria,
 * nada muda agora. Devolve o aviso, ou null quando a compra muda a ficha.
 */
export function jaDadoPeloItem(config: VantagemConfig, comprado: number, outras: Outra[]): string | null {
  const vale = outras.find((o) => o.config.id === config.id);
  const itens = vale?.itens ?? [];
  if (!vale || !itens.length || vale.nivel <= comprado) return null;
  const um = itens.length === 1;
  const nomes = um ? itens[0] : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
  return `Não muda nada agora: ${nomes} já ${um ? 'dá' : 'dão'} o nível ${vale.nivel}. ` +
    `Vale quando ${um ? 'o item sair' : 'os itens saírem'}.`;
}

/** Espelho de calcularValorEfeito do servidor; nível 0 é quem não tem */
export const valorDoEfeito = (e: VantagemEfeito, nivel: number) =>
  nivel === 0 ? 0 : Math.round((e.valorFixo ?? 0) + (e.valorPorNivel ?? 0) * nivel);

const PARTE: Partial<Record<VantagemEfeito['tipoEfeito'], Parte>> = {
  BONUS_APTIDAO: 'APTIDOES',
  BONUS_ESSENCIA: 'ESSENCIA',
  BONUS_VIDA_MEMBRO: 'DANO_MEMBRO',
};

export const efeitosLigados = (config: VantagemConfig, dadosDoJogo: DadosDoJogo) =>
  (config.efeitos ?? []).filter((e) => {
    const parte = PARTE[e.tipoEfeito];
    return !parte || dadosDoJogo.ligada(parte);
  });

/** O nome do que o número muda, ou null quando o efeito não soma número */
export function alvoDoEfeito(e: VantagemEfeito): string | null {
  switch (e.tipoEfeito) {
    case 'BONUS_ATRIBUTO': return e.atributoAlvoNome ?? '(excluído)';
    case 'BONUS_APTIDAO': return e.aptidaoAlvoNome ?? '(excluído)';
    case 'BONUS_DERIVADO': return e.bonusAlvoNome ?? '(excluído)';
    case 'BONUS_VIDA_MEMBRO': return e.membroAlvoNome ?? '(excluído)';
    case 'BONUS_VIDA': return 'Vida';
    case 'BONUS_ESSENCIA': return 'Essência';
    default: return null;
  }
}

const nomeDoDado = (e: VantagemEfeito, config: VantagemConfig) => e.dadoNome || config.nome;

const faces = (texto: string) =>
  [...texto.matchAll(/(\d+)D(\d+)/g)].reduce((s, [, q, f]) => s + Number(q) * Number(f), 0);

/** O maior dos dados de mesmo nome, entre a própria vantagem e as outras da ficha */
function dadoDaFicha(nome: string, donos: Outra[], dadosDoJogo: DadosDoJogo): string | null {
  let melhor: string | null = null;
  for (const { config, nivel } of donos) {
    if (!nivel) continue;
    for (const e of config.efeitos ?? []) {
      if (e.tipoEfeito !== 'DADO_UP' || nomeDoDado(e, config).toLowerCase() !== nome.toLowerCase()) continue;
      const texto = textoDoDado(sequenciaDoDado(e, dadosDoJogo.dadosProspeccao), nivel, !!e.dadoReinicia);
      if (texto && (melhor === null || faces(texto) > faces(melhor))) melhor = texto;
    }
  }
  return melhor;
}

/** A fórmula num nível; 0 para quem não tem, null quando não fecha */
function valorNoNivel(
  formula: string, atributos: SnapshotFicha['atributos'], nivelPersonagem: number, nivelVantagem: number,
): number | null {
  if (!nivelVantagem) return 0;
  const valores: Record<string, number> = {
    ...Object.fromEntries(atributos.filter((a) => a.abreviacao).map((a) => [a.abreviacao as string, a.total])),
    nivel: nivelPersonagem,
    nivel_vantagem: nivelVantagem,
  };
  const { resultado } = executar(compilarFormula(formula, Object.keys(valores)), valores);
  return resultado === undefined ? null : Math.round(resultado);
}

/** Fórmula que soma num bônus: a única que dá para prever aqui */
export const formulaEmBonus = (e: VantagemEfeito) =>
  e.tipoEfeito === 'FORMULA_CUSTOMIZADA' && e.bonusAlvoId != null && e.atributoAlvoId == null && !!e.formula;

export function mudancasDoNivel({ config, de, para, base, regras, outras, dadosDoJogo }: {
  config: VantagemConfig;
  de: number;
  para: number;
  /** Já com comBrutos; null quando a ficha não pôde ser lida */
  base: SnapshotFicha | null;
  regras: RegrasCalculo | null;
  outras: Outra[];
  dadosDoJogo: DadosDoJogo;
}): Mudanca[] {
  const efeitos = efeitosLigados(config, dadosDoJogo);
  const diferencas = efeitos
    .map((e) => ({ e, valor: valorDoEfeito(e, para) - valorDoEfeito(e, de) }))
    .filter((d) => alvoDoEfeito(d.e) !== null && d.valor !== 0);
  const dadosDaqui = efeitos.filter((e) => e.tipoEfeito === 'DADO_UP');

  if (!base || !regras) {
    return [
      ...diferencas.map(({ e, valor }) => ({ nome: alvoDoEfeito(e)!, de: null, para: comSinal(valor), piora: valor < 0 })),
      ...dadosDaqui.flatMap((e) => {
        const texto = dadoDaFicha(nomeDoDado(e, config), [{ config, nivel: para }], dadosDoJogo);
        return texto ? [{ nome: nomeDoDado(e, config), de: null, para: texto, piora: false }] : [];
      }),
    ];
  }

  const soma = (tipo: VantagemEfeito['tipoEfeito'], alvo?: (e: VantagemEfeito) => boolean) =>
    diferencas.filter((d) => d.e.tipoEfeito === tipo && (!alvo || alvo(d.e))).reduce((s, d) => s + d.valor, 0);

  const difVida = soma('BONUS_VIDA');
  const vidaBruta = (base.vida.bruta ?? base.vida.vidaTotal) + difVida;
  const vidaTotal = Math.max(0, vidaBruta);
  const membros = base.vida.membros.map((m) => {
    const porcentagem = regras.porcentagensMembros[m.membroConfigId];
    const dif = soma('BONUS_VIDA_MEMBRO', (e) => e.membroAlvoId === m.membroConfigId);
    if (porcentagem === undefined) return { ...m, vida: Math.max(0, m.vida + dif) };
    const extra = m.vida - vidaDoMembro(base.vida.vidaTotal, porcentagem, 0);
    return { ...m, vida: vidaDoMembro(vidaTotal, porcentagem, extra + dif) };
  });
  const difEssencia = soma('BONUS_ESSENCIA');
  const essenciaBruta = base.essencia && (base.essencia.bruta ?? base.essencia.total) + difEssencia;

  const copia: SnapshotFicha = {
    ...base,
    bonus: base.bonus.map((b) => ({ ...b, total: b.total + soma('BONUS_DERIVADO', (e) => e.bonusAlvoId === b.bonusConfigId) })),
    aptidoes: base.aptidoes.map((a) => ({ ...a, total: a.total + soma('BONUS_APTIDAO', (e) => e.aptidaoAlvoId === a.aptidaoConfigId) })),
    vida: { ...base.vida, bruta: vidaBruta, vidaTotal, membros },
    essencia: base.essencia && { ...base.essencia, bruta: essenciaBruta!, total: Math.max(0, essenciaBruta!) },
  };
  const novosAtributos = Object.fromEntries(base.atributos.flatMap((a) => {
    const dif = soma('BONUS_ATRIBUTO', (e) => e.atributoAlvoId === a.atributoConfigId);
    return dif ? [[a.fichaAtributoId, { base: a.base + dif }]] : [];
  }));
  const depois = aplicarDistribuicao(copia, { atributos: novosAtributos, aptidoes: {} }, regras);

  const nivel = base.nivel ?? 1;
  for (const e of efeitos.filter(formulaEmBonus)) {
    const antes = valorNoNivel(e.formula!, base.atributos, nivel, de);
    const agora = valorNoNivel(e.formula!, depois.atributos, nivel, para);
    if (antes === null || agora === null) continue;
    depois.bonus = depois.bonus.map((b) =>
      b.bonusConfigId === e.bonusAlvoId ? { ...b, total: b.total + agora - antes } : b);
  }

  const diretos = new Set(efeitos.map((e) =>
    e.atributoAlvoId != null && e.tipoEfeito === 'BONUS_ATRIBUTO' ? `atributo:${e.atributoAlvoId}`
    : e.tipoEfeito === 'BONUS_APTIDAO' ? `aptidao:${e.aptidaoAlvoId}`
    : e.tipoEfeito === 'BONUS_DERIVADO' || formulaEmBonus(e) ? `bonus:${e.bonusAlvoId}`
    : e.tipoEfeito === 'BONUS_VIDA' ? 'vida'
    : e.tipoEfeito === 'BONUS_ESSENCIA' ? 'essencia'
    : e.tipoEfeito === 'BONUS_VIDA_MEMBRO' ? `membro:${e.membroAlvoId}`
    : ''));

  const linhas: { chave: string; nome: string; de: number; para: number }[] = [
    ...base.atributos.map((a, i) => ({ chave: `atributo:${a.atributoConfigId}`, nome: a.nome, de: a.total, para: depois.atributos[i].total })),
    ...base.aptidoes.map((a, i) => ({ chave: `aptidao:${a.aptidaoConfigId}`, nome: a.aptidaoNome, de: a.total, para: depois.aptidoes[i].total })),
    ...base.bonus.map((b, i) => ({ chave: `bonus:${b.bonusConfigId}`, nome: b.nome, de: b.total, para: depois.bonus[i].total })),
    { chave: 'vida', nome: 'Vida', de: base.vida.vidaTotal, para: depois.vida.vidaTotal },
    ...(base.essencia && dadosDoJogo.ligada('ESSENCIA')
      ? [{ chave: 'essencia', nome: 'Essência', de: base.essencia.total, para: depois.essencia!.total }] : []),
    ...base.vida.membros
      .map((m, i) => ({ chave: `membro:${m.membroConfigId}`, nome: m.nome, de: m.vida, para: depois.vida.membros[i].vida }))
      .filter((m) => diretos.has(m.chave)),
  ];
  const mudadas = linhas
    .filter((l) => l.de !== l.para && (dadosDoJogo.ligada('APTIDOES') || !l.chave.startsWith('aptidao:')))
    .sort((a, b) => Number(diretos.has(b.chave)) - Number(diretos.has(a.chave)))
    .map(({ nome, de, para }) => ({ nome, de, para, piora: para < de }));

  const dadosMudados = [...new Map(dadosDaqui.map((e) => [nomeDoDado(e, config).toLowerCase(), nomeDoDado(e, config)])).values()]
    .flatMap((nome) => {
      const antes = dadoDaFicha(nome, [{ config, nivel: de }, ...outras], dadosDoJogo);
      const agora = dadoDaFicha(nome, [{ config, nivel: para }, ...outras], dadosDoJogo);
      return agora && antes !== agora ? [{ nome, de: antes, para: agora, piora: false }] : [];
    });

  return [...mudadas, ...dadosMudados];
}

/** O efeito que não soma número, em texto */
function textoSemNumero(e: VantagemEfeito): string[] {
  const alvo = e.atributoAlvoNome ?? e.bonusAlvoNome;
  if (e.formula && alvo) return [`Soma ${e.formula} em ${alvo}`];
  return e.descricaoEfeito ? [e.descricaoEfeito] : [];
}

/** O que o próximo nível faz e a tela não sabe contar: vai em texto */
export function efeitosSemNumero(config: VantagemConfig, base: SnapshotFicha | null, dadosDoJogo: DadosDoJogo): string[] {
  return efeitosLigados(config, dadosDoJogo)
    .filter((e) => alvoDoEfeito(e) === null && e.tipoEfeito !== 'DADO_UP' && !formulaPrevista(e, base))
    .flatMap(textoSemNumero);
}

/** Há número em algum efeito, mude ele neste nível ou não */
export function temEfeitoNumerico(config: VantagemConfig, base: SnapshotFicha | null, dadosDoJogo: DadosDoJogo): boolean {
  return efeitosLigados(config, dadosDoJogo).some((e) =>
    e.tipoEfeito === 'DADO_UP'
      ? sequenciaDoDado(e, dadosDoJogo.dadosProspeccao).length > 0
      : alvoDoEfeito(e) !== null ? !!(e.valorFixo || e.valorPorNivel) : formulaPrevista(e, base));
}

const formulaPrevista = (e: VantagemEfeito, base: SnapshotFicha | null) =>
  !!base && formulaEmBonus(e) && valorNoNivel(e.formula!, base.atributos, base.nivel ?? 1, 1) !== null;

/** O que a vantagem dá estando num nível, sem olhar a ficha */
export function oQueDa(config: VantagemConfig, nivel: number, dadosDoJogo: DadosDoJogo): string[] {
  return efeitosLigados(config, dadosDoJogo).flatMap((e) => {
    const alvo = alvoDoEfeito(e);
    if (alvo !== null) {
      const valor = valorDoEfeito(e, nivel);
      return valor ? [`${comSinal(valor)} ${alvo}`] : [];
    }
    if (e.tipoEfeito === 'DADO_UP') {
      const texto = textoDoDado(sequenciaDoDado(e, dadosDoJogo.dadosProspeccao), nivel, !!e.dadoReinicia);
      return texto ? [`${e.dadoNome || 'Dado'} ${texto}`] : [];
    }
    return textoSemNumero(e);
  });
}

/** Um degrau por nível; o custo só do próximo em diante, a partir do que a ficha já pagou */
export function escada({ config, nivelAtual, custoPago, modo, dadosDoJogo }: {
  config: VantagemConfig;
  nivelAtual: number;
  custoPago: number;
  modo: ModoCusto;
  dadosDoJogo: DadosDoJogo;
}): Degrau[] {
  let pago: number | null = custoPago;
  return Array.from({ length: config.nivelMaximo }, (_, i) => {
    const nivel = i + 1;
    let paga: number | null = null;
    if (nivel > nivelAtual && pago !== null) {
      paga = custoProximoNivel({
        formula: config.formulaCusto, custoBase: 0, nivelAtual: nivel - 1, custoPago: pago, modo,
        tipo: config.tipoVantagem,
      });
      pago = paga === null ? null : pago + paga;
    }
    return { nivel, paga, total: paga === null ? null : pago, da: oQueDa(config, nivel, dadosDoJogo) };
  });
}
