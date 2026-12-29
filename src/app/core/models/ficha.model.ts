import type { CondicaoAplicavel, FichaCondicao } from './condicao.model';
import { Carga } from './carga.model';

/**
 * Status de uma ficha. Alinhado com backend FichaStatus enum.
 * - RASCUNHO: wizard nao concluido, campos obrigatorios podem estar incompletos
 * - ATIVA: ficha completa e em uso
 * - MORTA: personagem morto em jogo (nao pode ser deletada)
 * - ABANDONADA: personagem abandonado pelo jogador (nao pode ser deletada)
 */
export type FichaStatus = 'RASCUNHO' | 'ATIVA' | 'MORTA' | 'ABANDONADA';

// ==================== VISIBILIDADE NPC ====================

/**
 * Item de acesso de um jogador a um NPC.
 * Alinhado com backend JogadorAcessoItem.
 */
export interface JogadorAcessoItem {
  jogadorId: number;
  jogadorNome: string;
  /** null quando o jogador ainda não tem ficha no jogo. */
  nomePersonagem: string | null;
}

/**
 * Resposta do endpoint GET /api/v1/fichas/{fichaId}/visibilidade.
 * Alinhado com backend FichaVisibilidadeResponse.
 */
export interface FichaVisibilidadeResponse {
  fichaId: number;
  visivelGlobalmente: boolean;
  jogadoresComAcesso: JogadorAcessoItem[];
}

/**
 * DTO para atualizar o acesso dos jogadores a um NPC.
 * Alinhado com backend AtualizarVisibilidadeRequest.
 */
export interface AtualizarVisibilidadeDto {
  jogadoresIds: number[];
  /** true: a lista enviada passa a ser a única com acesso. */
  substituir: boolean;
}

/**
 * Evento emitido pelo NpcVisibilidadeComponent ao salvar.
 */
export interface NpcVisibilidadeUpdate {
  visivelGlobalmente: boolean;
  jogadoresComAcesso: number[];
}

/**
 * Character Sheet (Ficha) model
 * Aligned with backend FichaResponse record.
 */
export interface Ficha {
  id: number;
  jogoId: number;
  nome: string;
  jogadorId: number | null;
  racaId: number | null;
  racaNome: string | null;
  classeId: number | null;
  classeNome: string | null;
  generoId: number | null;
  generoNome: string | null;
  indoleId: number | null;
  indoleNome: string | null;
  presencaId: number | null;
  presencaNome: string | null;
  nivel: number;
  xp: number;
  renascimentos: number;
  isNpc: boolean;
  descricao: string | null;
  /** Status da ficha. RASCUNHO indica wizard nao concluido. */
  status: FichaStatus;
  dataCriacao: string;
  dataUltimaAtualizacao: string;
  /**
   * Indica se o NPC é visível para todos os jogadores do jogo.
   * Presente apenas em fichas com isNpc=true.
   */
  visivelGlobalmente?: boolean;
  /** O dono está banido do jogo. Só o Mestre recebe, e só quando é verdade */
  contaBanida?: boolean;
  /** Tags do NPC. Só o Mestre recebe: nula para o Jogador */
  tags?: string[] | null;
  /**
   * Para o Jogador autenticado: indica se ele tem acesso granular aos stats do NPC.
   * Presente apenas quando o Jogador lista fichas e o NPC não é visível globalmente.
   */
  jogadorTemAcessoStats?: boolean;
  /** Imagem de avatar ativa da ficha, para a miniatura. */
  avatarImagemId?: number | null;
  /** Título que aparece junto do nome; vem também no NPC travado */
  titulo?: string | null;
  /**
   * Os três só em companheiro; de um NPC, só o Mestre recebe. Servidor antigo não manda.
   * Companheiro não renasce nem ganha Glória.
   */
  donoFichaId?: number | null;
  donoNome?: string | null;
  tipoCompanheiro?: string | null;
  /** NPC e companheiro: o Mestre liberou passar do total de pontos. Nulo em ficha de jogador */
  semLimiteDePontos?: boolean | null;
}

export const ehCompanheiro = (ficha: Ficha | null | undefined): boolean => ficha?.donoFichaId != null;

