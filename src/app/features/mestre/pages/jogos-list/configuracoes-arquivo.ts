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
  /** "64 vantagens", "1 moeda": só o que o arquivo traz */
  entram: string[];
  regras: boolean;
  moedas: boolean;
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
  const quantos = (campo: string) => (Array.isArray(conteudo[campo]) ? (conteudo[campo] as unknown[]).length : 0);
  return {
    conteudo,
    entram: NOMES.filter(([campo]) => quantos(campo))
      .map(([campo, um, varios]) => `${quantos(campo)} ${quantos(campo) === 1 ? um : varios}`),
    regras: !!conteudo['regras'],
    moedas: quantos('moedas') > 0,
  };
}
