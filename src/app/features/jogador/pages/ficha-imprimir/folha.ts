/** O que sai no papel, tirado das mesmas leituras das abas. Nada de conta nova. */
import { escrever, idadeEmTexto } from '@core/calculo/aparencia';
import { somaDasOrigens } from '@core/calculo/calculo-ficha';
import { Anotacao } from '@core/models/anotacao.model';
import { AparenciaResposta } from '@core/models/aparencia.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { BonusConfig, MembroCorpoConfig } from '@core/models/config.models';
import { Carteira } from '@core/models/carteira.model';
import { FichaHabilidade } from '@core/models/ficha-habilidade.model';
import { FichaInventarioResponse, FichaItemResponse } from '@core/models/ficha-item.model';
import { FichaTitulo } from '@core/models/ficha-titulo.model';
import { ProspeccaoSaldo } from '@core/services/api/prospeccao.api.service';
import {
  Ficha,
  FichaAptidaoResponse,
  FichaAtributoResponse,
  FichaEstadoCombate,
  FichaResumo,
  FichaVantagemResponse,
  OrigemValor,
  ehCompanheiro,
} from '@core/models/ficha.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { Parte, RegrasDoJogo } from '@core/services/regras/partes-jogo.service';
import { formasDoCorpo } from '@shared/components/corpo/corpo.component';
import { descricaoAlemDaConta, efeitosEmTexto } from '@shared/components/desvantagem/desvantagem';
import { pelosItens } from '@shared/utils/pelos-itens';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { menos } from '@shared/sinal-de-menos';
import { fraseDaEtapa } from '../ficha-detail/frase-etapa';

export interface Leituras {
  ficha: Ficha;
  resumo: FichaResumo;
  aparencia: AparenciaResposta;
  atributos: FichaAtributoResponse[];
  aptidoes: FichaAptidaoResponse[];
  tipos: AptidaoConfig[];
  estado: FichaEstadoCombate;
  vantagens: FichaVantagemResponse[];
  configs: VantagemConfig[];
  /** Só para a Completa: a fórmula do bônus e a porcentagem da parte do corpo */
  bonus?: BonusConfig[];
  membros?: MembroCorpoConfig[];
  /** De que atributos saem a vida e a essência, também só para a Completa */
  regras?: Pick<RegrasDoJogo, 'atributoVidaId' | 'atributoEssenciaId'> | null;
  habilidades: FichaHabilidade[];
  inventario: FichaInventarioResponse;
  carteira: Carteira;
  prospeccao: ProspeccaoSaldo[];
  titulos: FichaTitulo[];
  anotacoes: Anotacao[];
  /** Endereço da imagem do personagem */
  retrato: string | null;
}

/** O que a pessoa liga e desliga. A primeira folha, a de jogar, sai sempre. */
export const PARTES_DA_FOLHA = [
  { chave: 'aptidoes', nome: 'Aptidões' },
  { chave: 'vantagens', nome: 'Vantagens e desvantagens' },
  { chave: 'habilidades', nome: 'Habilidades' },
  { chave: 'itens', nome: 'Itens' },
  { chave: 'titulos', nome: 'Títulos' },
  { chave: 'quem', nome: 'Aparência e jeito de ser' },
  { chave: 'historia', nome: 'História' },
  { chave: 'anotacoes', nome: 'Anotações' },
  // Desligada de início: a folha pode ir para a mão do jogador
  { chave: 'segredos', nome: 'Anotações que o jogador não vê', desligada: true },
  { chave: 'contas', nome: 'De onde vêm os números' },
] as const;
export type ParteDaFolha = (typeof PARTES_DA_FOLHA)[number]['chave'];

/** "pelo item Anel da Força"; vazio no que não vem de item */
function peloItem(nomes: string[] | undefined): string {
  const texto = pelosItens(nomes)?.replace(':', '') ?? '';
  return texto && texto[0].toLowerCase() + texto.slice(1);
}

/** Anotação que só o Mestre vê: a dele não liberada, ou a que ele escreveu como se fosse do jogador */
function escondidaDoJogador(a: Anotacao, donoId: number | null): boolean {
  return a.tipoAnotacao === 'MESTRE' ? !a.visivelParaJogador : a.autorId !== donoId;
}

