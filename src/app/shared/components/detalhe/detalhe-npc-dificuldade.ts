import { FocoNpc, NpcDificuldadeConfig, textoDoPercentual } from '@core/models/npc-dificuldade-config.model';
import { EtapaNpc, TabelaNpc } from '@core/services/api/npc-tabela-api.service';
import { menos } from '@shared/sinal-de-menos';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

export const FOCOS: { valor: FocoNpc; rotulo: string }[] = [
  { valor: 'FISICO', rotulo: 'Físico' },
  { valor: 'MAGICO', rotulo: 'Mágico' },
];

export function detalheNpcDificuldade(d: NpcDificuldadeConfig, { tela }: ContextoDetalhe): Detalhe {
  // Na ordem dos atributos do jogo; o apagado não está entre eles e não aparece
  const valores = (tela?.atributos ?? []).flatMap((atributo) => {
    const gravado = d.valoresAtributo.find((v) => v.atributoId === atributo.id);
    return gravado ? [`${atributo.nome}: ${menos(gravado.valorBase)}`] : [];
  });
  const foco = FOCOS.find((f) => f.valor === d.foco)?.rotulo;
  const percentual = d.percentual ?? 0;
  return montarDetalhe({
    nome: d.nome,
    apoio: [foco, textoDoPercentual(d)].filter((t): t is string => !!t),
    descricao: d.descricao,
    secoes: percentual > 0
      ? [
          {
            titulo: 'Mínimo de cada atributo',
            linhas: linhas('Os números dizem como os pontos se dividem e são o mínimo do NPC.', ...valores),
          },
          { titulo: 'Pontos de atributo pela tabela', tabela: pontosPorNivel(tela?.tabelaNpc, percentual) },
        ]
      : [{ titulo: 'Atributos', linhas: linhas(...valores) }],
  });
}

/** Curto, para quatro colunas caberem na gaveta do celular */
const colunaDaEtapa = ({ renascimentos, ascensoes }: EtapaNpc) =>
  ascensoes > 0 ? `${ascensoes}ª asc.` : renascimentos > 0 ? `${renascimentos}º renasc.` : 'Sem renasc.';

/** Três etapas cabem na gaveta: a primeira, o último renascimento e a última ascensão. A grade toda fica na tela */
function pontosPorNivel(tabela: TabelaNpc | null | undefined, percentual: number) {
  if (!tabela) return undefined;
  const { etapas } = tabela;
  const semAscensao = etapas.filter((e) => e.ascensoes === 0).length;
  const mostradas = [...new Set([0, semAscensao - 1, etapas.length - 1])];
  return {
    colunas: ['Nível', ...mostradas.map((i) => colunaDaEtapa(etapas[i]))],
    valores: tabela.linhas.map((l) => [
      String(l.nivel),
      ...mostradas.map((i) => String(Math.floor((l.celulas[i].atributos * percentual + 50) / 100))),
    ]),
  };
}
