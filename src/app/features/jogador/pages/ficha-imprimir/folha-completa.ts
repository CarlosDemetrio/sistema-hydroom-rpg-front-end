/**
 * A folha Completa: um espaço para cada origem e o total. As parcelas são as do cálculo do servidor
 * (`resumo.origens`), com os nomes das telas da ficha. A preenchida e a vazia dão o mesmo formato;
 * na vazia, todo valor é texto vazio.
 */
import { vidaDoMembro } from '@core/calculo/calculo-ficha';
import { FichaAptidaoResponse, OrigemValor, OrigensDeUmNumero } from '@core/models/ficha.model';
import { Parte } from '@core/services/regras/partes-jogo.service';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { menos } from '@shared/sinal-de-menos';
import { contaDaEssencia, type FichaEmBranco } from './ficha-em-branco';
import type { Folha, Leituras } from './folha';

export interface AtributoNaConta {
  nome: string;
  sigla: string;
  total: string;
  impeto: string;
  /** Só na vazia: é com ela que se faz a conta à mão */
  formulaImpeto?: string;
  valores: string[];
}
export interface LinhaDeConta {
  nome: string;
  formula?: string;
  valores: string[];
  total: string;
}
export interface Medida {
  nome: string;
  essencia: boolean;
  total: string;
  parcelas: { rotulo: string; valor: string }[];
}
export interface FolhaCompleta {
  atributos: { rotulos: string[]; grupos: AtributoNaConta[][] };
  medidas: Medida[];
  partes: { nome: string; porcentagem: string; vida: string }[];
  bonus: { rotulos: string[]; linhas: LinhaDeConta[] };
  aptidoes: { tipo: string; linhas: LinhaDeConta[] }[];
}

type Ligada = (parte: Parte) => boolean;
type Origem = OrigemValor['origem'];
interface Parcela {
  rotulo: string;
  e: (o: OrigemValor) => boolean;
}

const da = (rotulo: string, origem: Origem): Parcela => ({ rotulo, e: (o) => o.origem === origem });
/** O que entra no pé de toda conta, menos o "Outros", que é sempre o que sobra */
const temporarias = (ligada: Ligada): Parcela[] => [
  da('Ajuste do Mestre', 'AJUSTE'),
  ...(ligada('CONDICOES') ? [da('Condição', 'CONDICAO')] : []),
];
const doPersonagem = [da('Vantagem', 'VANTAGEM'), da('Equipamento', 'ITEM')];

const dosAtributos = (ligada: Ligada): Parcela[] =>
  [da('Pontos', 'PONTOS'), da('Nível', 'NIVEL'), da('Raça', 'RACA'), ...doPersonagem, ...temporarias(ligada)];

const dosBonus = (ligada: Ligada): Parcela[] => [
  da('Fórmula', 'FORMULA'), da('Classe', 'CLASSE'), ...doPersonagem,
  // A Glória vem dos renascimentos: sem eles, o jogo não a usa
  ...(ligada('RENASCIMENTO') ? [da('Glória', 'GLORIA')] : []),
  ...temporarias(ligada),
];

const daMedida = (formula: string, ligada: Ligada): Parcela[] => [
  da(formula, 'FORMULA'), da('Nível', 'NIVEL'), ...doPersonagem,
  ...(ligada('RENASCIMENTO')
    ? [{ rotulo: 'Renascimentos', e: (o: OrigemValor) => o.origem === 'OUTROS' && ['Renascimentos', 'Ascensões'].includes(o.nome) }]
    : []),
  ...temporarias(ligada),
];

const rotulos = (parcelas: Parcela[]) => [...parcelas.map((p) => p.rotulo), 'Outros'];

/** Zero sai com traço; a primeira parcela é a base da conta e vai sem o sinal de mais */
const escrever = (valores: number[]) => valores.map((v, i) => (v === 0 ? '—' : i ? comSinal(v) : menos(v)));

/** Uma casa por parcela e o que sobrar em "Outros": a linha sempre soma o total */
function repartir(total: number, origens: OrigemValor[], parcelas: Parcela[]): string[] {
  const valores = parcelas.map((p) => origens.reduce((s, o) => s + (p.e(o) ? o.valor : 0), 0));
  return escrever([...valores, total - valores.reduce((s, v) => s + v, 0)]);
}

const origensDe = (lista: OrigensDeUmNumero[] | undefined, configId: number) =>
  lista?.find((o) => o.configId === configId)?.origens ?? [];

/** Sete por fila cabem na folha; mais que isso, filas do mesmo tamanho */
const POR_FILA = 7;
function emFilas<T>(lista: T[]): T[][] {
  const filas = Math.ceil(lista.length / POR_FILA);
  const porFila = Math.ceil(lista.length / filas);
  return Array.from({ length: filas || 0 }, (_, i) => lista.slice(i * porFila, (i + 1) * porFila));
}

const VIDA_SEM_NOME = 'Atributo';
const ESSENCIA_SEM_NOME = 'Atributos';

function medida(nome: 'Vida' | 'Essência', total: number, origens: OrigemValor[], conta: string, ligada: Ligada): Medida {
  // O servidor não manda parcela zero: aí o nome vem das regras do jogo
  const formula = origens.find((o) => o.origem === 'FORMULA')?.nome || conta;
  const parcelas = daMedida(formula, ligada);
  const valores = repartir(total, origens, parcelas);
  return {
    nome, essencia: nome === 'Essência', total: menos(total.toLocaleString('pt-BR')),
    parcelas: rotulos(parcelas).map((rotulo, i) => ({ rotulo, valor: valores[i] })),
  };
}

const porCento = (parte: number) => `${Math.round(parte * 100)}%`;

