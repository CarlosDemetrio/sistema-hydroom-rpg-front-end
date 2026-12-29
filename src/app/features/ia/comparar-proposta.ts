/** Do antes e depois do servidor ao que a pessoa lê: só o que muda, com nomes em português. */
import { CATEGORIA_LABELS, SUBCATEGORIA_LABELS } from '@core/models/tipo-item-config.model';
import { PropostaIa, RegistroProposta } from '@core/models/proposta-ia.model';
import { PARTES } from '@core/services/regras/partes.catalogo';

export interface CampoMudado {
  rotulo: string;
  antes: string;
  depois: string;
  /** Lista muda por item: o que sai e o que entra. Nula nos campos de um valor só. */
  lista: { sai: string[]; entra: string[] } | null;
}

export interface Mudanca {
  nome: string;
  novo: boolean;
  /** Preenchido só quando o nome mudou. */
  nomeAntes: string | null;
  campos: CampoMudado[];
}

export interface GrupoDeMudancas {
  tipo: string;
  titulo: string;
  /** "Nova" raça, "novo" item. */
  feminino: boolean;
  novos: number;
  mudancas: Mudanca[];
}

type Dados = Record<string, unknown>;

/** Na ordem em que o Mestre cadastra: [um, vários]. */
const TIPOS: Record<string, [string, string]> = {
  REGRAS: ['regra geral', 'regras gerais'],
  ATRIBUTO: ['atributo', 'atributos'],
  TIPO_APTIDAO: ['tipo de aptidão', 'tipos de aptidão'],
  APTIDAO: ['aptidão', 'aptidões'],
  BONUS: ['bônus', 'bônus'],
  MEMBRO_CORPO: ['membro do corpo', 'membros do corpo'],
  GENERO: ['gênero', 'gêneros'],
  INDOLE: ['índole', 'índoles'],
  PRESENCA: ['presença', 'presenças'],
  CLASSE: ['classe', 'classes'],
  RACA: ['raça', 'raças'],
  CATEGORIA_VANTAGEM: ['categoria de vantagem', 'categorias de vantagem'],
  VANTAGEM: ['vantagem', 'vantagens'],
  DADO_PROSPECCAO: ['dado de prospecção', 'dados de prospecção'],
  HABILIDADE: ['habilidade', 'habilidades'],
  CONDICAO: ['condição', 'condições'],
  MOEDA: ['moeda', 'moedas'],
  RARIDADE: ['raridade', 'raridades'],
  TIPO_ITEM: ['tipo de item', 'tipos de item'],
  ITEM: ['item', 'itens'],
  DIFICULDADE_NPC: ['dificuldade de NPC', 'dificuldades de NPC'],
  NPC: ['NPC', 'NPCs'],
};

const FEMININOS = new Set([
  'REGRAS', 'APTIDAO', 'INDOLE', 'PRESENCA', 'CLASSE', 'RACA', 'CATEGORIA_VANTAGEM', 'VANTAGEM', 'HABILIDADE', 'CONDICAO',
  'MOEDA', 'RARIDADE', 'DIFICULDADE_NPC',
]);