export const semLimiteDePontos = (ficha: Ficha | null | undefined): boolean =>
  !!ficha && (ficha.isNpc || ehCompanheiro(ficha)) && ficha.semLimiteDePontos === true;

/** `saldo` é negativo quando passou do total, mesmo sem limite */
export interface SaldoDePontos {
  total: number;
  gastos: number;
  saldo: number;
  /** Só o Mestre recebe, e só de NPC e companheiro: o que um jogador igual teria, e a diferença */
  doJogador: number | null;
  aMais: number | null;
}

export interface BonusAMais {
  bonusConfigId: number | null;
  atributoConfigId: number | null;
  nome: string;
  valor: number;
  origem: 'DIFICULDADE' | 'RENASCIMENTOS';
}

export interface PontosDaFicha {
  atributo: SaldoDePontos;
  /** Nulo com a parte desligada */
  aptidao: SaldoDePontos | null;
  vantagem: SaldoDePontos;
  bonusAMais: BonusAMais[];
}

/** O companheiro sem limite vem com 0 nos `pontosXDisponiveis`; o saldo de verdade está em `pontos` */
export function comSaldoReal(resumo: FichaResumo): FichaResumo {
  const { pontos } = resumo;
  if (!pontos) return resumo;
  return {
    ...resumo,
    pontosAtributoDisponiveis: pontos.atributo.saldo,
    pontosAptidaoDisponiveis: pontos.aptidao?.saldo ?? 0,
    pontosVantagemDisponiveis: pontos.vantagem.saldo,
  };
}

export interface DadoDeRenascimento {
  id: number;
  nome: string;
  faces: number;
}

export interface Renascimento {
  renascimentos: number;
  ascensoes: number;
  limiteRenascimentos: number;
  limiteAscensoes: number;
  dadoProspeccao: DadoDeRenascimento | null;
  dadoAscensao: DadoDeRenascimento | null;
  /** Os três: servidor antigo não manda. Nulo no fim da escada */
  proximo?: TipoRenascimento | null;
  /** Menor nível que permite, se o atual não permite */
  abreNoNivel?: number | null;
  pode?: boolean;
}

export type TipoRenascimento = 'RENASCIMENTO' | 'ASCENSAO';

export interface RenascerDto {
  tipo: TipoRenascimento;
  numero: number;
  motivo?: string;
  /** Só os que mudaram */
  bases?: { atributoConfigId: number; base: number }[];
  ganhosBase?: { atributoConfigId: number; valor: number }[];
  outros?: { atributoConfigId?: number; bonusConfigId?: number; valor: number }[];
  simular?: boolean;
  /** Ascende mesmo sem a Glória da etapa */
  passarPorCima?: boolean;
}

export interface RetratoDoRenascimento {
  nivel: number;
  xp: number;
  vidaTotal: number;
  essenciaTotal: number | null;
  ameacaTotal: number | null;
  pontosAtributo: number;
  pontosAptidao: number;
  pontosVantagem: number;
}

export interface AtributoNoRenascimento {
  atributoConfigId: number;
  nome: string;
  baseAntes: number;
  nivelAntes: number;
  baseDepois: number;
  nivelDepois: number;
  totalAntes: number;
  totalDepois: number;
}

export interface RenascimentoPrevia {
  tipo: TipoRenascimento;
  numero: number;
  limite: number;
  atoId: number | null;
  dado: DadoDeRenascimento | null;
  prospeccoes: number;
  antes: RetratoDoRenascimento;
  depois: RetratoDoRenascimento;
  atributos: AtributoNoRenascimento[];
  companheiros: string[];
  encheu: boolean;
  avisos: string[];
  /** Os quatro: zero quando o jogo não dá (ou na ascensão) */
  dadoBase?: number;
  pontosVantagemGanhos?: number;
  pontosOutros?: number;
  pontosOutrosUsados?: number;
}

export interface AtoDeRenascimento {
  id: number;
  tipo: TipoRenascimento;
  numero: number;
  desfeitoEm?: string | null;
  /** A linha dele no histórico de XP, e a de quando foi desfeito */
  lancamentoXpId?: number | null;
  lancamentoXpDesfeitoId?: number | null;
  podeDesfazer?: boolean;
  /** Feito fora do aplicativo: `numero` é o total daquele tipo e não se desfaz */
  informado?: boolean;
  /** Os dois totais da linha informada; nulos em informe antigo */
  renascimentos?: number | null;
  ascensoes?: number | null;
  criadoEm?: string;
  autorNome?: string;
  /** Do informado: o que o Mestre digitou por cima do calculado */
  pontosAptidaoDigitados?: number | null;
  pontosVantagemDigitados?: number | null;
}

