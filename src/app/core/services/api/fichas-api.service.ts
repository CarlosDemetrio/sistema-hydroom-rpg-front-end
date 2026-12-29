import { KitInicial, SalvarKitDto } from '@core/models/kit-inicial.model';
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, throwError, timeout } from 'rxjs';
import {
  Ficha,
  FichaResumo,
  FichaEstadoCombate,
  DuplicarFichaResponse,
  AtualizarAtributoDto,
  AtualizarAptidaoDto,
  FichaAtributoResponse,
  FichaAptidaoResponse,
  FichaVantagemResponse,
  ComprarVantagemDto,
  AtualizarVidaDto,
  FichaPreview,
  FichaPreviewDto,
  FichaStatus,
  VantagemDisponivel,
  FichaAjuste,
  FichaAjusteDto,
  HistoricoXp,
  CorrecaoXpDto,
  CorrecaoXpResposta,
  AtoDeRenascimento,
  RenascerDto,
  RenascimentoPrevia,
  AnterioresDto,
  AnterioresResposta,
  comSaldoReal,
} from '@core/models/ficha.model';
import {
  CreateFichaDto,
  NpcCreateDto,
  UpdateFichaDto,
  DuplicarFichaDto,
  CriarCompanheiroDto,
} from '@core/models/dtos/ficha.dto';
import { Anotacao, CriarAnotacaoDto, AtualizarAnotacaoDto, BuscaDeAnotacoes, TipoDaBusca } from '@core/models/anotacao.model';
import { AnotacaoPasta, CriarPastaDto, AtualizarPastaDto } from '@core/models/anotacao-pasta.model';
import { FichaImagem, UploadImagemDto, AtualizarImagemDto } from '@core/models/ficha-imagem.model';
import { Aparencia, AparenciaResposta } from '@core/models/aparencia.model';
import { CriarTituloDto, FichaTitulo, TipoTitulo } from '@core/models/ficha-titulo.model';
import { environment } from '@env/environment';
import { AplicarCondicaoDto, AvancoRodada, FichaCondicao, ResultadoCondicaoEmLote } from '@core/models/condicao.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

export interface FichaFilters {
  nome?: string;
  classeId?: number;
  racaId?: number;
  nivel?: number;
}

/**
 * API Service para Fichas de personagem.
 *
 * Endpoints do backend:
 * - GET    /api/v1/jogos/{jogoId}/fichas            — listar fichas do jogo
 * - GET    /api/v1/jogos/{jogoId}/fichas/minhas     — minhas fichas no jogo
 * - POST   /api/v1/jogos/{jogoId}/fichas            — criar ficha no jogo
 * - GET    /api/v1/jogos/{jogoId}/npcs              — listar NPCs do jogo (MESTRE)
 * - POST   /api/v1/jogos/{jogoId}/npcs              — criar NPC (MESTRE)
 * - GET    /api/v1/fichas/{id}                      — buscar ficha por ID
 * - GET    /api/v1/fichas/{id}/resumo               — resumo calculado da ficha
 * - PUT    /api/v1/fichas/{id}                      — atualizar ficha
 * - DELETE /api/v1/fichas/{id}                      — deletar ficha (MESTRE)
 * - POST   /api/v1/fichas/{id}/duplicar             — duplicar ficha
 * - POST   /api/v1/fichas/{id}/preview              — preview de cálculos sem persistir
 * - GET    /api/v1/fichas/{id}/vantagens            — listar vantagens da ficha
 * - POST   /api/v1/fichas/{id}/vantagens            — comprar vantagem
 * - PUT    /api/v1/fichas/{id}/vantagens/{vid}      — aumentar nível de vantagem
 * - PUT    /api/v1/fichas/{id}/atributos            — atualizar atributos em lote
 * - PUT    /api/v1/fichas/{id}/aptidoes             — atualizar aptidões em lote
 * - GET    /api/v1/fichas/{fichaId}/anotacoes       — listar anotações da ficha
 * - POST   /api/v1/fichas/{fichaId}/anotacoes       — criar anotação na ficha
 * - DELETE /api/v1/fichas/{fichaId}/anotacoes/{id}  — deletar anotação
 */
