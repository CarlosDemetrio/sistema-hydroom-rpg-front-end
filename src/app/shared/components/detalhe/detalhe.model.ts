import { ItemConfigResponse } from '@core/models/item-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { DadosRegras } from '@core/services/regras/regras-jogo.service';
import type { TabelaNpc } from '@core/services/api/npc-tabela-api.service';
import { Parte } from '@core/services/regras/partes.catalogo';

export type TipoDetalhe =
  | 'vantagem' | 'raca' | 'classe' | 'item' | 'habilidade' | 'badalar'
  | 'atributo' | 'aptidao' | 'tipoAptidao' | 'bonus' | 'nivel' | 'pontosVantagem' | 'categoria' | 'membro'
  | 'prospeccao' | 'genero' | 'indole' | 'presenca'
  | 'kit' | 'condicao' | 'moeda' | 'npcDificuldade' | 'companheiroModelo' | 'raridade' | 'tipoItem';
export interface Ligacao { tipo: TipoDetalhe; id: number; }
export interface LinhaDetalhe {
  texto: string;
  ligacao?: Ligacao;
  /** Subtítulo de um grupo de linhas */
  titulo?: boolean;
  /** Antes do texto */
  desenho?: { icone?: string | null; imagem?: ImagemCadastro | null };
  /** Desenhado por moeda depois do rótulo, no lugar do `texto` */
  preco?: { rotulo: string; valor: number; moedas: MoedaConfig[] };
}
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
  /** Só de item: desenhado quando não há foto */
  desenho?: { icone?: string | null; categoria?: string | null };
  descricao?: string | null;
  secoes: SecaoDetalhe[];
}

export type DadosDetalhe = DadosRegras;

/** O que só a tela carregou e o pacote de regras não traz */
export interface DadosDaTela {
  atributos?: { id: number; nome: string }[];
  /** O atributo que diz quanto se carrega */
  atributoCarga?: { nome: string; formulaImpeto?: string | null } | null;
  listas?: Record<'ATRIBUTO' | 'APTIDAO' | 'BONUS', { id: number; nome: string }[]>;
  tabelaNpc?: TabelaNpc | null;
}

/** O que as funções que montam o detalhe precisam além do próprio registro */
export interface ContextoDetalhe {
  dados: DadosDetalhe | null;
  porNivel: boolean;
  ligada: (parte: Parte) => boolean;
  podeEditar: boolean;
  /** Com papel de jogador, o que só o Mestre sabe fica sem nome */
  jogador?: boolean;
  /** Moedas do jogo, para dizer os preços */
  moedas?: MoedaConfig[];
  /** Item inteiro: `undefined` ainda carrega, `null` falhou */
  itemCompleto?: ItemConfigResponse | null;
  /** Dinheiro e itens com que raça ou classe começam */
  comecaCom?: string[];
  tela?: DadosDaTela;
}

/** Seção ou linha sem valor não aparece: o corte é só aqui */
export const secoesComConteudo = (secoes: SecaoDetalhe[]): SecaoDetalhe[] =>
  secoes.filter((s) => s.carregando || s.linhas?.some((l) => l.texto) || s.tabela?.valores.length);

export const linhas = (...textos: (string | null | undefined | false)[]): LinhaDetalhe[] =>
  textos.filter((t): t is string => !!t).map((texto) => ({ texto }));

/** Registro com quase nada: a gaveta diz que não há descrição, para não abrir em branco */
export const comFraseDeVazio = (detalhe: Detalhe): Detalhe =>
  detalhe.descricao || detalhe.imagem || detalhe.secoes.length
    ? detalhe
    : { ...detalhe, descricao: 'Sem descrição ainda.' };

/** Monta o detalhe de um cadastro: corta o que está vazio */
export const montarDetalhe = ({ secoes = [], apoio = [], ...resto }: Partial<Detalhe> & { nome: string }): Detalhe =>
  comFraseDeVazio({ ...resto, apoio, secoes: secoesComConteudo(secoes) });
