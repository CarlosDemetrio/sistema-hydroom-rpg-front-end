/** Listas que todo arquivo de configurações traz: sem elas o servidor recusa */
const OBRIGATORIAS = ['atributos', 'tiposAptidao', 'aptidoes', 'bonus', 'classes', 'dadosProspeccao', 'generos',
  'indoles', 'membrosCorpo', 'niveis', 'presencas', 'racas', 'vantagens'];

const NOMES: [string, string, string][] = [
  ['atributos', 'atributo', 'atributos'],
  ['tiposAptidao', 'tipo de aptidão', 'tipos de aptidão'],
  ['aptidoes', 'aptidão', 'aptidões'],
  ['bonus', 'bônus', 'bônus'],
  ['classes', 'classe', 'classes'],
  ['racas', 'raça', 'raças'],
  ['niveis', 'nível', 'níveis'],
  ['categoriasVantagem', 'categoria de vantagem', 'categorias de vantagem'],
  ['vantagens', 'vantagem', 'vantagens'],
  ['pontosVantagem', 'linha de pontos de vantagem', 'linhas de pontos de vantagem'],
  ['generos', 'gênero', 'gêneros'],
  ['indoles', 'índole', 'índoles'],
  ['presencas', 'presença', 'presenças'],
  ['membrosCorpo', 'parte do corpo', 'partes do corpo'],
  ['dadosProspeccao', 'dado de prospecção', 'dados de prospecção'],
  ['raridades', 'raridade', 'raridades'],
  ['tiposItem', 'tipo de item', 'tipos de item'],
  ['itens', 'item', 'itens'],
  ['kits', 'kit', 'kits'],
  ['moedas', 'moeda', 'moedas'],
  ['habilidades', 'habilidade', 'habilidades'],
  ['badalares', 'Badalar', 'Badalares'],
  ['condicoes', 'condição', 'condições'],
  ['dificuldadesNpc', 'dificuldade de NPC', 'dificuldades de NPC'],
  ['modelosCompanheiro', 'modelo de companheiro', 'modelos de companheiro'],
];

export interface ArquivoLido {
  conteudo: Record<string, unknown>;
  /** Há o que perguntar: o arquivo traz regras do jogo ou moedas */
  regrasOuMoedas: boolean;
  itensComPreco: boolean;
  /** Classe ou raça que começa com dinheiro: cita moedas pelo nome */
  dinheiroInicial: boolean;
}

/** Nulo quando o texto não é uma exportação de configurações */
export function lerConfiguracoes(texto: string): ArquivoLido | null {
  let conteudo: Record<string, unknown>;
  try {
    conteudo = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!OBRIGATORIAS.every((campo) => Array.isArray(conteudo?.[campo]))) return null;
  const lista = (campo: string) =>
    (Array.isArray(conteudo[campo]) ? conteudo[campo] : []) as Record<string, unknown>[];
  return {
    conteudo,
    regrasOuMoedas: !!conteudo['regras'] || lista('moedas').length > 0,
    itensComPreco: lista('itens').some((item) => item?.['valor'] != null),
    dinheiroInicial: [...lista('classes'), ...lista('racas')]
      .some((x) => (x?.['dinheiroInicial'] as unknown[] | undefined)?.length),
  };
}

/** O que vai no pedido: bloco ausente o servidor não mexe */
export function paraEnviar(a: ArquivoLido, completo: boolean): Record<string, unknown> {
  if (completo) return a.conteudo;
  return Object.fromEntries(Object.entries(a.conteudo).filter(([campo]) => campo !== 'regras' && campo !== 'moedas'));
}

/** "64 vantagens", "1 moeda": só o que o pedido traz */
export function oQueEntra(pedido: Record<string, unknown>): string[] {
  return NOMES.flatMap(([campo, um, varios]) => {
    const quantos = Array.isArray(pedido[campo]) ? (pedido[campo] as unknown[]).length : 0;
    return quantos ? [`${quantos} ${quantos === 1 ? um : varios}`] : [];
  });
}