@Injectable({ providedIn: 'root' })
export class FichasApiService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  /** PUT /api/v1/fichas/{id}/renascimentos (só MESTRE). O erro é de quem chama. */
  anotarRenascimentos(
    fichaId: number,
    dto: { renascimentos: number; ascensoes: number; passarPorCima?: boolean },
  ): Observable<FichaResumo> {
    return this.http.put<FichaResumo>(`${this.baseUrl}/fichas/${fichaId}/renascimentos`, dto, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  /** Do mais novo ao mais velho. O erro é de quem chama. */
  renascimentos(fichaId: number): Observable<AtoDeRenascimento[]> {
    return this.http.get<AtoDeRenascimento[]>(`${this.baseUrl}/fichas/${fichaId}/renascimentos`, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  renascimentosAnteriores(fichaId: number, dto: AnterioresDto): Observable<AnterioresResposta> {
    return this.http.put<AnterioresResposta>(`${this.baseUrl}/fichas/${fichaId}/renascimentos/anteriores`, dto, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  renascer(fichaId: number, dto: RenascerDto): Observable<RenascimentoPrevia> {
    return this.http.post<RenascimentoPrevia>(`${this.baseUrl}/fichas/${fichaId}/renascimentos`, dto, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  desfazerRenascimento(fichaId: number, atoId: number, simular: boolean): Observable<RenascimentoPrevia> {
    return this.http.post<RenascimentoPrevia>(
      `${this.baseUrl}/fichas/${fichaId}/renascimentos/${atoId}/desfazer`,
      { simular },
      { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) },
    );
  }

  /** GET /api/v1/fichas/{id} sem aviso na tela: só para saber se o acesso continua */
  sondarFicha(id: number): Observable<Ficha> {
    return this.http.get<Ficha>(`${this.baseUrl}/fichas/${id}`, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  /**
   * GET /api/v1/jogos/{jogoId}/fichas
   * Mestre vê todas; Jogador vê apenas as suas. Suporta filtros opcionais.
   */
  listFichas(jogoId: number, filtros?: FichaFilters): Observable<Ficha[]> {
    let params = new HttpParams();
    if (filtros?.nome) {
      params = params.set('nome', filtros.nome);
    }
    if (filtros?.classeId != null) {
      params = params.set('classeId', filtros.classeId.toString());
    }
    if (filtros?.racaId != null) {
      params = params.set('racaId', filtros.racaId.toString());
    }
    if (filtros?.nivel != null) {
      params = params.set('nivel', filtros.nivel.toString());
    }
    return this.http.get<Ficha[]>(`${this.baseUrl}/jogos/${jogoId}/fichas`, { params });
  }

  /**
   * GET /api/v1/jogos/{jogoId}/fichas/minhas
   * Retorna apenas as fichas do usuário atual no jogo.
   */
  listMinhasFichas(jogoId: number): Observable<Ficha[]> {
    return this.http.get<Ficha[]>(`${this.baseUrl}/jogos/${jogoId}/fichas/minhas`);
  }

  /**
   * GET /api/v1/jogos/{jogoId}/npcs
   * Lista NPCs do jogo (apenas MESTRE).
   */
  listNpcs(jogoId: number): Observable<Ficha[]> {
    return this.http.get<Ficha[]>(`${this.baseUrl}/jogos/${jogoId}/npcs`);
  }

  /**
   * GET /api/v1/jogos/{jogoId}/companheiros, com mortos e abandonados.
   * Servidor antigo não tem a rota (404): é o mesmo que não haver nenhum.
   */
  listCompanheiros(jogoId: number, donoId?: number): Observable<Ficha[]> {
    return this.http
      .get<Ficha[]>(`${this.baseUrl}/jogos/${jogoId}/companheiros`, {
        params: donoId === undefined ? {} : { donoId },
        context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
      })
      .pipe(catchError((erro: { status?: number }) => (erro.status === 404 ? of([]) : throwError(() => erro))));
  }

  /**
   * PUT /api/v1/fichas/{id}/tags
   * Troca as tags de um NPC (apenas MESTRE). Lista vazia limpa.
   */
  atualizarTags(fichaId: number, tags: string[], context?: HttpContext): Observable<Ficha> {
    return this.http.put<Ficha>(`${this.baseUrl}/fichas/${fichaId}/tags`, { tags }, { context });
  }

  /**
   * GET /api/v1/fichas/{id}
   * Busca ficha por ID.
   */
  getFicha(id: number, context?: HttpContext): Observable<Ficha> {
    return this.http.get<Ficha>(`${this.baseUrl}/fichas/${id}`, { context });
  }

  /**
   * GET /api/v1/fichas/{id}/resumo
   * Resumo calculado da ficha: atributos, bônus, vida, essência, ameaça.
   */
  getFichaResumo(id: number, context?: HttpContext): Observable<FichaResumo> {
    return this.http.get<FichaResumo>(`${this.baseUrl}/fichas/${id}/resumo`, { context }).pipe(map(comSaldoReal));
  }

  /**
   * POST /api/v1/jogos/{jogoId}/fichas
   * Cria uma nova ficha no jogo.
   */
  createFicha(jogoId: number, dto: CreateFichaDto): Observable<Ficha> {
    return this.http.post<Ficha>(`${this.baseUrl}/jogos/${jogoId}/fichas`, dto);
  }

  /**
   * PUT /api/v1/fichas/{id}
   * Atualiza uma ficha. Mestre pode editar qualquer ficha; Jogador só as próprias.
   */
  updateFicha(id: number, dto: UpdateFichaDto, context?: HttpContext): Observable<Ficha> {
    return this.http.put<Ficha>(`${this.baseUrl}/fichas/${id}`, dto, { context });
  }

  /** POST /api/v1/fichas/{donoId}/companheiros (só o Mestre): já nasce pronto, sem assistente */
  criarCompanheiro(donoId: number, dto: CriarCompanheiroDto, context?: HttpContext): Observable<Ficha> {
    return this.http.post<Ficha>(`${this.baseUrl}/fichas/${donoId}/companheiros`, dto, { context });
  }

  /**
   * DELETE /api/v1/fichas/{id}
   * Soft delete da ficha (apenas MESTRE).
   */
  deleteFicha(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/fichas/${id}`);
  }

  /**
   * PUT /api/v1/fichas/{id}/completar
   * Finaliza a criacao da ficha (saindo do estado rascunho).
   * Chamado ao concluir o wizard (Passo 6 — Revisao).
   */
  completar(fichaId: number, context?: HttpContext): Observable<Ficha> {
    return this.http.put<Ficha>(`${this.baseUrl}/fichas/${fichaId}/completar`, {}, { context });
  }

  /**
   * PUT /api/v1/fichas/{id}/status
   * Marca a ficha como ativa, morta ou abandonada (Mestre only). Morta e abandonada não voltam.
   */
  atualizarStatus(fichaId: number, status: Exclude<FichaStatus, 'RASCUNHO'>): Observable<Ficha> {
    return this.http.put<Ficha>(`${this.baseUrl}/fichas/${fichaId}/status`, { status });
  }

  /**
   * POST /api/v1/fichas/{id}/preview
   * Recalcula sem salvar. `{}` devolve o retrato atual da ficha.
   */
  previewFicha(id: number, dto: FichaPreviewDto): Observable<FichaPreview> {
    return this.http.post<FichaPreview>(`${this.baseUrl}/fichas/${id}/preview`, dto);
  }

  /**
   * GET /api/v1/fichas/{id}/vantagens
   * Lista vantagens da ficha.
   */
  listVantagens(id: number): Observable<FichaVantagemResponse[]> {
    return this.http.get<FichaVantagemResponse[]>(`${this.baseUrl}/fichas/${id}/vantagens`);
  }

  /**
   * GET /api/v1/fichas/{id}/vantagens/disponiveis
   * O que a ficha pode comprar ou subir, com o custo e o motivo quando não pode.
   */
  listarVantagensDisponiveis(fichaId: number): Observable<VantagemDisponivel[]> {
    return this.http.get<VantagemDisponivel[]>(`${this.baseUrl}/fichas/${fichaId}/vantagens/disponiveis`);
  }

  /**
   * POST /api/v1/fichas/{id}/vantagens
   * Compra uma vantagem para a ficha.
   */
  comprarVantagem(id: number, dto: ComprarVantagemDto): Observable<FichaVantagemResponse> {
    return this.http.post<FichaVantagemResponse>(`${this.baseUrl}/fichas/${id}/vantagens`, dto);
  }

  /**
   * PUT /api/v1/fichas/{id}/vantagens/{vid}
   * Aumenta o nível de uma vantagem da ficha.
   */
  aumentarNivelVantagem(id: number, vid: number): Observable<FichaVantagemResponse> {
    return this.http.put<FichaVantagemResponse>(`${this.baseUrl}/fichas/${id}/vantagens/${vid}`, {});
  }

  /**
   * PUT /api/v1/fichas/{id}/xp
   * Concede XP a uma ficha (Mestre only).
   * A quantidade informada é somada ao XP atual pelo backend.
   */
  concederXp(fichaId: number, quantidade: number, motivo?: string, context?: HttpContext): Observable<FichaResumo> {
    const texto = motivo?.trim();
    return this.http.put<FichaResumo>(`${this.baseUrl}/fichas/${fichaId}/xp`,
      { xp: quantidade, ...(texto && { motivo: texto }) }, { context });
  }

  /** Mestre ou dono da ficha; NPC só Mestre. */
  historicoXp(fichaId: number): Observable<HistoricoXp> {
    return this.http.get<HistoricoXp>(`${this.baseUrl}/fichas/${fichaId}/xp`);
  }

  /** Lança uma correção (Mestre). Com `simular`, nada é gravado. */
  corrigirXp(fichaId: number, correcao: CorrecaoXpDto): Observable<CorrecaoXpResposta> {
    return this.http.post<CorrecaoXpResposta>(`${this.baseUrl}/fichas/${fichaId}/xp/correcoes`, correcao);
  }

  /**
   * POST /api/v1/fichas/{id}/vantagens/insolitus/{vantagemConfigId}
   * Concede um Insolitus a uma ficha (Mestre only). Sem custo de pontos.
   */
  concederInsolitus(fichaId: number, vantagemConfigId: number): Observable<FichaVantagemResponse> {
    return this.http.post<FichaVantagemResponse>(
      `${this.baseUrl}/fichas/${fichaId}/vantagens/insolitus/${vantagemConfigId}`,
      {}
    );
  }

  /**
   * DELETE /api/v1/fichas/{fichaId}/vantagens/{fichaVantagemId}
   * Tira uma vantagem da ficha. O Mestre tira qualquer uma (inclusive Insólitus);
   * o dono, a que comprou, enquanto a ficha é rascunho.
   */
  revogarVantagem(fichaId: number, fichaVantagemId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/fichas/${fichaId}/vantagens/${fichaVantagemId}`
    );
  }

  /** POST /api/v1/fichas/{id}/vantagens/{vid}/baixar — tira um nível e devolve o custo dele. */
  baixarNivelVantagem(id: number, vid: number): Observable<FichaVantagemResponse> {
    return this.http.post<FichaVantagemResponse>(`${this.baseUrl}/fichas/${id}/vantagens/${vid}/baixar`, {});
  }

  /** POST /api/v1/fichas/{id}/reabrir-criacao — a ficha ativa volta a rascunho (Mestre). */
  reabrirCriacao(id: number): Observable<Ficha> {
    return this.http.post<Ficha>(`${this.baseUrl}/fichas/${id}/reabrir-criacao`, {});
  }

  // ==================== TÍTULOS ====================

  getTitulos(fichaId: number): Observable<FichaTitulo[]> {
    return this.http.get<FichaTitulo[]>(`${this.baseUrl}/fichas/${fichaId}/titulos`);
  }

  /** Título criado na hora, sem efeito (Mestre). Os do jogo vão por comprarVantagem. */
  criarTitulo(fichaId: number, dto: CriarTituloDto): Observable<FichaTitulo> {
    return this.http.post<FichaTitulo>(`${this.baseUrl}/fichas/${fichaId}/titulos`, dto);
  }

  removerTitulo(fichaId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/fichas/${fichaId}/titulos/${id}`);
  }

  /** Sem escolha, nenhum aparece junto do nome. */
  exibirTitulo(fichaId: number, escolha: { tipo: TipoTitulo; id: number } | null): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/fichas/${fichaId}/titulos/exibido`, escolha ?? {});
  }

  // ==================== ATRIBUTOS DIRETOS ====================

  /**
   * GET /api/v1/fichas/{id}/atributos
   * Lista atributos da ficha com valores base, nível, outros e total calculado.
   */
  getAtributos(fichaId: number): Observable<FichaAtributoResponse[]> {
    return this.http.get<FichaAtributoResponse[]>(`${this.baseUrl}/fichas/${fichaId}/atributos`);
  }

  /**
   * PUT /api/v1/fichas/{id}/atributos
   * Atualiza atributos da ficha em lote.
   * Mestre pode editar qualquer ficha; Jogador só as próprias.
   * Valida que base não excede o limitador do nível.
   */
  atualizarAtributos(fichaId: number, dto: AtualizarAtributoDto[], context?: HttpContext): Observable<FichaAtributoResponse[]> {
    return this.http.put<FichaAtributoResponse[]>(`${this.baseUrl}/fichas/${fichaId}/atributos`, dto, { context });
  }

  // ==================== APTIDOES DIRETAS ====================

  /**
   * GET /api/v1/fichas/{id}/aptidoes
   * Lista aptidões da ficha com valores base, sorte, classe e total calculado.
   */
  getAptidoes(fichaId: number): Observable<FichaAptidaoResponse[]> {
    return this.http.get<FichaAptidaoResponse[]>(`${this.baseUrl}/fichas/${fichaId}/aptidoes`);
  }

  /**
   * PUT /api/v1/fichas/{id}/aptidoes
   * Atualiza aptidões da ficha em lote.
   * Mestre pode editar qualquer ficha; Jogador só as próprias.
   */
  atualizarAptidoes(fichaId: number, dto: AtualizarAptidaoDto[], context?: HttpContext): Observable<FichaAptidaoResponse[]> {
    return this.http.put<FichaAptidaoResponse[]>(`${this.baseUrl}/fichas/${fichaId}/aptidoes`, dto, { context });
  }

  /** Nulo tira o número. O erro fica com quem chamou */
  definirNumeroSorte(fichaId: number, numero: number | null): Observable<FichaResumo> {
    return this.http.put<FichaResumo>(`${this.baseUrl}/fichas/${fichaId}/numero-sorte`, { numero }, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  // ==================== AJUSTES DO MESTRE ====================

  listarAjustes(fichaId: number, context?: HttpContext): Observable<FichaAjuste[]> {
    return this.http.get<FichaAjuste[]>(`${this.baseUrl}/fichas/${fichaId}/ajustes`, { context });
  }

  criarAjuste(fichaId: number, dto: FichaAjusteDto, context?: HttpContext): Observable<FichaAjuste> {
    return this.http.post<FichaAjuste>(`${this.baseUrl}/fichas/${fichaId}/ajustes`, dto, { context });
  }

  atualizarAjuste(fichaId: number, id: number, dto: FichaAjusteDto, context?: HttpContext): Observable<FichaAjuste> {
    return this.http.put<FichaAjuste>(`${this.baseUrl}/fichas/${fichaId}/ajustes/${id}`, dto, { context });
  }

  removerAjuste(fichaId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/fichas/${fichaId}/ajustes/${id}`);
  }

  // ==================== VIDA E PROSPECÇÃO ====================

  /**
   * PUT /api/v1/fichas/{id}/vida
   * Atualiza estado de combate. A resposta traz os valores finais.
   */
  atualizarVida(fichaId: number, dto: AtualizarVidaDto): Observable<FichaResumo> {
    return this.http.put<FichaResumo>(`${this.baseUrl}/fichas/${fichaId}/vida`, dto);
  }

  /**
   * PUT /api/v1/fichas/{id}/prospeccao
   * Atualiza prospecção da ficha.
   */
  atualizarProspeccao(fichaId: number, dto: { dadoProspeccaoConfigId: number; quantidade: number }): Observable<FichaResumo> {
    return this.http.put<FichaResumo>(`${this.baseUrl}/fichas/${fichaId}/prospeccao`, dto);
  }

  // ==================== NPC DEDICADO ====================

  /**
   * POST /api/v1/jogos/{jogoId}/npcs
   * Cria um NPC no jogo (apenas MESTRE).
   * Endpoint dedicado, distinto do POST /fichas com isNpc=true.
   */
  criarNpc(jogoId: number, dto: NpcCreateDto, context?: HttpContext): Observable<Ficha> {
    return this.http.post<Ficha>(`${this.baseUrl}/jogos/${jogoId}/npcs`, dto, { context });
  }

  // ==================== DUPLICAR FICHA ====================

  /**
   * POST /api/v1/fichas/{id}/duplicar
   * Duplica uma ficha com novo nome.
   * Mestre pode duplicar qualquer ficha; Jogador só as próprias.
   */
  duplicarFicha(fichaId: number, dto: DuplicarFichaDto): Observable<DuplicarFichaResponse> {
    return this.http.post<DuplicarFichaResponse>(`${this.baseUrl}/fichas/${fichaId}/duplicar`, dto);
  }

  // ==================== ESTADO DE COMBATE ====================

  /**
   * GET /api/v1/fichas/{id}/estado-combate
   * Retorna o estado atual de combate da ficha: vida, essência e dano por membro.
   * Autorizado para MESTRE ou JOGADOR (própria ficha).
   */
  getEstadoCombate(fichaId: number): Observable<FichaEstadoCombate> {
    return this.http.get<FichaEstadoCombate>(`${this.baseUrl}/fichas/${fichaId}/estado-combate`);
  }

  /**
   * POST /api/v1/fichas/{id}/resetar-estado
   * Reseta o estado de combate da ficha (apenas MESTRE):
   * vidaAtual → vidaTotal, essenciaAtual → essenciaTotal, danoRecebido de todos os membros → 0.
   * NÃO reseta: prospecção, atributos, aptidões, vantagens, XP, nível.
   */
  resetarEstado(fichaId: number): Observable<FichaResumo> {
    return this.http.post<FichaResumo>(`${this.baseUrl}/fichas/${fichaId}/resetar-estado`, {});
  }

  // ==================== ANOTACOES ====================

  /** Só o Mestre. O erro é mostrado na própria tela */
  buscarAnotacoes(jogoId: number, texto: string, tipo: TipoDaBusca): Observable<BuscaDeAnotacoes> {
    return this.http.get<BuscaDeAnotacoes>(`${this.baseUrl}/jogos/${jogoId}/anotacoes/busca`, {
      params: { texto, tipo },
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    });
  }

  /**
   * GET /api/v1/fichas/{fichaId}/anotacoes
   * Mestre vê todas as anotações. Jogador vê apenas as próprias e as do Mestre visíveis.
   */
  getAnotacoes(fichaId: number): Observable<Anotacao[]> {
    return this.http.get<Anotacao[]>(`${this.baseUrl}/fichas/${fichaId}/anotacoes`);
  }

  /**
   * POST /api/v1/fichas/{fichaId}/anotacoes
   * Cria uma nova anotação. Jogadores só podem criar anotações do tipo JOGADOR.
   */
  criarAnotacao(fichaId: number, dto: CriarAnotacaoDto): Observable<Anotacao> {
    return this.http.post<Anotacao>(`${this.baseUrl}/fichas/${fichaId}/anotacoes`, dto);
  }

  /**
   * PUT /api/v1/fichas/{fichaId}/anotacoes/{id}
   * Atualiza uma anotação. Mestre pode editar qualquer; Jogador só as próprias.
   * tipoAnotacao é imutável — não incluído no payload.
   */
  atualizarAnotacao(fichaId: number, anotacaoId: number, dto: CriarAnotacaoDto): Observable<Anotacao> {
    return this.http.put<Anotacao>(`${this.baseUrl}/fichas/${fichaId}/anotacoes/${anotacaoId}`, dto);
  }

  /**
   * PUT /api/v1/fichas/{fichaId}/anotacoes/{id}
   * Edita anotação com DTO parcial tipado (AtualizarAnotacaoDto).
   * Usa o mesmo endpoint mas com payload mais restrito e tipado.
   */
  editarAnotacao(fichaId: number, anotacaoId: number, dto: AtualizarAnotacaoDto): Observable<Anotacao> {
    return this.http.put<Anotacao>(`${this.baseUrl}/fichas/${fichaId}/anotacoes/${anotacaoId}`, dto);
  }

  /**
   * GET /api/v1/fichas/{fichaId}/anotacoes?pastaPaiId=X
   * Lista anotações com filtro opcional por pasta.
   * pastaPaiId undefined = sem filtro (retorna todas).
   */
  listarAnotacoes(fichaId: number, pastaPaiId?: number): Observable<Anotacao[]> {
    let params = new HttpParams();
    if (pastaPaiId != null) {
      params = params.set('pastaPaiId', pastaPaiId.toString());
    }
    return this.http.get<Anotacao[]>(`${this.baseUrl}/fichas/${fichaId}/anotacoes`, { params });
  }

  /**
   * DELETE /api/v1/fichas/{fichaId}/anotacoes/{id}
   * Mestre pode deletar qualquer anotação. Jogador só pode deletar as próprias.
   */
  deletarAnotacao(fichaId: number, anotacaoId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/fichas/${fichaId}/anotacoes/${anotacaoId}`);
  }

  // ==================== PASTAS DE ANOTAÇÃO ====================

  /**
   * GET /api/v1/fichas/{fichaId}/anotacao-pastas
   * Lista pastas da ficha em estrutura de árvore.
   */
  listarPastas(fichaId: number): Observable<AnotacaoPasta[]> {
    return this.http.get<AnotacaoPasta[]>(`${this.baseUrl}/fichas/${fichaId}/anotacao-pastas`);
  }

  /**
   * POST /api/v1/fichas/{fichaId}/anotacao-pastas
   * Cria uma nova pasta. pastaPaiId opcional — null/ausente = pasta raiz.
   */
  criarPasta(fichaId: number, dto: CriarPastaDto): Observable<AnotacaoPasta> {
    return this.http.post<AnotacaoPasta>(`${this.baseUrl}/fichas/${fichaId}/anotacao-pastas`, dto);
  }

  /**
   * PUT /api/v1/fichas/{fichaId}/anotacao-pastas/{pastaId}
   * Atualiza nome ou ordem de uma pasta.
   */
  atualizarPasta(fichaId: number, pastaId: number, dto: AtualizarPastaDto): Observable<AnotacaoPasta> {
    return this.http.put<AnotacaoPasta>(
      `${this.baseUrl}/fichas/${fichaId}/anotacao-pastas/${pastaId}`,
      dto
    );
  }

  /**
   * DELETE /api/v1/fichas/{fichaId}/anotacao-pastas/{pastaId}
   * Remove a pasta. Comportamento no backend: move anotações órfãs para raiz.
   */
  deletarPasta(fichaId: number, pastaId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/fichas/${fichaId}/anotacao-pastas/${pastaId}`
    );
  }

  // ==================== GALERIA DE IMAGENS ====================

  /**
   * GET /api/v1/fichas/{fichaId}/imagens
   * Lista todas as imagens da ficha (avatar + galeria).
   */
  getImagens(fichaId: number): Observable<FichaImagem[]> {
    return this.http.get<FichaImagem[]>(`${this.baseUrl}/fichas/${fichaId}/imagens`);
  }

  /**
   * POST /api/v1/fichas/{fichaId}/imagens
   * Faz upload de nova imagem via multipart/form-data.
   * O backend guarda o arquivo e a miniatura e retorna url e urlMiniatura.
   * NAO setar Content-Type manualmente — Angular define automaticamente com boundary correto.
   */
  adicionarImagem(fichaId: number, dto: UploadImagemDto): Observable<FichaImagem> {
    const formData = new FormData();
    formData.append('arquivo', dto.arquivo);
    if (dto.miniatura) {
      formData.append('miniatura', dto.miniatura);
    }
    formData.append('tipoImagem', dto.tipoImagem);
    if (dto.titulo) {
      formData.append('titulo', dto.titulo);
    }
    if (dto.soDoMestre) {
      formData.append('soDoMestre', 'true');
    }
    return this.http.post<FichaImagem>(`${this.baseUrl}/fichas/${fichaId}/imagens`, formData);
  }

  /**
   * PUT /api/v1/fichas/{fichaId}/imagens/{imagemId}
   * Edita apenas metadados da imagem (titulo, ordem).
   * Nao permite trocar o arquivo — para isso: deletar e fazer novo upload.
   */
  atualizarImagem(fichaId: number, imagemId: number, dto: AtualizarImagemDto): Observable<FichaImagem> {
    return this.http.put<FichaImagem>(
      `${this.baseUrl}/fichas/${fichaId}/imagens/${imagemId}`,
      dto
    );
  }

  /**
   * DELETE /api/v1/fichas/{fichaId}/imagens/{imagemId}
   * Remove a imagem da ficha e os arquivos dela.
   */
  deletarImagem(fichaId: number, imagemId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/fichas/${fichaId}/imagens/${imagemId}`
    );
  }

  /** GET /api/v1/fichas/{id}/aparencia */
  getAparencia(fichaId: number): Observable<AparenciaResposta> {
    return this.http.get<AparenciaResposta>(`${this.baseUrl}/fichas/${fichaId}/aparencia`);
  }

  /** PUT /api/v1/fichas/{id}/aparencia: o estado inteiro (nulo limpa) */
  salvarAparencia(fichaId: number, dto: Aparencia): Observable<AparenciaResposta> {
    return this.http.put<AparenciaResposta>(`${this.baseUrl}/fichas/${fichaId}/aparencia`, dto);
  }

  /** GET /api/v1/fichas/{id}/kit-inicial */
  getKitInicial(fichaId: number): Observable<KitInicial> {
    return this.http.get<KitInicial>(`${this.baseUrl}/fichas/${fichaId}/kit-inicial`);
  }

  /** PUT /api/v1/fichas/{id}/kit-inicial: o estado inteiro (ausente mantém) */
  salvarKitInicial(fichaId: number, dto: SalvarKitDto): Observable<KitInicial> {
    return this.http.put<KitInicial>(`${this.baseUrl}/fichas/${fichaId}/kit-inicial`, dto);
  }

  // ===== Condições temporárias =====
  // Sem o aviso global: a tela mostra o motivo onde a pessoa tocou e nada se repete sozinho

  /** PUT /api/v1/fichas/{id}/aptidoes/{aptidaoConfigId}/favorita — até 4 por ficha */
  favoritarAptidao(fichaId: number, aptidaoConfigId: number, favorita: boolean): Observable<void> {
    return this.http.put<void>(
      `${this.baseUrl}/fichas/${fichaId}/aptidoes/${aptidaoConfigId}/favorita`, { favorita }, semAvisoGlobal());
  }

  aplicarCondicao(fichaId: number, dto: AplicarCondicaoDto): Observable<FichaCondicao> {
    return this.http.post<FichaCondicao>(`${this.baseUrl}/fichas/${fichaId}/condicoes`, dto, semAvisoGlobal())
      .pipe(timeout(LIMITE_DA_CONDICAO));
  }

  retirarCondicao(fichaId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/fichas/${fichaId}/condicoes/${id}`, semAvisoGlobal())
      .pipe(timeout(LIMITE_DA_CONDICAO));
  }

  aplicarCondicaoEmLote(
    jogoId: number,
    dto: AplicarCondicaoDto & { fichaIds: number[] },
  ): Observable<ResultadoCondicaoEmLote[]> {
    return this.http.post<ResultadoCondicaoEmLote[]>(
      `${this.baseUrl}/jogos/${jogoId}/condicoes/aplicar`, dto, semAvisoGlobal())
      .pipe(timeout(LIMITE_DA_CONDICAO));
  }

  /** O mesmo `acaoId` avança uma vez só: reenviar é seguro */
  avancarRodada(jogoId: number, dto: { acaoId: string; fichaIds: number[] }): Observable<AvancoRodada[]> {
    return this.http.post<AvancoRodada[]>(
      `${this.baseUrl}/jogos/${jogoId}/condicoes/avancar-rodada`, dto, semAvisoGlobal())
      .pipe(timeout(LIMITE_DA_CONDICAO));
  }
}

/** Rede presa não pode deixar o diálogo sem fechar; o mesmo prazo da fila da Sessão */
const LIMITE_DA_CONDICAO = 15_000;

const semAvisoGlobal = () => ({ context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) });