const ROTULOS: Record<string, string> = {
  abreviacao: 'Abreviação', acumula: 'Acumula', alturaMax: 'Altura máxima', alturaMin: 'Altura mínima',
  aPartirDe: 'A partir de', aparencia: 'Aparência', aptidaoBonus: 'Bônus em aptidões', aptidaoNome: 'Aptidão',
  atributoCarga: 'Atributo da carga', atributoEssencia: 'Atributo da essência', atributoNome: 'Atributo',
  atributoVida: 'Atributo da vida', bonus: 'Bônus', condicaoNome: 'Condição', habilidadeNome: 'Habilidade',
  habilidadePropria: 'Habilidade só deste item', soDeItem: 'Só por item', vantagemNivel: 'Nível da vantagem', bonusAtributoMax: 'Bônus máximo em atributo',
  bonusAtributoMin: 'Bônus mínimo em atributo', bonusAtributos: 'Bônus em atributos',
  bonusDerivadoMax: 'Bônus calculado máximo', bonusDerivadoMin: 'Bônus calculado mínimo', bonusNome: 'Bônus',
  categoria: 'Categoria', categoriaNome: 'Categoria', classeNome: 'Classe', classesPermitidas: 'Classes permitidas',
  cor: 'Cor', coresCabelo: 'Cores de cabelo', coresOlhos: 'Cores de olhos', coresPele: 'Cores de pele',
  custoEssencia: 'Custo em essência', dadoFaces: 'Faces do dado', dadoNome: 'Dado', dadoQuantidade: 'Quantidade de dados',
  dadoReinicia: 'Dado recomeça', danoEfeito: 'Dano ou efeito', danoMembroAfetaVidaTotal: 'Dano no membro tira da vida total',
  danoExcedenteContinua: 'Dano que passa do membro continua na vida',
  danoPorRodada: 'Dano por rodada', descricao: 'Descrição', descricaoEfeito: 'Descrição do efeito',
  descricaoImpeto: 'Descrição do ímpeto', dinheiroInicial: 'Dinheiro inicial', duracaoPadrao: 'Durabilidade',
  duracaoRodadas: 'Duração em rodadas', duracaoTipo: 'Duração', efeitos: 'Efeitos',
  equipamentosIniciais: 'Equipamentos iniciais', faixasCarga: 'Faixas de carga', foco: 'Foco', formula: 'Fórmula',
  formulaBase: 'Fórmula', formulaCusto: 'Fórmula do custo', formulaImpeto: 'Fórmula do ímpeto', generoNome: 'Gênero',
  grupoEscolha: 'Grupo de escolha', idadeMax: 'Idade máxima', idadeMin: 'Idade mínima', indoleNome: 'Índole',
  itemNome: 'Item', jogadorPodeAplicar: 'Jogador pode aplicar', membroNome: 'Membro', modoCustoVantagem: 'Custo das vantagens',
  moedaNome: 'Moeda', nivel: 'Nível', nivelMaximo: 'Nível máximo', nivelMinimo: 'Nível mínimo', numeroFaces: 'Faces',
  obrigatorio: 'Obrigatório', ordemExibicao: 'Ordem na lista', partesDesligadas: 'Partes desligadas',
  penalidades: 'Penalidades', permiteEscolhaJogador: 'Jogador pode escolher', peso: 'Peso', pesoMax: 'Peso máximo',
  pesoMin: 'Peso mínimo', podeJogadorAdicionar: 'Jogador pode adicionar', pontos: 'Pontos por nível',
  pontosAtributo: 'Pontos de atributo', pontosDevolvidos: 'Pontos devolvidos', pontosVantagem: 'Pontos de vantagem',
  porcentagemVida: 'Parte da vida', precoCatalogo: 'Usada nos preços', preRequisitos: 'Pré-requisitos',
  presencaNome: 'Presença', propriedades: 'Propriedades', quantidade: 'Quantidade', racaNome: 'Raça',
  raridadeNome: 'Raridade', relacao: 'Quanto vale', requerDuasMaos: 'Usa as duas mãos', requisitos: 'Requisitos',
  sigla: 'Sigla', subcategoria: 'Subcategoria', tipoAptidaoNome: 'Tipo de aptidão', tipoNome: 'Tipo',
  tipoVantagem: 'Tipo', valor: 'Valor', valorBase: 'Valor', valorFixo: 'Valor fixo', valorMaximo: 'Valor máximo',
  valorMinimo: 'Valor mínimo', valorPorNivel: 'Por nível', valoresAtributo: 'Valores dos atributos',
  vantagemNome: 'Vantagem', vantagensPreDefinidas: 'Vantagens de início', visivelGlobalmente: 'Visível aos jogadores',
};

const ALVOS = {
  ATRIBUTO: 'Atributo', APTIDAO: 'Aptidão', BONUS: 'Bônus', VIDA: 'Vida', ESSENCIA: 'Essência', AMEACA: 'Ameaça',
  NIVEL: 'Nível', RENASCIMENTO: 'Renascimento', ASCENSAO: 'Ascensão', CLASSE: 'Classe', RACA: 'Raça', VANTAGEM: 'Vantagem',
};

