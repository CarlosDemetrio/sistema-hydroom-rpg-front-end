import { AlvoCondicao, CondicaoConfig, comSinal } from '@core/models/condicao.model';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

export const ALVOS: { valor: AlvoCondicao; rotulo: string; parte?: 'APTIDOES' | 'ESSENCIA' | 'AMEACA' }[] = [
  { valor: 'ATRIBUTO', rotulo: 'Atributo' },
  { valor: 'APTIDAO', rotulo: 'Aptidão', parte: 'APTIDOES' },
  { valor: 'BONUS', rotulo: 'Bônus' },
  { valor: 'VIDA', rotulo: 'Vida total' },
  { valor: 'ESSENCIA', rotulo: 'Essência total', parte: 'ESSENCIA' },
  { valor: 'AMEACA', rotulo: 'Ameaça', parte: 'AMEACA' },
];

export type ListaDeAlvo = 'ATRIBUTO' | 'APTIDAO' | 'BONUS';
export const temLista = (alvo: AlvoCondicao): alvo is ListaDeAlvo =>
  alvo === 'ATRIBUTO' || alvo === 'APTIDAO' || alvo === 'BONUS';

export function duracaoEmTexto(c: CondicaoConfig): string {
  if (c.duracaoTipo === 'RODADAS') return c.duracaoRodadas === 1 ? '1 rodada' : `${c.duracaoRodadas} rodadas`;
  return c.duracaoTipo === 'ATE_DESCANSAR' ? 'Até descansar' : 'Até retirar';
}

/** Cada mudança por extenso, com o dano por rodada no fim */
export function mudancasDaCondicao(
  c: CondicaoConfig,
  listas?: Record<ListaDeAlvo, { id: number; nome: string }[]>,
): string[] {
  const textos = (c.efeitos ?? []).map((e) => {
    const nome = temLista(e.alvo)
      ? listas?.[e.alvo].find((o) => o.id === e.alvoConfigId)?.nome
      : ALVOS.find((a) => a.valor === e.alvo)?.rotulo;
    return `${nome ?? '…'} ${comSinal(e.valor)}`;
  });
  if (c.danoPorRodada) textos.push(`${c.danoPorRodada} de dano por rodada`);
  return textos;
}

export function detalheCondicao(c: CondicaoConfig, { tela, dados }: ContextoDetalhe): Detalhe {
  // Aberta por uma ligação (a condição que um item dá), não há tela: os nomes vêm do pacote de regras
  const listas = tela?.listas ?? {
    ATRIBUTO: dados?.atributos ?? [], APTIDAO: dados?.aptidoes ?? [], BONUS: dados?.bonus ?? [],
  };
  return montarDetalhe({
    nome: c.nome,
    apoio: [duracaoEmTexto(c)],
    cor: c.cor,
    descricao: c.descricao,
    secoes: [
      { titulo: 'O que muda', linhas: linhas(...mudancasDaCondicao(c, listas)) },
      { titulo: 'Acumula', linhas: linhas(c.acumula && 'Sim, os efeitos somam.') },
      { titulo: 'Quem aplica', linhas: linhas(c.jogadorPodeAplicar ? 'Também o jogador' : 'Só o Mestre') },
    ],
  });
}
