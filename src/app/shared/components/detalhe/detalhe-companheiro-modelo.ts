import { CompanheiroModeloConfig } from '@core/models/companheiro-modelo-config.model';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

export function detalheCompanheiroModelo(m: CompanheiroModeloConfig, { tela }: ContextoDetalhe): Detalhe {
  // Na ordem dos atributos do jogo; o apagado não está entre eles e não aparece
  const valores = (tela?.atributos ?? []).flatMap((atributo) => {
    const gravado = m.valoresAtributo.find((v) => v.atributoId === atributo.id);
    if (!gravado) return [];
    const cresce = gravado.porNivel ? ` (+${gravado.porNivel} por nível)` : '';
    return [`${atributo.nome}: ${gravado.valorBase}${cresce}`];
  });
  return montarDetalhe({
    nome: m.nome,
    apoio: [],
    descricao: m.descricao,
    secoes: [{ titulo: 'Atributos', linhas: linhas(...valores) }],
  });
}