/**
 * Resumo calculado de uma ficha (GET /api/v1/fichas/{id}/resumo)
 *
 * Todos os campos são retornados pelo backend (Spec 009-T5 garantiu essenciaAtual/vidaAtual).
 * vidaAtual e essenciaAtual refletem o estado atual de combate; quando a ficha está com
 * vida/essência cheia, o backend retorna o mesmo valor que vidaTotal/essenciaTotal.
 */
export interface FichaResumo {
  /** Nulo com a parte desligada e no NPC visto por jogador; servidor antigo não manda */
  renascimento?: Renascimento | null;
  /** Teto de atributo da ficha, já somados os renascimentos; nulo é sem limite. Servidor antigo não manda */
  limitadorAtributo?: number | null;
  /** XP do nível atual e do próximo já com o que os renascimentos pedem a mais. Sem eles, vale a tabela */
  xpNivelAtual?: number | null;
  xpProximoNivel?: number | null;
  numeroSorte?: number | null;
  id: number;
  nome: string;
  nivel: number;
  xp: number;
  racaNome: string | null;
  classeNome: string | null;
  atributosTotais: Record<string, number>;
  bonusTotais: Record<string, number>;
  vidaTotal: number;
  /** Vida atual em combate. Igual a vidaTotal quando a ficha está com vida cheia. */
  vidaAtual: number;
  essenciaTotal: number | null;
  /** Essência atual (não gasta). Igual a essenciaTotal quando a ficha está com essência cheia. */
  essenciaAtual: number | null;
  ameacaTotal: number | null;
  /** Totais antes do corte em zero; servidor antigo não manda */
  vidaBruta?: number;
  essenciaBruta?: number | null;
  /** Os próximos pontos distribuídos entram no atual; servidor antigo não manda */
  pontosSomamNoAtual?: boolean | null;
  /** Pontos de vantagem disponíveis para gastar. Calculado pelo backend (Spec 012/T5). */
  pontosVantagemDisponiveis: number;
  /** Pontos de atributo disponíveis para distribuir. Calculado pelo backend (Spec 012/T5). */
  pontosAtributoDisponiveis: number;
  /** Pontos de aptidão disponíveis para distribuir. Calculado pelo backend (Spec 012/T5). */
  pontosAptidaoDisponiveis: number;
  /** Total, gastos e saldo de cada tipo; nulo para o jogador que olha um NPC */
  pontos?: PontosDaFicha | null;
  titulo?: string | null;
  /** Como `renascimento` */
  gloria?: GloriaDaFicha | null;
  /** De onde vem cada número; só o GET do resumo manda */
  origens?: {
    atributos: OrigensDeUmNumero[];
    aptidoes?: OrigensDeUmNumero[];
    bonus?: OrigensDeUmNumero[];
    vida?: OrigensDeUmNumero;
    /** Nulo com a parte desligada */
    essencia?: OrigensDeUmNumero | null;
  } | null;
}

/** `total` é tudo que já soma; `paraAscender` é 0 quando a ascensão não exige */
export interface GloriaDaFicha {
  noCiclo: number;
  maximo: number;
  paraAscender: number;
  total: number;
}

export interface OrigensDeUmNumero {
  /** Id da linha na ficha */
  id: number;
  configId: number | null;
  nome: string;
  total: number;
  origens: OrigemValor[];
}

/**
 * Resultado de duplicação de ficha (POST /api/v1/fichas/{id}/duplicar)
 */
export interface DuplicarFichaResponse {
  fichaId: number;
  nome: string;
  isNpc: boolean;
}

// ==================== ATRIBUTOS DIRETOS ====================

/**
 * DTO para atualização em lote de atributos de uma ficha.
 * Alinhado com backend AtualizarAtributoRequest record.
 * Endpoint: PUT /api/v1/fichas/{id}/atributos
 */
