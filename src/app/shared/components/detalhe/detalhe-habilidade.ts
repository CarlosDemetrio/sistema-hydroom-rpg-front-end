import { classesDe } from '@core/calculo/escada-habilidade';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ContextoDetalhe, Detalhe, linhas, secoesComConteudo } from './detalhe.model';

export function detalheHabilidade(h: HabilidadeConfig, { ligada, dados }: ContextoDetalhe): Detalhe {
  const cadastrados = (dados?.badalares ?? []) as { id: number; nome: string }[];
  const usados = ligada('BADALARES') ? (h.badalares ?? []) : [];
  const classes = (dados?.classes ?? []) as { id?: number; nome: string }[];
  const todas = (dados?.habilidades ?? []) as HabilidadeConfig[];
  const nomes = new Map(classes.map((c) => [c.id!, c.nome]));
  const habilidade = (id: number) => ({ tipo: 'habilidade' as const, id });
  const anterior = todas.find((o) => o.id === h.evoluiDeId);
  return {
    nome: h.nome,
    apoio: [
      classesDe(h.classeIds, nomes),
      h.nivelMinimo ? `Nível ${h.nivelMinimo}` : '',
      ligada('ESSENCIA') && h.custoEssencia ? `${h.custoEssencia} de essência` : '',
    ].filter(Boolean),
    descricao: h.descricao,
    secoes: secoesComConteudo([
      { titulo: 'Dano ou efeito', linhas: linhas(h.danoEfeito) },
      // Apagado do cadastro continua escrito, só sem ligação
      { titulo: 'Badalares', linhas: usados.map((nome) => {
        const achado = cadastrados.find((b) => b.nome === nome);
        return achado ? { texto: nome, ligacao: { tipo: 'badalar' as const, id: achado.id } } : { texto: nome };
      }) },
      { titulo: 'Classes', linhas: (h.classeIds ?? []).map((id) => {
        const nome = nomes.get(id);
        return nome ? { texto: nome, ligacao: { tipo: 'classe' as const, id } } : { texto: 'Classe excluída' };
      }) },
      { titulo: 'Evolui de', linhas: anterior ? [{ texto: anterior.nome, ligacao: habilidade(anterior.id) }] : [] },
      { titulo: 'Evolui para', linhas: todas.filter((o) => o.evoluiDeId === h.id)
        .map((o) => ({ texto: o.nome, ligacao: habilidade(o.id) })) },
      { titulo: 'Tags', linhas: linhas(h.tags?.join(' · ')) },
    ]),
  };
}
