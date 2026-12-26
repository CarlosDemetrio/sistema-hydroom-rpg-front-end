import { FocoNpc, NpcDificuldadeConfig } from '@core/models/npc-dificuldade-config.model';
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
  return montarDetalhe({
    nome: d.nome,
    apoio: foco ? [foco] : [],
    descricao: d.descricao,
    secoes: [{ titulo: 'Atributos', linhas: linhas(...valores) }],
  });
}
