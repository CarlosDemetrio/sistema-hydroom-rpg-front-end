import { ContextoDetalhe, Detalhe } from './detalhe.model';

export const contexto = (extra: Record<string, unknown> = {}): ContextoDetalhe =>
  ({ dados: null, porNivel: false, ligada: () => true, podeEditar: true, ...extra }) as ContextoDetalhe;

/** O que se lê no detalhe: título da seção e o texto de cada linha */
export const secoes = (d: Detalhe): [string, string[]][] =>
  d.secoes.map((s) => [s.titulo, (s.linhas ?? []).map((l) => l.texto)]);