const pares = (lista: readonly (readonly [string, string | null | undefined])[]) =>
  lista.flatMap(([rotulo, valor]) => (valor ? [{ rotulo, valor }] : []));

const numero = (n: number) => menos(n.toLocaleString('pt-BR'));

const NOME_DA_ORIGEM: Partial<Record<OrigemValor['origem'], string>> = {
  PONTOS: 'pontos',
  NIVEL: 'nível',
  RACA: 'raça',
  CLASSE: 'classe',
  VANTAGEM: 'vantagem',
  ITEM: 'equipamento',
  GLORIA: 'glória',
  AJUSTE: 'ajuste do Mestre',
  CONDICAO: 'condição',
};

function nomeDaParcela(o: OrigemValor): string {
  if (o.origem === 'FORMULA') {
    const siglas = Object.keys(o.atributos ?? {}).join(', ');
    return siglas ? `fórmula (${siglas})` : 'fórmula';
  }
  // Nos pontos e no nível o nome do servidor não acrescenta nada
  if (o.origem === 'PONTOS' || o.origem === 'NIVEL') return NOME_DA_ORIGEM[o.origem]!;
  return o.nome || NOME_DA_ORIGEM[o.origem] || 'outros';
}

/** "+6 = 3 fórmula (FOR, AGI) + 2 Guerreiro"; sem origens, só o total */
function contaDoBonus(total: number, origens: OrigemValor[] | undefined): string {
  const parcelas = (origens ?? []).filter((o) => o.valor !== 0);
  if (!parcelas.length) return comSinal(total);
  const soma = parcelas
    .map((o, i) => {
      const sinal = o.valor < 0 ? (i ? ' − ' : '−') : i ? ' + ' : '';
      return `${sinal}${numero(Math.abs(o.valor))} ${nomeDaParcela(o)}`;
    })
    .join('');
  return `${comSinal(total)} = ${soma}`;
}

/** O que ela custou de verdade; a que veio da raça, da classe, do Mestre ou de um item não custa */
function custoDa(v: FichaVantagemResponse, desvantagem: boolean): string {
  if (desvantagem) return v.pontosDevolvidos ? `devolve ${pontos(v.pontosDevolvidos)}` : '';
  return v.custoPago ? `custou ${pontos(v.custoPago)}` : '';
}
const pontos = (n: number) => `${numero(n)} ${n === 1 ? 'ponto' : 'pontos'}`;

