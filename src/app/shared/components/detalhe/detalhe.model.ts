import { ItemConfigResponse } from '@core/models/item-config.model';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { DadosRegras } from '@core/services/regras/regras-jogo.service';
import { Parte } from '@core/services/regras/partes.catalogo';

export type TipoDetalhe = 'vantagem' | 'raca' | 'classe' | 'item' | 'habilidade';
export interface Ligacao { tipo: TipoDetalhe; id: number; }
export interface LinhaDetalhe { texto: string; ligacao?: Ligacao; }
export interface SecaoDetalhe {
  titulo: string;
  linhas?: LinhaDetalhe[];
  tabela?: { colunas: string[]; valores: string[][] };
  /** Ainda vem do servidor: a seção mostra o esqueleto */
  carregando?: boolean;
}
export interface Detalhe {
  nome: string;
  apoio: string[];
  cor?: string | null;
  imagem?: ImagemCadastro | null;
  descricao?: string | null;
  secoes: SecaoDetalhe[];
}

export type DadosDetalhe = DadosRegras;

/** O que as funções que montam o detalhe precisam além do próprio registro */
export interface ContextoDetalhe {
  dados: DadosDetalhe | null;
  porNivel: boolean;
  ligada: (parte: Parte) => boolean;
  podeEditar: boolean;
  /** Com papel de jogador, o que só o Mestre sabe fica sem nome */
  jogador?: boolean;
  /** Nome da moeda dos preços */
  moeda?: string;
  /** Item inteiro: `undefined` ainda carrega, `null` falhou */
  itemCompleto?: ItemConfigResponse | null;
  /** Dinheiro e itens com que raça ou classe começam */
  comecaCom?: string[];
}

/** Seção ou linha sem valor não aparece: o corte é só aqui */
export const secoesComConteudo = (secoes: SecaoDetalhe[]): SecaoDetalhe[] =>
  secoes.filter((s) => s.carregando || s.linhas?.some((l) => l.texto) || s.tabela?.valores.length);

export const linhas = (...textos: (string | null | undefined | false)[]): LinhaDetalhe[] =>
  textos.filter((t): t is string => !!t).map((texto) => ({ texto }));