export interface AtualizarAtributoDto {
  atributoConfigId: number;
  base: number;
  nivel?: number;
  outros?: number;
}

/**
 * Resposta de atributo após atualização em lote.
 * Alinhado com backend FichaAtributoResponse record.
 * Nota: o backend retorna `atributoAbreviacao`, não `atributoSigla`.
 */
export interface FichaAtributoResponse {
  id: number;
  atributoConfigId: number;
  atributoNome: string;
  /** Abreviação do atributo (ex: "FOR", "AGI"). Campo backend: atributoAbreviacao. */
  atributoAbreviacao: string;
  base: number;
  nivel: number;
  outros: number;
  /** Total calculado pelo backend: base + nivel + outros + bônus de raça */
  total: number;
  /** Valor de ímpeto calculado pelo backend via fórmula do atributo */
  impeto: number;
}

// ==================== VANTAGENS ====================

/**
 * Vantagem comprada de uma ficha.
 * Alinhado com backend FichaVantagemResponse record.
 */
export interface FichaVantagemResponse {
  id: number;
  vantagemConfigId: number;
  nomeVantagem: string;
  nivelAtual: number;
  nivelMaximo: number;
  custoPago: number;
  /** null no nível máximo ou quando a fórmula de custo é inválida. */
  custoProximoNivel?: number | null;
  /** VANTAGEM custa pontos, INSOLITUS é dado pelo Mestre e DESVANTAGEM devolve pontos. */
  tipoVantagem?: 'VANTAGEM' | 'INSOLITUS' | 'DESVANTAGEM' | 'TITULO';
  /** Quem deu: JOGADOR, MESTRE ou SISTEMA (raça ou classe) */
  origem?: string | null;
  /** De onde veio de verdade, calculado na leitura; ausente no servidor antigo, nulo sem como dizer */
  concedidaPor?: 'RACA' | 'CLASSE' | 'MESTRE' | 'COMPRADA' | null;
  /** Só desvantagem: total devolvido no nível atual */
  pontosDevolvidos?: number;
  /** Vazia quando a vantagem não dá dado */
  dados?: DadoVantagem[];
  /** Nomes dos itens equipados que dão ou elevam isto; vazia ou ausente quando nenhum */
  pelosItens?: string[];
  /** O nível sem os itens; nulo quando a vantagem só vem de um */
  nivelComprado?: number | null;
}

/** Um dado que evolui com vantagens; `proximo*` é nulo quando não há o que subir. */
export interface DadoVantagem {
  nome: string;
  dado: string;
  proximoDado: string | null;
  proximoNivel: number | null;
  proximaVantagem: string | null;
  /** Nome do item que dá o dado; ausente ou nulo no de vantagem */
  origem?: string | null;
}

/**
 * DTO para comprar uma vantagem.
 */
export interface ComprarVantagemDto {
  vantagemConfigId: number;
}

/**
 * Dados completos carregados para a FichaDetailPage.
 */
export interface FichaCompletaData {
  ficha: Ficha;
  /** null no NPC travado */
  resumo: FichaResumo | null;
}

// ==================== APTIDOES DIRETAS ====================

/**
 * DTO para atualização em lote de aptidões de uma ficha.
 * Alinhado com backend AtualizarAptidaoRequest record.
 * Endpoint: PUT /api/v1/fichas/{id}/aptidoes
 */
export interface AtualizarAptidaoDto {
  aptidaoConfigId: number;
  base?: number;
  sorte?: number;
  classe?: number;
}

/**
 * Resposta de aptidão após atualização em lote.
 * Alinhado com backend FichaAptidaoResponse record.
 */
export interface FichaAptidaoResponse {
  id: number;
  aptidaoConfigId: number;
  aptidaoNome: string;
  base: number;
  sorte: number;
  classe: number;
  /** Total calculado pelo backend: base + sorte + classe */
  total: number;
  /** Precisa cumprir todos; em cada um, basta uma alternativa */
  requisitos?: RequisitoDaFicha[];
}

export interface AlternativaDaFicha {
  texto: string;
  tem: number | null;
  atendido: boolean;
  aptidaoConfigId: number | null;
  minimo: number | null;
}

export interface RequisitoDaFicha {
  alternativas: AlternativaDaFicha[];
}

