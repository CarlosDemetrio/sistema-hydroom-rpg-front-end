import { TipoAptidao } from '@core/models/tipo-aptidao.model';
import { ContextoDetalhe, Detalhe, montarDetalhe } from './detalhe.model';

export function detalheTipoAptidao(tipo: TipoAptidao, { dados }: ContextoDetalhe): Detalhe {
  return montarDetalhe({
    nome: tipo.nome,
    descricao: tipo.descricao,
    secoes: [
      {
        titulo: 'Aptidões deste tipo',
        linhas: (dados?.aptidoes ?? [])
          .filter((a) => a.tipoAptidaoId === tipo.id)
          .map((a) => ({ texto: a.nome, ligacao: { tipo: 'aptidao' as const, id: a.id } })),
      },
    ],
  });
}
