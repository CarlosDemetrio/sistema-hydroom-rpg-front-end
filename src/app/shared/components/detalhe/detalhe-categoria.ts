import { CategoriaVantagem } from '@core/models/config.models';
import { ContextoDetalhe, Detalhe, montarDetalhe } from './detalhe.model';

export function detalheCategoria(c: CategoriaVantagem, { dados }: ContextoDetalhe): Detalhe {
  return montarDetalhe({
    nome: c.nome,
    cor: c.cor,
    descricao: c.descricao,
    secoes: [
      {
        titulo: 'Vantagens desta categoria',
        linhas: (dados?.vantagens ?? [])
          .filter((v) => v.categoriaVantagemId === c.id)
          .map((v) => ({ texto: v.nome, ligacao: { tipo: 'vantagem' as const, id: v.id } })),
      },
    ],
  });
}