// ==================== PROSPECÇÃO ====================

/**
 * Status de um uso de prospecção.
 * Alinhado com backend ProspeccaoUsoStatus enum.
 */
export type ProspeccaoUsoStatus = 'PENDENTE' | 'CONFIRMADO' | 'REVERTIDO';

/**
 * Resposta de um uso de dado de prospecção.
 * Alinhado com backend ProspeccaoUsoResponse record.
 */
export interface ProspeccaoUsoResponse {
  usoId: number;
  dadoNome: string;
  dadoProspeccaoConfigId: number;
  fichaId: number;
  personagemNome: string;
  status: ProspeccaoUsoStatus;
  criadoEm: string;
  /** Gasto para anular um erro crítico */
  anulaErro?: boolean;
  /** false: a sessão do dado acabou e reverter não o devolve */
  devolve?: boolean;
  /** Para que o dado foi usado */
  motivo?: string | null;
}

/**
 * Request para conceder dados de prospecção a uma ficha (Mestre only).
 * Alinhado com backend ConcederProspeccaoRequest record.
 */
export interface ConcederProspeccaoRequest {
  dadoProspeccaoConfigId: number;
  quantidade: number;
}

/**
 * Request para registrar uso de dado de prospecção.
 * Alinhado com backend UsarProspeccaoRequest record.
 */
export interface UsarProspeccaoRequest {
  dadoProspeccaoConfigId: number;
  anulaErro?: boolean;
  /** Até 100 letras */
  motivo?: string;
}

// ==================== ESTADO DE COMBATE ====================

/**
 * Estado de um membro do corpo em combate.
 * Retornado por GET /api/v1/fichas/{id}/estado-combate dentro de FichaEstadoCombate.
 */
export interface MembroEstado {
  membroCorpoConfigId: number;
  nome: string;
  vida: number;
  danoRecebido: number;
  vidaRestante: number;
  /** Verdadeiro quando o dano alcançou a vida do membro. */
  perdido?: boolean;
  /** Onde a parte fica no desenho; servidor antigo não manda (= FORA) */
  posicao?: PosicaoNoCorpo;
}

export type PosicaoNoCorpo =
  | 'CABECA' | 'TRONCO' | 'BRACO_DIREITO' | 'BRACO_ESQUERDO' | 'MAO_DIREITA' | 'MAO_ESQUERDA'
  | 'PERNA_DIREITA' | 'PERNA_ESQUERDA' | 'PE_DIREITO' | 'PE_ESQUERDO' | 'FORA';

/**
 * Estado completo de combate de uma ficha.
 * Alinhado com backend GET /api/v1/fichas/{id}/estado-combate.
 */
export interface FichaEstadoCombate {
  vidaAtual: number;
  vidaTotal: number;
  essenciaAtual: number | null;
  essenciaTotal: number | null;
  membros: MembroEstado[];
  /** Quem pediu pode escrever e a ficha não está morta nem abandonada */
  podeEditar?: boolean;
  /** Vazio com a parte desligada */
  habilidades?: HabilidadeEstado[];
  /** Cresce a cada restauração da ficha; null = nunca restaurada */
  restauracaoId?: number | null;
  /** Nulo com peso e carga desligados */
  carga?: Carga | null;
  /** Um por nome de dado; os de item vêm com `origem` */
  dados?: DadoVantagem[];
  /** Consumíveis da mochila; vazio em rascunho */
  itens?: { id: number; nome: string; quantidade: number }[];
  /** As duas vêm vazias com a parte desligada */
  condicoes?: FichaCondicao[];
  /** O que quem pediu pode aplicar nesta ficha */
  aplicaveis?: CondicaoAplicavel[];
  /** false: neste jogo só o Mestre cura tudo; servidor antigo não manda */
  podeCurarTudo?: boolean;
  /** Ids de `aptidaoConfig` marcadas como favoritas */
  aptidoesFavoritas?: number[];
}

/** Habilidade como vem no estado de combate */
export interface HabilidadeEstado {
  /** Nomes dos itens equipados que dão ou elevam isto; vazia ou ausente quando nenhum */
  pelosItens?: string[];
  id: number;
  nome: string;
  danoEfeito: string | null;
  descricao: string | null;
  custoEssencia: number | null;
}

