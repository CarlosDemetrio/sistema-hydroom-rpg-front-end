import { HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { comparavel } from '@core/calculo/aparencia';
import { ConfigApiService } from '@core/services/api/config-api.service';
import type { Parte } from '@core/services/regras/partes.catalogo';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** São 19 buscas de apoio de uma vez: se falharem, não viram 19 avisos de erro na tela. */
const semAviso = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);

export interface ItemConfig {
  rota: string;
  /** Endereço inteiro, para a tela que mora fora das configurações. */
  endereco?: string;
  label: string;
  descricao: string;
  icon: string;
  /** Outras palavras por que a pessoa procura a tela. */
  palavras?: string[];
  /** Sem pelo menos um item, nenhuma ficha pode ser criada. */
  obrigatorio?: boolean;
  /** Some do menu quando o Mestre desliga a parte. */
  parte?: Parte;
  /** Só com as conexões de IA ligadas. */
  ia?: boolean;
  contar?: (api: ConfigApiService, jogoId: number) => Observable<number>;
}

/** As telas das configurações: o que se mexe mais vem primeiro, as tabelas de apoio depois. */
export const GRUPOS_CONFIG: { nome: string; itens: ItemConfig[] }[] = [
  {
    nome: 'Jogo',
    itens: [
      { rota: 'regras', palavras: ['peso', 'carga', 'essência', 'desligar', 'ligar', 'custo das vantagens', 'durabilidade', 'desgaste', 'renascimento', 'ascensão', 'sessão', 'glória', 'vida inicial', 'ameaça', 'luta', 'conflito', 'diferença'], label: 'Regras do jogo', descricao: 'O que vale neste jogo', icon: 'pi pi-sliders-h' },
    ],
  },
  {
    nome: 'Personagem',
    itens: [
      { rota: 'racas', palavras: ['kit', 'itens iniciais'], label: 'Raças', descricao: 'Humano, Elfo etc.', icon: 'pi pi-users', obrigatorio: true, contar: (api, id) => tamanho(api.listRacas(id, undefined, semAviso)) },
      { rota: 'classes', palavras: ['kit', 'itens iniciais'], label: 'Classes', descricao: 'Guerreiro, Mago etc.', icon: 'pi pi-shield', obrigatorio: true, contar: (api, id) => tamanho(api.listClasses(id, undefined, semAviso)) },
      { rota: 'atributos', label: 'Atributos', descricao: 'Força, Agilidade, Vigor etc.', icon: 'pi pi-chart-bar', obrigatorio: true, contar: (api, id) => tamanho(api.listAtributos(id, undefined, semAviso)) },
      { rota: 'aptidoes', parte: 'APTIDOES', label: 'Aptidões', descricao: 'Perícias e habilidades', icon: 'pi pi-star', obrigatorio: true, contar: (api, id) => tamanho(api.listAptidoes(id, undefined, semAviso)) },
      { rota: 'tipos-aptidao', parte: 'APTIDOES', label: 'Tipos de aptidão', descricao: 'Física, Mental etc.', icon: 'pi pi-tags', contar: (api, id) => tamanho(api.listTiposAptidao(id, semAviso)) },
      { rota: 'generos', label: 'Gêneros', descricao: 'Masculino, Feminino etc.', icon: 'pi pi-user', obrigatorio: true, contar: (api, id) => tamanho(api.listGeneros(id, undefined, semAviso)) },
      { rota: 'indoles', label: 'Índoles', descricao: 'Alinhamentos de personagem', icon: 'pi pi-heart', obrigatorio: true, contar: (api, id) => tamanho(api.listIndoles(id, undefined, semAviso)) },
      { rota: 'presencas', label: 'Presenças', descricao: 'Como o personagem se impõe', icon: 'pi pi-sparkles', obrigatorio: true, contar: (api, id) => tamanho(api.listPresencas(id, undefined, semAviso)) },
      { rota: 'companheiro-modelos', palavras: ['águia', 'lobo', 'montaria', 'invocação', 'capanga', 'pet'], parte: 'COMPANHEIROS', label: 'Modelos de companheiro', descricao: 'Animais e capangas prontos', icon: 'pi pi-id-card', contar: (api, id) => tamanho(api.listCompanheiroModelos(id, semAviso)) },
    ],
  },
  {
    nome: 'Evolução',
    itens: [
      { rota: 'vantagens', palavras: ['insólitus', 'título', 'desvantagem'], label: 'Vantagens', descricao: 'Vantagens e insólitus', icon: 'pi pi-star-fill', contar: (api, id) => tamanho(api.listVantagens(id, undefined, semAviso)) },
      { rota: 'categorias-vantagem', label: 'Categorias de vantagem', descricao: 'Combate, Magia, Social etc.', icon: 'pi pi-tag', contar: (api, id) => tamanho(api.listCategoriasVantagem(id, semAviso)) },
      { rota: 'pontos-vantagem', label: 'Pontos de vantagem', descricao: 'Pontos ganhos por nível', icon: 'pi pi-star', contar: (api, id) => tamanho(api.listPontosVantagem(id, semAviso)) },
      { rota: 'niveis', palavras: ['XP', 'experiência', 'nível'], label: 'Níveis', descricao: 'Progressão de XP', icon: 'pi pi-arrow-up', obrigatorio: true, contar: (api, id) => tamanho(api.listNiveis(id, semAviso)) },
    ],
  },
  {
    nome: 'Na mesa',
    itens: [
      { rota: 'bonus', palavras: ['fórmula', 'defesa', 'esquiva', 'bloqueio', 'reflexo'], label: 'Bônus', descricao: 'Valores calculados por fórmula', icon: 'pi pi-plus-circle', contar: (api, id) => tamanho(api.listBonus(id, undefined, semAviso)) },
      { rota: 'habilidades', parte: 'HABILIDADES', label: 'Habilidades', descricao: 'Ataques, técnicas e manobras', icon: 'pi pi-bolt', contar: (api, id) => tamanho(api.listHabilidades(id, semAviso)) },
      { rota: 'badalares', parte: 'BADALARES', label: 'Badalares', descricao: 'Fundamentos para montar habilidades', icon: 'pi pi-clone', contar: (api, id) => tamanho(api.listBadalares(id, semAviso)) },
      { rota: 'condicoes', palavras: ['veneno'], parte: 'CONDICOES', label: 'Condições', descricao: 'Caído, envenenado etc.', icon: 'pi pi-exclamation-circle', contar: (api, id) => tamanho(api.listCondicoes(id, semAviso)) },
      { rota: 'membros-corpo', parte: 'DANO_MEMBRO', label: 'Membros do corpo', descricao: 'Cabeça, Braços, Pernas etc.', icon: 'pi pi-android', contar: (api, id) => tamanho(api.listMembrosCorpo(id, undefined, semAviso)) },
      { rota: 'prospeccao', palavras: ['dados'], parte: 'PROSPECCAO', label: 'Prospecção', descricao: 'Sistema de dados', icon: 'pi pi-box', contar: (api, id) => tamanho(api.listDadosProspeccao(id, semAviso)) },
      { rota: 'npc-dificuldades', palavras: ['tabela', 'nível', 'ascensão', 'chefe', 'glória', 'renascimento'], label: 'Dificuldades de NPC', descricao: 'Força do NPC por nível e etapa', icon: 'pi pi-gauge', contar: (api, id) => tamanho(api.listNpcDificuldades(id, semAviso)) },
    ],
  },
  {
    nome: 'Itens e dinheiro',
    itens: [
      { rota: 'itens', label: 'Catálogo de itens', descricao: 'Itens disponíveis no jogo', icon: 'pi pi-box', contar: (api, id) => api.contarItens(id, semAviso) },
      { rota: 'kits', palavras: ['equipamento', 'mochila'], label: 'Kits de aventureiro', descricao: 'Conjuntos de itens prontos', icon: 'pi pi-briefcase', contar: (api, id) => tamanho(api.listKits(id, semAviso)) },
      { rota: 'tipos-item', palavras: ['arma', 'armadura'], label: 'Tipos de item', descricao: 'Espada, Armadura, Poção etc.', icon: 'pi pi-tag', contar: (api, id) => tamanho(api.listTiposItem(id, semAviso)) },
      { rota: 'raridades-item', label: 'Raridades', descricao: 'Comum, Raro, Épico etc.', icon: 'pi pi-star', contar: (api, id) => tamanho(api.listRaridadesItem(id, semAviso)) },
      { rota: 'moedas', palavras: ['dinheiro', 'preço'], label: 'Moedas', descricao: 'O dinheiro do jogo', icon: 'pi pi-wallet', contar: (api, id) => tamanho(api.listMoedas(id, semAviso)) },
    ],
  },
  {
    nome: 'Inteligência artificial',
    itens: [
      { rota: 'propostas-ia', endereco: '/ia/propostas', ia: true, palavras: ['IA', 'Claude', 'ChatGPT', 'Gemini'], label: 'Propostas da IA', descricao: 'Conferir, aplicar e desfazer', icon: 'pi pi-sparkles' },
    ],
  },
];

export const TELAS_CONFIG: ItemConfig[] = GRUPOS_CONFIG.flatMap(g => g.itens);

/**
 * Telas cujo nome, descrição ou palavra contém o texto, sem acento nem caixa. Vazio: todas.
 * A ordem é a do que o Enter deve abrir: nome que começa, nome que contém, palavra, descrição;
 * em cada faixa, a ordem do menu.
 */
export function acharTelas(texto: string): ItemConfig[] {
  const procurado = comparavel(texto);
  if (!procurado) return TELAS_CONFIG;
  const contem = (campo: string) => comparavel(campo).includes(procurado);
  const faixa = (t: ItemConfig): number => {
    if (comparavel(t.label).startsWith(procurado)) return 0;
    if (contem(t.label)) return 1;
    if (t.palavras?.some(contem)) return 2;
    return contem(t.descricao) ? 3 : 4;
  };
  return TELAS_CONFIG.filter(t => faixa(t) < 4).sort((a, b) => faixa(a) - faixa(b));
}

function tamanho(lista: Observable<unknown[]>): Observable<number> {
  return lista.pipe(map(itens => itens.length));
}
