import { ClassePersonagem } from '@core/models/config.models';
import { comSinal } from '../parcelas/parcelas.component';
import { ContextoDetalhe, Detalhe, linhas, secoesComConteudo } from './detalhe.model';
import { pontosAMais, vantagensDadas } from './detalhe-raca';

export function detalheClasse(classe: ClassePersonagem, { dados, comecaCom }: ContextoDetalhe): Detalhe {
  return {
    nome: classe.nome,
    apoio: classe.insolita ? ['Insólita: só o Mestre concede'] : [],
    descricao: classe.descricao,
    secoes: secoesComConteudo([
      {
        titulo: 'Bônus por nível',
        linhas: linhas(...(classe.bonusConfig ?? []).map((b) => `${comSinal(b.valorPorNivel)} ${b.bonusNome || '(excluído)'} por nível`)),
      },
      {
        titulo: 'Aptidões',
        linhas: linhas(...(classe.aptidaoBonus ?? []).map((a) => `${comSinal(a.bonus)} ${a.aptidaoNome || '(excluído)'}`)),
      },
      {
        titulo: 'Vantagens que dá',
        linhas: vantagensDadas((dados?.classeVantagens ?? []).filter((v) => v.classePersonagemId === classe.id)),
      },
      {
        titulo: 'Pontos a mais',
        linhas: pontosAMais((dados?.classePontos ?? []).filter((p) => p.classePersonagemId === classe.id)),
      },
      {
        titulo: 'Raças que limitam as classes e aceitam esta',
        linhas: (dados?.racas ?? [])
          .filter((r) => r.classesPermitidas?.some((c) => c.classeId === classe.id))
          .map((r) => ({ texto: r.nome, ligacao: { tipo: 'raca' as const, id: r.id } })),
      },
      {
        titulo: 'Só para as raças',
        linhas: (dados?.racas ?? [])
          .filter((r) => classe.racaIds?.includes(r.id))
          .map((r) => ({ texto: r.nome, ligacao: { tipo: 'raca' as const, id: r.id } })),
      },
      { titulo: 'Começa com', linhas: linhas(...(comecaCom ?? [])) },
    ]),
  };
}