/** Um toque da aba Sessão. Em `valor`, negativo tira e positivo devolve. */
export interface AcaoSessao {
  /** Gerado no aparelho: repetir o mesmo id não aplica de novo */
  id: string;
  tipo: 'VIDA' | 'ESSENCIA' | 'MEMBRO' | 'ITEM' | 'HABILIDADE' | 'DESFAZER' | 'RESTAURAR' | 'CURAR_TUDO';
  valor?: number;
  membroId?: number;
  /** ITEM: `valor` negativo usa, positivo repõe */
  itemId?: number;
  /** HABILIDADE: o servidor tira o custo; `valor` não vai */
  habilidadeId?: number;
  /** DESFAZER: id da ação a desfazer */
  alvo?: string;
}

/** Efeito real de uma ação; `motivo` explica o que não entrou */
export interface ResultadoAcaoSessao {
  id: string;
  vida: number;
  essencia: number;
  membroId: number | null;
  membro: number;
  motivo: string | null;
  /**
   * Quanto o valor guardado mudou, só quando difere de `vida`: com penalidade temporária o
   * guardado passa do total mostrado. Servidor antigo não manda.
   */
  vidaGuardada?: number;
  essenciaGuardada?: number;
  /** O `restauracaoId` que valia quando esta ação foi aplicada */
  restauracaoId?: number | null;
  itemId?: number | null;
  /** Quanto a quantidade do item mudou de fato */
  item?: number;
  /** Quanto o dano guardado da parte mudou, só quando difere de `membro` */
  membroGuardado?: number;
  /** CURAR_TUDO: quanto saiu do dano de cada parte */
  membros?: { membroId: number; valor: number }[];
}

/** Resposta de POST /api/v1/fichas/{id}/sessao/acoes */
export interface AcoesSessaoResposta {
  estado: FichaEstadoCombate;
  resultados: ResultadoAcaoSessao[];
}

/**
 * Corpo de PUT /api/v1/fichas/{id}/vida. O que não vai não muda.
 * `vidaAtual` presente é o valor final; ausente, o back desconta a diferença do dano dos membros.
 */
export interface AtualizarVidaDto {
  vidaAtual?: number;
  essenciaAtual?: number;
  /** Só os membros que mudaram. */
  membros?: { membroCorpoConfigId: number; danoRecebido: number }[];
}

// ==================== VANTAGENS DISPONÍVEIS ====================

/** Item de GET /api/v1/fichas/{id}/vantagens/disponiveis. */
export interface VantagemDisponivel {
  vantagemConfigId: number;
  nivelAtual: number;
  nivelMaximo: number;
  custoProximoNivel: number | null;
  podeComprar: boolean;
  motivos: string[];
  /** Listas vazias: livre para todos. */
  exclusivaDe?: { racas: string[]; classes: string[] };
  foraDoPerfil?: boolean;
  irregular?: boolean;
}

// ==================== PRÉVIA ====================

/** Corpo de POST /api/v1/fichas/{id}/preview. Chaves: FichaAtributo.id e FichaAptidao.id. */
export interface FichaPreviewDto {
  atributoBase?: Record<number, number>;
  aptidaoBase?: Record<number, number>;
}

/** Espelho de dto/response/OrigemValorResponse.java: uma parcela de um número da ficha. */
export interface OrigemValor {
  origem: 'PONTOS' | 'NIVEL' | 'RACA' | 'CLASSE' | 'VANTAGEM' | 'ITEM' | 'FORMULA'
    | 'GLORIA' | 'AJUSTE' | 'CONDICAO' | 'OUTROS';
  nome: string;
  valor: number;
  insolitus: boolean;
  formula: string | null;
  atributos: Record<string, number> | null;
}

