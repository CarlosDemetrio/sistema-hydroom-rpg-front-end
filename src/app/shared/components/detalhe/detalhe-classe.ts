import { fraseDeTodas, habilidadesDaClasse, resumoDe } from '@core/calculo/habilidades-da-classe';
import { ClassePersonagem } from '@core/models/config.models';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { comSinal } from '../parcelas/parcelas.component';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, linhas, secoesComConteudo } from './detalhe.model';
import { pontosAMais, vantagensDadas } from './detalhe-raca';

/** Sem a lista carregada, nada: "nenhuma" seria mentira */
function habilidades(classeId: number, { dados, ligada }: ContextoDetalhe): LinhaDetalhe[] {
  const todas = dados?.habilidades as HabilidadeConfig[] | undefined;
  if (!todas || !ligada('HABILIDADES')) return [];
  const { grupos, total, deTodas } = habilidadesDaClasse(todas, classeId);
  return [
    ...grupos.flatMap((g): LinhaDetalhe[] => [
      { texto: g.titulo, titulo: true },
      ...g.habilidades.map((h) => ({
        texto: [h.nome, resumoDe(h, ligada('ESSENCIA'))].filter(Boolean).join(' · '),
        ligacao: { tipo: 'habilidade' as const, id: h.id },
      })),
    ]),
    ...linhas(!total && 'Nenhuma habilidade só desta classe.', fraseDeTodas(deTodas)),
  ];
}

export function detalheClasse(classe: ClassePersonagem, contexto: ContextoDetalhe): Detalhe {
  const { dados, comecaCom } = contexto;
  return {
    nome: classe.nome,
    apoio: classe.insolita ? ['Insólita: só o Mestre concede'] : [],
    descricao: classe.descricao,
    secoes: secoesComConteudo([
      { titulo: 'Habilidades', linhas: habilidades(classe.id, contexto) },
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
