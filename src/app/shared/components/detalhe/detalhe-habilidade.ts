import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ContextoDetalhe, Detalhe, linhas, secoesComConteudo } from './detalhe.model';

export function detalheHabilidade(h: HabilidadeConfig, { ligada, dados }: ContextoDetalhe): Detalhe {
  const cadastrados = (dados?.badalares ?? []) as { id: number; nome: string }[];
  const usados = ligada('BADALARES') ? (h.badalares ?? []) : [];
  return {
    nome: h.nome,
    apoio: ligada('ESSENCIA') && h.custoEssencia ? [`${h.custoEssencia} de essência`] : [],
    descricao: h.descricao,
    secoes: secoesComConteudo([
      { titulo: 'Dano ou efeito', linhas: linhas(h.danoEfeito) },
      // Apagado do cadastro continua escrito, só sem ligação
      { titulo: 'Badalares', linhas: usados.map((nome) => {
        const achado = cadastrados.find((b) => b.nome === nome);
        return achado ? { texto: nome, ligacao: { tipo: 'badalar' as const, id: achado.id } } : { texto: nome };
      }) },
      { titulo: 'Tags', linhas: linhas(h.tags?.join(' · ')) },
    ]),
  };
}
