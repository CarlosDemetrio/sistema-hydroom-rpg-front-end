import { AptidaoConfig, AptidaoRequisito } from '@core/models/aptidao-config.model';
import { fraseCurta, gruposDe } from '@shared/requisitos/requisitos';
import { Detalhe, Ligacao, montarDetalhe } from './detalhe.model';

/** Só uma opção com alvo que abre detalhe vira ligação */
function ligacaoDe([primeira, ...outras]: AptidaoRequisito[]): Ligacao | undefined {
  if (outras.length || primeira.secreto) return undefined;
  const alvo = {
    VANTAGEM: ['vantagem', primeira.requisitoId],
    RACA: ['raca', primeira.racaId],
    CLASSE: ['classe', primeira.classeId],
    APTIDAO: ['aptidao', primeira.aptidaoId],
  } as const;
  const [tipo, id] = alvo[primeira.tipo as keyof typeof alvo] ?? [];
  return tipo && id != null ? { tipo, id } : undefined;
}

export function detalheAptidao(a: AptidaoConfig): Detalhe {
  return montarDetalhe({
    nome: a.nome,
    apoio: [a.tipoAptidaoNome ?? '(excluído)'],
    descricao: a.descricao,
    secoes: [
      {
        titulo: 'Exige',
        linhas: gruposDe(a.requisitos).map((opcoes) => ({ texto: fraseCurta(opcoes), ligacao: ligacaoDe(opcoes) })),
      },
    ],
  });
}
