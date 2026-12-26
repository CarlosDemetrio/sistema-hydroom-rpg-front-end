/** O que sai no papel, tirado das mesmas leituras das abas. Nada de conta nova. */
import { escrever, idadeEmTexto } from '@core/calculo/aparencia';
import { somaDasOrigens } from '@core/calculo/calculo-ficha';
import { AparenciaResposta } from '@core/models/aparencia.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { Carteira } from '@core/models/carteira.model';
import { FichaHabilidade } from '@core/models/ficha-habilidade.model';
import { FichaInventarioResponse } from '@core/models/ficha-item.model';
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
import { Parte } from '@core/services/regras/partes-jogo.service';
import { descricaoAlemDaConta, efeitosEmTexto } from '@shared/components/desvantagem/desvantagem';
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
  habilidades: FichaHabilidade[];
  inventario: FichaInventarioResponse;
  carteira: Carteira;
  prospeccao: ProspeccaoSaldo[];
}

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

export function montarFolha(l: Leituras, jogo: string | undefined, ligada: (parte: Parte) => boolean) {
  const { ficha, resumo, estado, inventario } = l;
  const companheiro = ehCompanheiro(ficha);
  // Companheiro não tem aparência
  const a: Partial<AparenciaResposta> = companheiro ? {} : l.aparencia;

  const dados = (
    [
      ['Jogo', jogo],
      ['Companheiro de', companheiro ? ficha.donoNome : null],
      ['Tipo', companheiro ? ficha.tipoCompanheiro : null],
      ['Raça', ficha.racaNome],
      ['Classe', ficha.classeNome],
      ['Gênero', ficha.generoNome],
      ['Índole', ficha.indoleNome],
      ['Presença', ficha.presencaNome],
      ['Nível', numero(resumo.nivel)],
      ['XP', numero(resumo.xp)],
      ['Renascimento', fraseDaEtapa(resumo.renascimento)],
      ['Ameaça', ligada('AMEACA') && resumo.ameacaTotal !== null ? numero(resumo.ameacaTotal) : null],
      ['Altura', a.altura == null ? null : escrever(a.altura, 'm')],
      ['Idade', a.idade == null ? null : idadeEmTexto(a.idade)],
      ['Peso', a.peso == null ? null : escrever(a.peso, 'kg')],
      ['Olhos', a.olhos],
      ['Cabelo', a.cabelo],
      ['Pele', a.pele],
      ['Origem', a.origem],
    ] as const
  ).flatMap(([rotulo, valor]) => (valor ? [{ rotulo, valor }] : []));

  const condicoes = (ligada('CONDICOES') ? (estado.condicoes ?? []) : [])
    .map((c) => (c.acumulos > 1 ? `${c.nome} (×${c.acumulos})` : c.nome))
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
    conta: contaDoBonus(total, resumo.origens?.bonus?.find((o) => o.nome === nome)?.origens),
  }));

  const tipoDe = new Map(l.tipos.map((t) => [t.id, t.tipoAptidaoNome]));
  const aptidoes = new Map<string, FichaAptidaoResponse[]>();
  for (const ap of ligada('APTIDOES') ? l.aptidoes : []) {
    const tipo = tipoDe.get(ap.aptidaoConfigId) || 'Outras';
    aptidoes.set(tipo, [...(aptidoes.get(tipo) ?? []), ap]);
  }

  const configs = new Map(l.configs.map((c) => [c.id, c]));
  const vantagens: { id: number; nome: string; nivel: number; faz: string[] }[] = [];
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
    (desvantagem ? desvantagens : vantagens).push({ id: v.id, nome: v.nomeVantagem, nivel: v.nivelAtual, faz });
  }

  const comPeso = ligada('PESO_CARGA') && inventario.pesoTotal !== null;
  const itens = [...inventario.equipados, ...inventario.inventario];

  return {
    nome: ficha.titulo ? `${ficha.nome}, ${ficha.titulo}` : ficha.nome,
    dados,
    condicoes,
    vida: menos(resumo.vidaTotal),
    essencia: ligada('ESSENCIA') && resumo.essenciaTotal !== null ? menos(resumo.essenciaTotal) : null,
    membros: ligada('DANO_MEMBRO') ? estado.membros.map((m) => ({ ...m, vida: menos(m.vida) })) : [],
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
    aptidoes: [...aptidoes].map(([tipo, lista]) => ({ tipo, lista: lista.map((a) => ({ ...a, total: menos(a.total) })) })),
    vantagens,
    desvantagens,
    habilidades: ligada('HABILIDADES') ? l.habilidades : [],
    comCusto: ligada('ESSENCIA'),
    // Só o que o personagem tem em mãos
    prospeccao: (ligada('PROSPECCAO') ? l.prospeccao : [])
      .filter((d) => d.quantidade > 0)
      .map((d) => ({
        id: d.dadoProspeccaoConfigId,
        nome: d.dadoNome.toLowerCase() === `d${d.numeroFaces}` ? d.dadoNome : `${d.dadoNome} (d${d.numeroFaces})`,
        quantidade: numero(d.quantidade),
      })),
    itens,
    peso:
      comPeso && itens.length
        ? `${numero(inventario.pesoTotal!)} kg` +
          (inventario.capacidadeCarga ? ` de ${numero(inventario.capacidadeCarga)} kg` : '')
        : null,
    moedas: l.carteira.moedas.map((m) => ({ id: m.moedaId, nome: m.nome, quantidade: numero(m.quantidade) })),
  };
}