/** Espelho de dto/response/FichaPreviewResponse.java. */
export interface FichaPreview {
  fichaId: number;
  nivel: number;
  xp: number;
  atributos: {
    fichaAtributoId: number;
    atributoConfigId: number;
    nome: string;
    abreviacao: string;
    base: number;
    nivel: number;
    outros: number;
    total: number;
    impeto: number;
    origens?: OrigemValor[];
  }[];
  bonus: {
    fichaBonusId: number;
    bonusConfigId: number;
    nome: string;
    sigla: string;
    base: number;
    vantagens: number;
    classe: number;
    itens: number;
    gloria: number;
    outros: number;
    total: number;
    origens?: OrigemValor[];
  }[];
  vida: {
    vt: number;
    outros: number;
    vidaTotal: number;
    membros: { fichaVidaMembroId: number; membroConfigId: number; nome: string; vida: number }[];
    origens?: OrigemValor[];
  };
  /** `null` com a parte desligada no jogo */
  essencia: { vantagens: number; outros: number; total: number; origens?: OrigemValor[] } | null;
  ameaca: { itens: number; titulos: number; renascimentos: number; outros: number; total: number } | null;
}

// ==================== AJUSTES DO MESTRE ====================

export type AlvoAjuste = 'ATRIBUTO' | 'APTIDAO' | 'BONUS' | 'VIDA' | 'ESSENCIA' | 'AMEACA';
export type CategoriaAjuste = 'GLORIA' | 'OUTROS';

export interface FichaAjusteDto {
  alvo: AlvoAjuste;
  /** Só em atributo, aptidão e bônus */
  alvoConfigId: number | null;
  valor: number;
  nome: string;
  categoria: CategoriaAjuste;
  /** Passa do máximo de Glória do ciclo */
  passarPorCima?: boolean;
}

export interface FichaAjuste extends FichaAjusteDto {
  id: number;
  alvoNome: string;
  criadoPor: string;
  criadoEm: string;
  /** Em que ciclo a Glória foi ganha; nulos na antiga */
  cicloRenascimentos?: number | null;
  cicloAscensoes?: number | null;
}

/** NPC que o Jogador vê sem estatísticas: o servidor só manda nome e avatar */
export const npcTravado = (ficha: Ficha): boolean => ficha.isNpc && ficha.jogadorTemAcessoStats === false;

export const miniaturaDoAvatar = (ficha: Ficha): string | null =>
  ficha.avatarImagemId
    ? `/api/v1/fichas/${ficha.id}/imagens/${ficha.avatarImagemId}/arquivo?tamanho=miniatura`
    : null;

export interface XpLancamento {
  id: number;
  /** EDICAO: XP mudado na edição da ficha, sem motivo */
  tipo: 'CONCESSAO' | 'CORRECAO' | 'EDICAO' | 'RENASCIMENTO';
  xp: number;
  totalDepois: number;
  nivelAntes: number;
  nivelDepois: number;
  motivo: string | null;
  autorNome: string;
  criadoEm: string;
  corrigeId: number | null;
  corrigido: boolean;
}

/** Lançamentos do mais novo ao mais velho */
export interface HistoricoXp {
  xp: number;
  nivel: number;
  /** XP que a ficha já tinha antes de existir o histórico */
  xpSemRegistro: number;
  lancamentos: XpLancamento[];
}

export interface CorrecaoXpDto {
  xp: number;
  motivo: string;
  corrigeId?: number;
  /** true só calcula o que mudaria */
  simular: boolean;
}

export interface CorrecaoXpResposta {
  xp: number;
  nivelAntes: number;
  nivelDepois: number;
  avisos: string[];
  lancamento: XpLancamento | null;
}

/** PUT /fichas/{id}/renascimentos/anteriores */
export interface AnterioresDto {
  renascimentos: number;
  ascensoes: number;
  /** Os três: nulo usa o da tabela */
  nivelDosCiclos: number | null;
  pontosAptidao: number | null;
  pontosVantagem: number | null;
  /** Só os que mudaram */
  atributos?: { atributoConfigId: number; base: number; nivel: number; outros: number }[];
  bonus?: { bonusConfigId: number; outros: number }[];
  simular?: boolean;
}

export interface AnterioresResposta {
  pontosAptidaoCalculados: number;
  pontosVantagemCalculados: number;
  pontosAtributoLivres: number;
  pontosAptidaoLivres: number;
  pontosVantagemLivres: number;
  vidaTotal: number;
  essenciaTotal: number | null;
  ameacaTotal: number | null;
  avisos: string[];
  pontosAptidaoDigitados?: number | null;
  pontosVantagemDigitados?: number | null;
}
