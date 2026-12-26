import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ContextoDetalhe, Detalhe, linhas, secoesComConteudo } from './detalhe.model';

export function detalheHabilidade(h: HabilidadeConfig, { ligada }: ContextoDetalhe): Detalhe {
  return {
    nome: h.nome,
    apoio: ligada('ESSENCIA') && h.custoEssencia ? [`${h.custoEssencia} de essência`] : [],
    descricao: h.descricao,
    secoes: secoesComConteudo([
      { titulo: 'Dano ou efeito', linhas: linhas(h.danoEfeito) },
      { titulo: 'Tags', linhas: linhas(h.tags?.join(' · ')) },
    ]),
  };
}