/** Só nestes campos o valor é um código: em qualquer outro é texto do Mestre e fica como está. */
const CODIGOS: Record<string, Record<string, string>> = {
  alvo: ALVOS,
  alvoFormula: ALVOS,
  tipo: ALVOS,
  categoria: CATEGORIA_LABELS,
  subcategoria: SUBCATEGORIA_LABELS,
  partesDesligadas: Object.fromEntries(PARTES.map((p) => [p.chave, p.nome])),
  duracaoTipo: { RODADAS: 'Por rodadas', ATE_DESCANSAR: 'Até descansar', ATE_RETIRAR: 'Até retirar' },
  foco: { FISICO: 'Físico', MAGICO: 'Mágico' },
  modoCustoVantagem: { TOTAL: 'Custo total', POR_NIVEL: 'Por nível' },
  tipoVantagem: { VANTAGEM: 'Vantagem', INSOLITUS: 'Insólitus', DESVANTAGEM: 'Desvantagem', TITULO: 'Título' },
  tipoEfeito: {
    BONUS_ATRIBUTO: 'Bônus em atributo', BONUS_APTIDAO: 'Bônus em aptidão', BONUS_DERIVADO: 'Bônus calculado',
    BONUS_VIDA: 'Vida', BONUS_VIDA_MEMBRO: 'Vida de um membro', BONUS_ESSENCIA: 'Essência',
    BONUS_CARGA: 'Carga máxima (kg)', DADO_UP: 'Avanço de dado', FORMULA_CUSTOMIZADA: 'Fórmula', EFEITO_DADO: 'Dado próprio do item',
    DA_VANTAGEM: 'Dá vantagem', DA_CONDICAO: 'Dá condição', DA_HABILIDADE: 'Dá habilidade',
  },
};

const VAZIO = 'vazio';

const objeto = (v: unknown): v is Dados => typeof v === 'object' && v !== null && !Array.isArray(v);
const semValor = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** Campo novo no servidor ainda sem nome aqui: "novoCampo" vira "Novo campo". */
function rotuloDe(campo: string): string {
  const texto = campo.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
  return ROTULOS[campo] ?? texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** O servidor não garante a ordem das listas nem dos campos; lista vazia e nada são a mesma coisa. */
function canonico(v: unknown): string {
  if (semValor(v)) return 'null';
  if (Array.isArray(v)) return `[${v.map(canonico).sort().join()}]`;
  if (objeto(v)) return `{${Object.keys(v).sort().map((c) => `${c}:${canonico(v[c])}`).join()}}`;
  return JSON.stringify(v);
}

function texto(campo: string, v: unknown): string {
  if (semValor(v)) return VAZIO;
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (typeof v === 'number') {
    return v.toLocaleString('pt-BR', campo === 'porcentagemVida'
      ? { style: 'percent', maximumFractionDigits: 2 } : { maximumFractionDigits: 4 });
  }
  if (Array.isArray(v)) return v.map((i) => texto(campo, i)).join('; ');
  if (objeto(v)) return linha(v);
  return CODIGOS[campo]?.[String(v)] ?? String(v);
}

/** Um item de lista numa frase: nomes sozinhos, números com o que são. */
function linha(dados: Dados): string {
  return Object.keys(dados)
    .filter((c) => !semValor(dados[c]) && dados[c] !== false)
    .map((c) => {
      const v = dados[c];
      if (v === true) return rotuloDe(c).toLowerCase();
      const falaSozinho = c in CODIGOS || /nome$/i.test(c) || c === 'alvo' || c === 'descricaoEfeito';
      return falaSozinho ? texto(c, v) : `${rotuloDe(c).toLowerCase()} ${texto(c, v)}`;
    })
    .join(', ');
}

/** O que há em `uma` e falta em `outra`, contando repetidos. */
function aMais(uma: unknown[], outra: unknown[]): unknown[] {
  const restam = outra.map(canonico);
  return uma.filter((item) => {
    const onde = restam.indexOf(canonico(item));
    if (onde >= 0) restam.splice(onde, 1);
    return onde < 0;
  });
}

function camposMudados(antes: Dados, depois: Dados, novo: boolean): CampoMudado[] {
  const nomes = [...new Set([...Object.keys(antes), ...Object.keys(depois)])];
  return nomes.flatMap((campo): CampoMudado[] => {
    const de = antes[campo];
    const para = depois[campo];
    // O nome está no título; no registro novo, o campo vazio e a ordem não ajudam a decidir
    if (campo === 'nome' || canonico(de) === canonico(para) || (novo && campo === 'ordemExibicao')) return [];
    if (Array.isArray(de) || Array.isArray(para)) {
      const [listaDe, listaPara] = [de, para].map((v) => (Array.isArray(v) ? v : []));
      const [sai, entra] = [aMais(listaDe, listaPara), aMais(listaPara, listaDe)]
        .map((itens) => itens.map((i) => texto(campo, i)));
      return [{ rotulo: rotuloDe(campo), antes: '', depois: '', lista: { sai, entra } }];
    }
    if (objeto(de) || objeto(para)) return camposMudados(objeto(de) ? de : {}, objeto(para) ? para : {}, novo);
    return [{ rotulo: rotuloDe(campo), antes: texto(campo, de), depois: texto(campo, para), lista: null }];
  });
}

const ordem = (tipo: string) => {
  const i = Object.keys(TIPOS).indexOf(tipo);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
};

const nomeDoTipo = (tipo: string, quantos: number): string =>
  (TIPOS[tipo] ?? ['outro cadastro', 'outros cadastros'])[quantos === 1 ? 0 : 1];

/** "atributo", para dizer o tipo ao lado de um nome. */
export const umTipo = (tipo: string): string => nomeDoTipo(tipo, 1);

/** Criações e alterações por tipo; as exclusões ficam de fora, que a tela as separa. */
export function agrupar(proposta: Pick<PropostaIa, 'antes' | 'depois'>): GrupoDeMudancas[] {
  const grupos = new Map<string, Mudanca[]>();
  proposta.depois.forEach((para: RegistroProposta, i) => {
    if (!para.dados) return;
    const de = proposta.antes[i];
    const novo = !de?.dados;
    const mudanca: Mudanca = {
      nome: para.nome,
      novo,
      nomeAntes: !novo && de.nome !== para.nome ? de.nome : null,
      campos: camposMudados(de?.dados ?? {}, para.dados, novo),
    };
    grupos.set(para.tipo, [...(grupos.get(para.tipo) ?? []), mudanca]);
  });
  return [...grupos]
    .sort(([a], [b]) => ordem(a) - ordem(b))
    .map(([tipo, mudancas]) => {
      const titulo = nomeDoTipo(tipo, 2);
      return {
        tipo,
        titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1),
        feminino: FEMININOS.has(tipo),
        novos: mudancas.filter((m) => m.novo).length,
        mudancas,
      };
    });
}