export function montarFolha(l: Leituras, jogo: string | undefined, ligada: (parte: Parte) => boolean) {
  const { ficha, resumo, estado, inventario } = l;
  const companheiro = ehCompanheiro(ficha);
  // Companheiro não tem aparência
  const a: Partial<AparenciaResposta> = companheiro ? {} : l.aparencia;

  const dados = pares([
    ['Jogo', jogo],
    ['Companheiro de', companheiro ? ficha.donoNome : null],
    ['XP', numero(resumo.xp)],
    ['Ameaça', ligada('AMEACA') && resumo.ameacaTotal !== null ? numero(resumo.ameacaTotal) : null],
    ['Renascimento', fraseDaEtapa(resumo.renascimento)],
  ]);

  const quem = pares([
    ['Gênero', ficha.generoNome],
    ['Índole', ficha.indoleNome],
    ['Presença', ficha.presencaNome],
    ['Altura', a.altura == null ? null : escrever(a.altura, 'm')],
    ['Idade', a.idade == null ? null : idadeEmTexto(a.idade)],
    ['Peso', a.peso == null ? null : escrever(a.peso, 'kg')],
    ['Olhos', a.olhos],
    ['Cabelo', a.cabelo],
    ['Pele', a.pele],
    ['Origem', a.origem],
  ]);

  const condicoes = (ligada('CONDICOES') ? (estado.condicoes ?? []) : [])
    .map((c) => {
      const de = peloItem(c.pelosItens);
      return `${c.nome}${c.acumulos > 1 ? ` (×${c.acumulos})` : ''}${de ? ` (${de})` : ''}`;
    })
    .join(', ');

  // Ajuste e condição fecham a linha como na aba de atributos
  const atributos = l.atributos.map((at) => {
    const origens = resumo.origens?.atributos.find((o) => o.configId === at.atributoConfigId)?.origens;
    const condicao = somaDasOrigens(origens, 'CONDICAO');
    return {
      ...at,
      condicao,
      ajuste: at.total - at.base - at.nivel - at.outros - condicao,
      impetoTexto: menos(
        at.impeto?.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? '—'),
    };
  });

  const bonus = Object.entries(resumo.bonusTotais).map(([nome, total]) => ({
    nome,
    total: comSinal(total),
    conta: contaDoBonus(total, resumo.origens?.bonus?.find((o) => o.nome === nome)?.origens),
  }));

  const tipoDe = new Map(l.tipos.map((t) => [t.id, t.tipoAptidaoNome]));
  const aptidoes = new Map<string, FichaAptidaoResponse[]>();
  for (const ap of ligada('APTIDOES') ? l.aptidoes : []) {
    const tipo = tipoDe.get(ap.aptidaoConfigId) || 'Outras';
    aptidoes.set(tipo, [...(aptidoes.get(tipo) ?? []), ap]);
  }

  const configs = new Map(l.configs.map((c) => [c.id, c]));
  const vantagens: { id: number; nome: string; nivel: number; peloItem: string; custo: string; faz: string[] }[] = [];
  const desvantagens: typeof vantagens = [];
  for (const v of l.vantagens) {
    const config = configs.get(v.vantagemConfigId);
    const tipo = config?.tipoVantagem ?? v.tipoVantagem;
    // O título que aparece já está junto do nome
    if (tipo === 'TITULO') continue;
    const efeitos = efeitosEmTexto(config?.efeitos).map((e) => e.texto);
    const desvantagem = tipo === 'DESVANTAGEM';
    const texto = desvantagem
      ? descricaoAlemDaConta(config?.descricaoEfeito, config?.efeitos) || config?.descricao
      : config?.descricaoEfeito || config?.descricao;
    const faz = [
      ...(desvantagem || !texto ? efeitos : []),
      ...(v.dados ?? []).map((d) => `${d.dado} · ${d.nome}`),
      ...(texto ? [texto] : []),
    ];
    (desvantagem ? desvantagens : vantagens).push({ id: v.id, nome: v.nomeVantagem, nivel: v.nivelAtual, peloItem: peloItem(v.pelosItens), custo: custoDa(v, desvantagem), faz });
  }

  const comPeso = ligada('PESO_CARGA') && inventario.pesoTotal !== null;
  const comDesgaste = ligada('DURABILIDADE');
  const itens = [...inventario.equipados, ...inventario.inventario];

  const efeitosDoItem = (i: FichaItemResponse) =>
    [
      ...(i.efeitos ?? []),
      ...(i.efeitosProprios ?? []).map((e) => `${e.alvoNome} ${comSinal(e.valor)}`),
      ...(i.dadivas ?? []).map((d) => d.texto),
    ].join(', ');
  // O dado do item e, embaixo do nome, o que mais ele faz
  const armas = inventario.equipados.flatMap((i) =>
    (i.dados ?? []).map((d, n) => ({
      dado: d.dado,
      nome: i.nome,
      apoio: [
        [d.nome, n === 0 ? efeitosDoItem(i) : ''].filter(Boolean).join(' · '),
        n === 0 ? i.descricao : '',
      ].filter(Boolean) as string[],
    })),
  );
  const dadosDeVantagem = (estado.dados ?? l.vantagens.flatMap((v) => v.dados ?? []))
    .filter((d) => !d.origem)
    .map((d) => ({ dado: d.dado, nome: d.nome, apoio: [] as string[] }));

  const prospeccao = (ligada('PROSPECCAO') ? l.prospeccao : [])
    // Só o que o personagem tem em mãos
    .filter((d) => d.quantidade > 0)
    .map((d) => ({
      nome: d.dadoNome.toLowerCase() === `d${d.numeroFaces}` ? d.dadoNome : `${d.dadoNome} (d${d.numeroFaces})`,
      quantidade: numero(d.quantidade),
    }));

  const membros = ligada('DANO_MEMBRO') ? estado.membros : [];
  const anotacoes = l.anotacoes.map((n) => ({ ...n, escondida: escondidaDoJogador(n, ficha.jogadorId) }));

  return {
    nome: ficha.nome,
    titulo: ficha.titulo || null,
    origem: (companheiro ? [ficha.tipoCompanheiro] : [ficha.racaNome, ficha.classeNome]).filter(Boolean).join(' · '),
    nivel: numero(resumo.nivel),
    retrato: l.retrato,
    dados,
    quem,
    condicoes,
    vida: numero(resumo.vidaTotal),
    essencia: ligada('ESSENCIA') && resumo.essenciaTotal !== null ? numero(resumo.essenciaTotal) : null,
    membros: membros.map((m) => ({ ...m, vida: menos(m.vida) })),
    corpo: formasDoCorpo(membros).map(({ membro, forma }) => ({ ...forma, vida: menos(membro.vida) })),
    atributos: atributos.map((x) => ({
      ...x,
      base: menos(x.base),
      nivel: menos(x.nivel),
      outros: menos(x.outros),
      total: menos(x.total),
      ajuste: comSinal(x.ajuste),
      condicao: comSinal(x.condicao),
    })),
    comAjuste: atributos.some((x) => x.ajuste !== 0),
    comCondicao: atributos.some((x) => x.condicao !== 0),
    bonus,
    aptidoes: [...aptidoes].map(([tipo, lista]) => ({ tipo, lista: lista.map((a) => ({ ...a, soma: a.total, total: menos(a.total) })) })),
    vantagens,
    desvantagens,
    habilidades: ligada('HABILIDADES') ? l.habilidades.map((h) => ({ ...h, peloItem: peloItem(h.pelosItens) })) : [],
    comCusto: ligada('ESSENCIA'),
    armas: [...armas, ...dadosDeVantagem],
    equipado: inventario.equipados
      .filter((i) => !i.dados?.length)
      .map((i) => ({ id: i.id, nome: i.nome, faz: efeitosDoItem(i) || i.descricao })),
    gastar: [
      ...itens.filter((i) => i.consumivel).map((i) => ({ nome: i.nome, quantidade: numero(i.quantidade) })),
      ...prospeccao,
    ],
    itens: itens.map((i) => ({
      id: i.id,
      nome: i.nome,
      quantidade: numero(i.quantidade),
      peso: comPeso && i.pesoEfetivo ? `${numero(i.pesoEfetivo)} kg` : '',
      onde: i.equipado ? 'Equipado' : 'Mochila',
      da: [(i.dados ?? []).map((d) => [d.dado, d.nome].filter(Boolean).join(' · ')).join(', '), efeitosDoItem(i), i.descricao].filter(Boolean) as string[],
      apoio: [
        comDesgaste && i.duracaoPadrao && i.duracaoAtual !== null ? `Durabilidade ${i.duracaoAtual} de ${i.duracaoPadrao}` : '',
        i.notas,
      ].filter(Boolean) as string[],
    })),
    comPeso,
    peso:
      comPeso && itens.length
        ? `${numero(inventario.pesoTotal!)} kg` +
          (inventario.capacidadeCarga ? ` de ${numero(inventario.capacidadeCarga)} kg` : '')
        : null,
    moedas: l.carteira.moedas.map((m) => ({ id: m.moedaId, nome: m.nome, quantidade: numero(m.quantidade) })),
    titulos: l.titulos,
    historia: (ficha.descricao ?? '').split('\n').filter((p) => p.trim()),
    anotacoes: anotacoes.filter((n) => !n.escondida),
    segredos: anotacoes.filter((n) => n.escondida),
  };
}

export type Folha = ReturnType<typeof montarFolha>;

/** As partes que esta ficha tem: vazia ou desligada no jogo nem se oferece */
export function partesCom(f: Folha) {
  const tem: Record<ParteDaFolha, number> = {
    aptidoes: f.aptidoes.length,
    vantagens: f.vantagens.length + f.desvantagens.length,
    habilidades: f.habilidades.length,
    itens: f.itens.length,
    titulos: f.titulos.length,
    quem: f.quem.length,
    historia: f.historia.length,
    anotacoes: f.anotacoes.length,
    segredos: f.segredos.length,
    contas: f.atributos.length + f.bonus.length,
  };
  return PARTES_DA_FOLHA.filter((p) => tem[p.chave] > 0);
}