export function completar(l: Leituras, f: Folha, ligada: Ligada): FolhaCompleta {
  const { resumo } = l;
  const deAtributos = dosAtributos(ligada);
  const deBonus = dosBonus(ligada);
  const formulas = new Map((l.bonus ?? []).map((b) => [b.nome, b.formulaBase]));
  const porcentagens = new Map((l.membros ?? []).map((m) => [m.id, m.porcentagemVida]));

  return {
    atributos: {
      rotulos: rotulos(deAtributos),
      grupos: emFilas(l.atributos.map((a, i) => {
        const origens = origensDe(resumo.origens?.atributos, a.atributoConfigId);
        return {
          nome: a.atributoNome, sigla: a.atributoAbreviacao, total: f.atributos[i].total,
          impeto: a.impeto == null ? '' : f.atributos[i].impetoTexto,
          valores: repartir(a.total, origens, deAtributos),
        };
      })),
    },
    medidas: medidas(l, ligada),
    partes: (ligada('DANO_MEMBRO') ? l.estado.membros : []).map((m) => {
      const parte = porcentagens.get(m.membroCorpoConfigId);
      // Vantagem pode dar vida só àquela parte
      const aMais = parte == null ? 0 : m.vida - vidaDoMembro(resumo.vidaTotal, parte, 0);
      return {
        nome: m.nome, vida: menos(m.vida),
        porcentagem: parte == null ? '—' : porCento(parte) + (aMais ? ` ${comSinal(aMais)}` : ''),
      };
    }),
    bonus: {
      rotulos: rotulos(deBonus),
      linhas: Object.entries(resumo.bonusTotais).map(([nome, total]) => {
        const origens = resumo.origens?.bonus?.find((o) => o.nome === nome)?.origens ?? [];
        const formula = formulas.get(nome) ?? origens.find((o) => o.origem === 'FORMULA')?.formula;
        return { nome, formula: formulaNoPapel(formula), valores: repartir(total, origens, deBonus), total: comSinal(total) };
      }),
    },
    aptidoes: f.aptidoes.map(({ tipo, lista }) => ({ tipo, linhas: lista.map(aptidao) })),
  };
}

function medidas({ resumo, atributos, regras }: Leituras, ligada: Ligada): Medida[] {
  const { origens } = resumo;
  const nomeDo = (id: number | null | undefined) => atributos.find((a) => a.atributoConfigId === id)?.atributoNome;
  const vida = nomeDo(regras?.atributoVidaId);
  const essencia = nomeDo(regras?.atributoEssenciaId);
  return [
    medida('Vida', resumo.vidaTotal, origens?.vida?.origens ?? [], vida ?? VIDA_SEM_NOME, ligada),
    ...(ligada('ESSENCIA') && resumo.essenciaTotal !== null
      ? [medida('Essência', resumo.essenciaTotal, origens?.essencia?.origens ?? [], vida && essencia ? contaDaEssencia(vida, essencia) : ESSENCIA_SEM_NOME, ligada)] : []),
  ];
}

export const ROTULOS_DA_APTIDAO = ['Pontos', 'Sorte', 'Classe', 'Outros'];

function aptidao(a: Omit<FichaAptidaoResponse, 'total'> & { total: string; soma: number }): LinhaDeConta {
  const valores = [a.base ?? 0, a.sorte ?? 0, a.classe ?? 0];
  return { nome: a.aptidaoNome, valores: escrever([...valores, a.soma - valores.reduce((s, v) => s + v, 0)]), total: a.total };
}

/** "(FOR + AGI) / 3" como está no jogo; só a vezes troca de sinal, para não parecer nota de rodapé */
export const formulaNoPapel = (formula: string | null | undefined) => 
  formula?.replace(/\s*\*\s*/g, ' × ').replace(/^min\(([^,()]+), *(\d+)\)$/, '$1, até $2') || undefined;

export function completarEmBranco(b: FichaEmBranco, ligada: Ligada): FolhaCompleta {
  const vazio = (lista: string[]) => lista.map(() => '');
  const deAtributos = rotulos(dosAtributos(ligada));
  const deBonus = rotulos(dosBonus(ligada));
  const medidaVazia = (nome: string, formula: string): Medida => ({
    nome, essencia: nome === 'Essência', total: '',
    parcelas: rotulos(daMedida(formula, ligada)).map((rotulo) => ({ rotulo, valor: '' })),
  });
  const linha = (nome: string): LinhaDeConta => ({ nome, valores: vazio(ROTULOS_DA_APTIDAO), total: '' });
  const livres = Array.from({ length: b.aptidoesLivres }, () => linha(''));
  return {
    atributos: {
      rotulos: deAtributos,
      grupos: emFilas(b.atributos.map((a) => ({
        nome: a.nome, sigla: a.sigla, total: '', impeto: '', formulaImpeto: formulaNoPapel(a.impeto), valores: vazio(deAtributos),
      }))),
    },
    medidas: [
      medidaVazia('Vida', b.daVida ?? VIDA_SEM_NOME),
      ...(b.comEssencia ? [medidaVazia('Essência', b.daEssencia ?? ESSENCIA_SEM_NOME)] : []),
    ],
    partes: b.partesDoCorpo.map((p) => ({ nome: p.nome, porcentagem: p.porcentagem == null ? '' : porCento(p.porcentagem), vida: '' })),
    bonus: {
      rotulos: deBonus,
      linhas: b.bonus.map((x) => ({ nome: x.nome, formula: formulaNoPapel(x.conta), valores: vazio(deBonus), total: '' })),
    },
    aptidoes: b.aptidoes === null ? [] : [
      ...b.aptidoes.map(({ tipo, nomes }) => ({ tipo, linhas: nomes.map(linha) })),
      ...(livres.length ? [{ tipo: b.aptidoes.length ? 'Outras' : '', linhas: livres }] : []),
    ],
  };
}