const emSerie = (partes: string[]) =>
  partes.length < 2 ? partes.join('') : `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}`;

/** Com muitos tipos a frase não se lê: vale o total, e os grupos embaixo dizem o resto. */
function contar(quantos: [string, number][]): string {
  const valem = quantos.filter(([, n]) => n > 0);
  const total = valem.reduce((soma, [, n]) => soma + n, 0);
  return valem.length > 3 ? `${total} cadastros` : emSerie(valem.map(([tipo, n]) => `${n} ${nomeDoTipo(tipo, n)}`));
}

/** "Vai mudar 12 vantagens e recalcular 4 fichas"; depois de aplicada, "Mudou … e recalculou …". */
export function frase(proposta: PropostaIa, grupos: GrupoDeMudancas[]): string {
  const feita = proposta.status === 'APLICADA' || proposta.status === 'DESFEITA';
  const excluidos = new Map<string, number>();
  proposta.exclusoes.forEach((e) => excluidos.set(e.tipo, (excluidos.get(e.tipo) ?? 0) + 1));
  const n = proposta.fichasAfetadas;
  const partes = ([
    ['criar', 'criou', contar(grupos.map((g) => [g.tipo, g.novos]))],
    ['mudar', 'mudou', contar(grupos.map((g) => [g.tipo, g.mudancas.length - g.novos]))],
    ['excluir', 'excluiu', contar([...excluidos])],
    ['recalcular', 'recalculou', n > 0 ? `${n} ${n === 1 ? 'ficha' : 'fichas'}` : ''],
  ] as const).filter(([, , oque]) => oque).map(([vai, foi, oque]) => `${feita ? foi : vai} ${oque}`);
  // Cada parte já pode ter "e" dentro: entre elas, vírgula lê melhor quando são mais de duas
  const junto = partes.length > 2 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes.join(' e ');
  // Vencida, recusada ou superada: não vai mais acontecer
  const inicio = feita ? '' : proposta.status === 'PENDENTE' ? 'vai ' : 'ia ';
  const completa = inicio + junto;
  return completa.charAt(0).toUpperCase() + completa.slice(1);
}
