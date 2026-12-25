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
}

/** Seção ou linha sem valor não aparece: o corte é só aqui */
export const secoesComConteudo = (secoes: SecaoDetalhe[]): SecaoDetalhe[] =>
  secoes.filter((s) => s.linhas?.some((l) => l.texto) || s.tabela?.valores.length);

export const linhas = (...textos: (string | null | undefined | false)[]): LinhaDetalhe[] =>
  textos.filter((t): t is string => !!t).map((texto) => ({ texto }));
