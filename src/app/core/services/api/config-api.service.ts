import { KitsLidosService } from '@core/services/regras/kits-lidos.service';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AtualizacaoDeItens, ItemDoPadrao, ItensAtualizadosResultado, ItensDoPadraoResultado } from '@core/models/item-config.model';
import { CreateKitDto, KitConfig, UpdateKitDto } from '@core/models/kit-config.model';
import { CompanheiroModeloConfig, CreateCompanheiroModeloDto, UpdateCompanheiroModeloDto } from '@core/models/companheiro-modelo-config.model';
import { CreateNpcDificuldadeDto, NpcDificuldadeConfig, UpdateNpcDificuldadeDto } from '@core/models/npc-dificuldade-config.model';
import { ClassePontosConfig, ClassePontosConfigRequest } from '@core/models/classe-pontos-config.model';
import { ClasseVantagemPreDefinida, ClasseVantagemPreDefinidaRequest } from '@core/models/classe-vantagem-predefinida.model';
import { BadalarConfig } from '@core/models/badalar-config.model';
import { CondicaoConfig } from '@core/models/condicao.model';
import { HabilidadeConfig, CreateHabilidadeConfigDto, HabilidadesProntas, UpdateHabilidadeConfigDto } from '@core/models/habilidade-config.model';
import { Injectable, Injector, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable, defer, map, tap } from 'rxjs';
import { DadosRegras, RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { RaridadeItemConfig, CreateRaridadeItemDto, UpdateRaridadeItemDto } from '@core/models/raridade-item-config.model';
import { TipoItemConfig, CreateTipoItemDto, UpdateTipoItemDto } from '@core/models/tipo-item-config.model';
import {
  ItemConfigResumo,
  ItemConfigResponse,
  CreateItemConfigDto,
  UpdateItemConfigDto,
  ItemEfeitoResponse,
  ItemEfeitoRequest,
  ItemRequisitoResponse,
  ItemRequisitoRequest,
  PageResponse,
} from '@core/models/item-config.model';
import { CategoriaItem } from '@core/models/tipo-item-config.model';
import { CreateMoedaDto, DinheiroInicial, DinheiroInicialItem, MoedaConfig, UpdateMoedaDto } from '@core/models/moeda-config.model';
import { ClasseEquipamentoInicial, CreateClasseEquipamentoInicialDto, DonoDoKit } from '@core/models/classe-equipamento-inicial.model';
import { AtributoConfig, CreateAtributoDto, UpdateAtributoDto } from '@core/models/atributo-config.model';
import { AptidaoConfig, CreateAptidaoDto, UpdateAptidaoDto } from '@core/models/aptidao-config.model';
import { TipoAptidao } from '@core/models/tipo-aptidao.model';
import { VantagemConfig, VantagemPreRequisito, AddPreRequisitoDto, CreateVantagemDto, UpdateVantagemDto } from '@core/models/vantagem-config.model';
import { VantagemEfeito, CriarVantagemEfeitoDto } from '@core/models/vantagem-efeito.model';
import {
  PontosVantagemConfig,
  CategoriaVantagem,
  ClasseBonusConfig,
  ClasseAptidaoBonus,
  ClassePersonagem,
  Raca,
  RacaBonusAtributo,
  RacaClassePermitida,
  RacaPontosConfig,
  RacaPontosConfigRequest,
  RacaVantagemPreDefinida,
  RacaVantagemPreDefinidaRequest,
  NivelConfig,
  DadoProspeccaoConfig,
  PresencaConfig,
  GeneroConfig,
  IndoleConfig,
  MembroCorpoConfig,
  BonusConfig,
  ReordenarRequest,
} from '@core/models/config.models';
import { RacaAparencia } from '@core/models/aparencia.model';
import { environment } from '@env/environment';

/**
 * API Service para endpoints de configuração do jogo.
 *
 * Padrão de URLs do backend:
 * - A maioria dos endpoints usa: /api/v1/configuracoes/{tipo}?jogoId={jogoId}
 * - CategoriaVantagem usa: /api/jogos/{jogoId}/config/categorias-vantagem  (sem /v1/)
 *
 * Operações CRUD completas por tipo + reordenação batch (/reordenar).
 * Apenas MESTRE pode criar/editar/deletar. MESTRE e JOGADOR podem listar.
 */
import { CadastroComImagem, ImagemCadastro } from '@core/models/imagem-cadastro.model';

@Injectable({ providedIn: 'root' })
export class ConfigApiService {
  private http = inject(HttpClient);
  private configUrl = `${environment.apiUrl}/configuracoes`;
  /** Rotas `${this.jogosUrl}/...` não têm `/v1`, mas em produção a API fica em outro host */
  private jogosUrl = `${environment.apiUrl.replace(/\/v1$/, '')}/jogos`;

  // ===== Imagem de raça e de item =====

  /** POST /api/v1/configuracoes/{racas|itens}/{id}/imagem. O Content-Type fica com o navegador */
  enviarImagem(
    cadastro: CadastroComImagem,
    id: number,
    imagem: { arquivo: File; miniatura?: File },
    context?: HttpContext,
  ): Observable<ImagemCadastro> {
    const formData = new FormData();
    formData.append('arquivo', imagem.arquivo);
    if (imagem.miniatura) formData.append('miniatura', imagem.miniatura);
    return this.http.post<ImagemCadastro>(`${this.configUrl}/${cadastro}/${id}/imagem`, formData, { context });
  }

  tirarImagem(cadastro: CadastroComImagem, id: number, context?: HttpContext): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/${cadastro}/${id}/imagem`, { context });
  }

  private readonly store = inject(ConfigStore);
  private readonly injector = inject(Injector);
  private readonly kitsLidos = inject(KitsLidosService);

  /**
   * Lista sem filtro do jogo que está no ConfigStore sai do pacote conferido; o resto, da rota.
   * O serviço de regras só é criado quando há jogo carregado.
   */
  private doPacote<T>(
    jogoId: number | null,
    nome: keyof DadosRegras,
    rota: () => Observable<T>,
    escolher?: (dados: DadosRegras) => unknown,
  ): Observable<T> {
    return defer(() => {
      const atual = this.store.jogoId();
      if (atual === null || atual !== (jogoId ?? atual)) return rota();
      return this.injector.get(RegrasJogoService).lista(atual, nome, rota, escolher);
    });
  }

  /** Sub-registro de uma classe ou raça; dono que não está no pacote vai à rota. */
  private doDono<T>(
    donos: 'classes' | 'racas',
    donoId: number,
    nome: keyof DadosRegras,
    rota: () => Observable<T>,
    // Cada chamada sabe o formato da sua lista
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    doDono: (lista: any) => unknown,
  ): Observable<T> {
    return this.doPacote(null, nome, rota, (dados) =>
      dados[donos]?.some((d) => d.id === donoId) && dados[nome] ? doDono(dados[nome]) : null,
    );
  }

  // ===== Atributos =====
  // Base: /api/v1/configuracoes/atributos

  listAtributos(jogoId: number, nome?: string, context?: HttpContext): Observable<AtributoConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<AtributoConfig[]>(`${this.configUrl}/atributos`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'atributos', rota);
  }

  getAtributo(id: number): Observable<AtributoConfig> {
    return this.http.get<AtributoConfig>(`${this.configUrl}/atributos/${id}`);
  }

  createAtributo(dto: CreateAtributoDto): Observable<AtributoConfig> {
    return this.http.post<AtributoConfig>(`${this.configUrl}/atributos`, dto);
  }

  updateAtributo(id: number, dto: UpdateAtributoDto): Observable<AtributoConfig> {
    return this.http.put<AtributoConfig>(`${this.configUrl}/atributos/${id}`, dto);
  }

  deleteAtributo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/atributos/${id}`);
  }

  reordenarAtributos(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/atributos/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Aptidões =====
  // Base: /api/v1/configuracoes/aptidoes

  listAptidoes(jogoId: number, nome?: string, context?: HttpContext): Observable<AptidaoConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<AptidaoConfig[]>(`${this.configUrl}/aptidoes`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'aptidoes', rota);
  }

  getAptidao(id: number): Observable<AptidaoConfig> {
    return this.http.get<AptidaoConfig>(`${this.configUrl}/aptidoes/${id}`);
  }

  createAptidao(dto: CreateAptidaoDto): Observable<AptidaoConfig> {
    return this.http.post<AptidaoConfig>(`${this.configUrl}/aptidoes`, dto);
  }

  updateAptidao(id: number, dto: UpdateAptidaoDto): Observable<AptidaoConfig> {
    return this.http.put<AptidaoConfig>(`${this.configUrl}/aptidoes/${id}`, dto);
  }

  deleteAptidao(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/aptidoes/${id}`);
  }

  reordenarAptidoes(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/aptidoes/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Tipos de Aptidão =====
  // Base: /api/v1/configuracoes/tipos-aptidao

  listTiposAptidao(jogoId: number, context?: HttpContext): Observable<TipoAptidao[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'tiposAptidao', () => this.http.get<TipoAptidao[]>(`${this.configUrl}/tipos-aptidao`, { params, context }));
  }

  getTipoAptidao(id: number): Observable<TipoAptidao> {
    return this.http.get<TipoAptidao>(`${this.configUrl}/tipos-aptidao/${id}`);
  }

  createTipoAptidao(dto: { jogoId: number; nome: string; descricao?: string }): Observable<TipoAptidao> {
    return this.http.post<TipoAptidao>(`${this.configUrl}/tipos-aptidao`, dto);
  }

  updateTipoAptidao(id: number, dto: { nome?: string; descricao?: string }): Observable<TipoAptidao> {
    return this.http.put<TipoAptidao>(`${this.configUrl}/tipos-aptidao/${id}`, dto);
  }

  deleteTipoAptidao(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/tipos-aptidao/${id}`);
  }

  reordenarTiposAptidao(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/tipos-aptidao/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Níveis =====
  // Base: /api/v1/configuracoes/niveis

  listNiveis(jogoId: number, context?: HttpContext): Observable<NivelConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'niveis', () => this.http.get<NivelConfig[]>(`${this.configUrl}/niveis`, { params, context }));
  }

  getNivel(id: number): Observable<NivelConfig> {
    return this.http.get<NivelConfig>(`${this.configUrl}/niveis/${id}`);
  }

  createNivel(dto: {
    jogoId: number;
    nivel: number;
    xpNecessaria: number;
    pontosAtributo: number;
    pontosAptidao: number;
    limitadorAtributo: number;
  }): Observable<NivelConfig> {
    return this.http.post<NivelConfig>(`${this.configUrl}/niveis`, dto);
  }

  updateNivel(id: number, dto: Partial<Omit<NivelConfig, 'id' | 'jogoId' | 'dataCriacao' | 'dataUltimaAtualizacao'>>): Observable<NivelConfig> {
    return this.http.put<NivelConfig>(`${this.configUrl}/niveis/${id}`, dto);
  }

  deleteNivel(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/niveis/${id}`);
  }

  // ===== Classes =====
  // Base: /api/v1/configuracoes/classes

  listClasses(jogoId: number, nome?: string, context?: HttpContext): Observable<ClassePersonagem[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<ClassePersonagem[]>(`${this.configUrl}/classes`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'classes', rota);
  }

  getClasse(id: number): Observable<ClassePersonagem> {
    return this.http.get<ClassePersonagem>(`${this.configUrl}/classes/${id}`);
  }

  createClasse(dto: { jogoId: number; nome: string; descricao?: string }): Observable<ClassePersonagem> {
    return this.http.post<ClassePersonagem>(`${this.configUrl}/classes`, dto);
  }

  updateClasse(id: number, dto: { nome?: string; descricao?: string }): Observable<ClassePersonagem> {
    return this.http.put<ClassePersonagem>(`${this.configUrl}/classes/${id}`, dto);
  }

  deleteClasse(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/classes/${id}`);
  }

  reordenarClasses(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/classes/reordenar?jogoId=${jogoId}`, request);
  }

  // Sub-recursos de Classe
  listClasseBonus(classeId: number): Observable<ClasseBonusConfig[]> {
    return this.http.get<ClasseBonusConfig[]>(`${this.configUrl}/classes/${classeId}/bonus`);
  }

  addClasseBonus(classeId: number, dto: { bonusId: number; valorPorNivel: number }): Observable<ClasseBonusConfig> {
    return this.http.post<ClasseBonusConfig>(`${this.configUrl}/classes/${classeId}/bonus`, dto);
  }

  updateClasseBonus(classeId: number, bonusId: number, valorPorNivel: number): Observable<ClasseBonusConfig> {
    return this.http.put<ClasseBonusConfig>(`${this.configUrl}/classes/${classeId}/bonus/${bonusId}`, { valorPorNivel });
  }

  removeClasseBonus(classeId: number, bonusId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/classes/${classeId}/bonus/${bonusId}`);
  }

  listClasseAptidaoBonus(classeId: number): Observable<ClasseAptidaoBonus[]> {
    return this.http.get<ClasseAptidaoBonus[]>(`${this.configUrl}/classes/${classeId}/aptidao-bonus`);
  }

  addClasseAptidaoBonus(classeId: number, dto: { aptidaoId: number; bonus: number }): Observable<ClasseAptidaoBonus> {
    return this.http.post<ClasseAptidaoBonus>(`${this.configUrl}/classes/${classeId}/aptidao-bonus`, dto);
  }

  updateClasseAptidaoBonus(classeId: number, aptidaoBonusId: number, bonus: number): Observable<ClasseAptidaoBonus> {
    return this.http.put<ClasseAptidaoBonus>(`${this.configUrl}/classes/${classeId}/aptidao-bonus/${aptidaoBonusId}`, { bonus });
  }

  removeClasseAptidaoBonus(classeId: number, aptidaoBonusId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/classes/${classeId}/aptidao-bonus/${aptidaoBonusId}`);
  }

  // Sub-recursos de ClassePontosConfig
  listClassePontosConfig(classeId: number, context?: HttpContext): Observable<ClassePontosConfig[]> {
    return this.doDono('classes', classeId, 'classePontos', () => this.http.get<ClassePontosConfig[]>(`${this.configUrl}/classes/${classeId}/pontos-config`, { context }),
      (lista) => lista.filter((x: { classePersonagemId: number }) => x.classePersonagemId === classeId));
  }

  addClassePontosConfig(classeId: number, dto: ClassePontosConfigRequest): Observable<ClassePontosConfig> {
    return this.http.post<ClassePontosConfig>(`${this.configUrl}/classes/${classeId}/pontos-config`, dto);
  }

  updateClassePontosConfig(classeId: number, pontosConfigId: number, dto: ClassePontosConfigRequest): Observable<ClassePontosConfig> {
    return this.http.put<ClassePontosConfig>(`${this.configUrl}/classes/${classeId}/pontos-config/${pontosConfigId}`, dto);
  }

  removeClassePontosConfig(classeId: number, pontosConfigId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/classes/${classeId}/pontos-config/${pontosConfigId}`);
  }

  // Sub-recursos de ClasseVantagemPreDefinida
  listClasseVantagensPreDefinidas(classeId: number, context?: HttpContext): Observable<ClasseVantagemPreDefinida[]> {
    return this.doDono('classes', classeId, 'classeVantagens', () => this.http.get<ClasseVantagemPreDefinida[]>(`${this.configUrl}/classes/${classeId}/vantagens-predefinidas`, { context }),
      (lista) => lista.filter((x: { classePersonagemId: number }) => x.classePersonagemId === classeId));
  }

  addClasseVantagemPreDefinida(classeId: number, dto: ClasseVantagemPreDefinidaRequest): Observable<ClasseVantagemPreDefinida> {
    return this.http.post<ClasseVantagemPreDefinida>(`${this.configUrl}/classes/${classeId}/vantagens-predefinidas`, dto);
  }

  removeClasseVantagemPreDefinida(classeId: number, predefinidaId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/classes/${classeId}/vantagens-predefinidas/${predefinidaId}`);
  }

  // ===== Vantagens =====
  // Base: /api/v1/configuracoes/vantagens

  listVantagens(jogoId: number, nome?: string, context?: HttpContext): Observable<VantagemConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<VantagemConfig[]>(`${this.configUrl}/vantagens`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'vantagens', rota);
  }

  getVantagem(id: number): Observable<VantagemConfig> {
    return this.http.get<VantagemConfig>(`${this.configUrl}/vantagens/${id}`);
  }

  createVantagem(dto: CreateVantagemDto): Observable<VantagemConfig> {
    return this.http.post<VantagemConfig>(`${this.configUrl}/vantagens`, dto);
  }

  updateVantagem(id: number, dto: UpdateVantagemDto): Observable<VantagemConfig> {
    return this.http.put<VantagemConfig>(`${this.configUrl}/vantagens/${id}`, dto);
  }

  deleteVantagem(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/vantagens/${id}`);
  }

  reordenarVantagens(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/vantagens/reordenar?jogoId=${jogoId}`, request);
  }

  // Sub-recursos de Vantagem (pré-requisitos polimórficos)
  listVantagemPreRequisitos(vantagemId: number): Observable<VantagemPreRequisito[]> {
    return this.http.get<VantagemPreRequisito[]>(`${this.configUrl}/vantagens/${vantagemId}/prerequisitos`);
  }

  addVantagemPreRequisito(vantagemId: number, dto: AddPreRequisitoDto): Observable<VantagemPreRequisito> {
    return this.http.post<VantagemPreRequisito>(`${this.configUrl}/vantagens/${vantagemId}/prerequisitos`, dto);
  }

  removeVantagemPreRequisito(vantagemId: number, prId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/vantagens/${vantagemId}/prerequisitos/${prId}`);
  }

  // ===== Categorias de Vantagem =====
  // ATENÇÃO: URL diferente — sem /v1/ e com jogoId no path
  // Base: /api/jogos/{jogoId}/config/categorias-vantagem

  listCategoriasVantagem(jogoId: number, context?: HttpContext): Observable<CategoriaVantagem[]> {
    return this.doPacote(jogoId, 'categoriasVantagem', () => this.http.get<CategoriaVantagem[]>(`${this.jogosUrl}/${jogoId}/config/categorias-vantagem`, { context }));
  }

  getCategoriaVantagem(jogoId: number, id: number): Observable<CategoriaVantagem> {
    return this.http.get<CategoriaVantagem>(`${this.jogosUrl}/${jogoId}/config/categorias-vantagem/${id}`);
  }

  createCategoriaVantagem(jogoId: number, dto: { nome: string; descricao?: string; cor?: string }): Observable<CategoriaVantagem> {
    return this.http.post<CategoriaVantagem>(`${this.jogosUrl}/${jogoId}/config/categorias-vantagem`, dto);
  }

  updateCategoriaVantagem(jogoId: number, id: number, dto: { nome?: string; descricao?: string; cor?: string }): Observable<CategoriaVantagem> {
    return this.http.put<CategoriaVantagem>(`${this.jogosUrl}/${jogoId}/config/categorias-vantagem/${id}`, dto);
  }

  deleteCategoriaVantagem(jogoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.jogosUrl}/${jogoId}/config/categorias-vantagem/${id}`);
  }

  // ===== Pontos de Vantagem =====
  // ATENÇÃO: URL diferente — sem /v1/ e com jogoId no path
  // Base: /api/jogos/{jogoId}/config/pontos-vantagem

  listPontosVantagem(jogoId: number, context?: HttpContext): Observable<PontosVantagemConfig[]> {
    return this.doPacote(jogoId, 'pontosVantagem', () => this.http.get<PontosVantagemConfig[]>(`${this.jogosUrl}/${jogoId}/config/pontos-vantagem`, { context }));
  }

  getPontosVantagem(jogoId: number, id: number): Observable<PontosVantagemConfig> {
    return this.http.get<PontosVantagemConfig>(`${this.jogosUrl}/${jogoId}/config/pontos-vantagem/${id}`);
  }

  createPontosVantagem(jogoId: number, dto: { nivel: number; pontosGanhos: number }): Observable<PontosVantagemConfig> {
    return this.http.post<PontosVantagemConfig>(`${this.jogosUrl}/${jogoId}/config/pontos-vantagem`, dto);
  }

  updatePontosVantagem(jogoId: number, id: number, dto: { nivel?: number; pontosGanhos?: number }): Observable<PontosVantagemConfig> {
    return this.http.put<PontosVantagemConfig>(`${this.jogosUrl}/${jogoId}/config/pontos-vantagem/${id}`, dto);
  }

  deletePontosVantagem(jogoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.jogosUrl}/${jogoId}/config/pontos-vantagem/${id}`);
  }

  // ===== Raças =====
  // Base: /api/v1/configuracoes/racas

  listRacas(jogoId: number, nome?: string, context?: HttpContext): Observable<Raca[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<Raca[]>(`${this.configUrl}/racas`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'racas', rota);
  }

  getRaca(id: number): Observable<Raca> {
    return this.http.get<Raca>(`${this.configUrl}/racas/${id}`);
  }

  createRaca(dto: { jogoId: number; nome: string; descricao?: string }): Observable<Raca> {
    return this.http.post<Raca>(`${this.configUrl}/racas`, dto);
  }

  updateRaca(id: number, dto: { nome?: string; descricao?: string }): Observable<Raca> {
    return this.http.put<Raca>(`${this.configUrl}/racas/${id}`, dto);
  }

  /** Substitui faixas e cores da raça (o PUT comum ignora nulo e não limparia um limite) */
  salvarAparenciaRaca(racaId: number, dto: RacaAparencia): Observable<Raca> {
    return this.http.put<Raca>(`${this.configUrl}/racas/${racaId}/aparencia`, dto);
  }

  deleteRaca(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/racas/${id}`);
  }

  reordenarRacas(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/racas/reordenar?jogoId=${jogoId}`, request);
  }

  // Sub-recursos de Raça
  listRacaBonusAtributos(racaId: number): Observable<RacaBonusAtributo[]> {
    return this.http.get<RacaBonusAtributo[]>(`${this.configUrl}/racas/${racaId}/bonus-atributos`);
  }

  addRacaBonusAtributo(racaId: number, dto: { atributoId: number; bonus: number }): Observable<RacaBonusAtributo> {
    return this.http.post<RacaBonusAtributo>(`${this.configUrl}/racas/${racaId}/bonus-atributos`, dto);
  }

  updateRacaBonusAtributo(racaId: number, bonusAtributoId: number, bonus: number): Observable<RacaBonusAtributo> {
    return this.http.put<RacaBonusAtributo>(`${this.configUrl}/racas/${racaId}/bonus-atributos/${bonusAtributoId}`, { bonus });
  }

  removeRacaBonusAtributo(racaId: number, bonusAtributoId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/racas/${racaId}/bonus-atributos/${bonusAtributoId}`);
  }

  listRacaClassesPermitidas(racaId: number): Observable<RacaClassePermitida[]> {
    return this.http.get<RacaClassePermitida[]>(`${this.configUrl}/racas/${racaId}/classes-permitidas`);
  }

  addRacaClassePermitida(racaId: number, dto: { classeId: number }): Observable<RacaClassePermitida> {
    return this.http.post<RacaClassePermitida>(`${this.configUrl}/racas/${racaId}/classes-permitidas`, dto);
  }

  removeRacaClassePermitida(racaId: number, classePermitidaId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/racas/${racaId}/classes-permitidas/${classePermitidaId}`);
  }

  // Sub-recursos de Raça — Pontos por Nível
  listRacaPontosConfig(racaId: number, context?: HttpContext): Observable<RacaPontosConfig[]> {
    return this.doDono('racas', racaId, 'racaPontos', () => this.http.get<RacaPontosConfig[]>(`${this.configUrl}/racas/${racaId}/pontos-config`, { context }),
      (lista) => lista.filter((x: { racaId: number }) => x.racaId === racaId));
  }

  createRacaPontosConfig(racaId: number, dto: RacaPontosConfigRequest): Observable<RacaPontosConfig> {
    return this.http.post<RacaPontosConfig>(`${this.configUrl}/racas/${racaId}/pontos-config`, dto);
  }

  updateRacaPontosConfig(racaId: number, pontosConfigId: number, dto: RacaPontosConfigRequest): Observable<RacaPontosConfig> {
    return this.http.put<RacaPontosConfig>(`${this.configUrl}/racas/${racaId}/pontos-config/${pontosConfigId}`, dto);
  }

  deleteRacaPontosConfig(racaId: number, pontosConfigId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/racas/${racaId}/pontos-config/${pontosConfigId}`);
  }

  // Sub-recursos de Raça — Vantagens Pré-Definidas
  listRacaVantagensPreDefinidas(racaId: number, context?: HttpContext): Observable<RacaVantagemPreDefinida[]> {
    return this.doDono('racas', racaId, 'racaVantagens', () => this.http.get<RacaVantagemPreDefinida[]>(`${this.configUrl}/racas/${racaId}/vantagens-predefinidas`, { context }),
      (lista) => lista.filter((x: { racaId: number }) => x.racaId === racaId));
  }

  createRacaVantagemPreDefinida(racaId: number, dto: RacaVantagemPreDefinidaRequest): Observable<RacaVantagemPreDefinida> {
    return this.http.post<RacaVantagemPreDefinida>(`${this.configUrl}/racas/${racaId}/vantagens-predefinidas`, dto);
  }

  deleteRacaVantagemPreDefinida(racaId: number, predefinidaId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/racas/${racaId}/vantagens-predefinidas/${predefinidaId}`);
  }

  // ===== Dados de Prospecção =====
  // Base: /api/v1/configuracoes/dados-prospeccao

  listDadosProspeccao(jogoId: number, context?: HttpContext): Observable<DadoProspeccaoConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'dadosProspeccao', () => this.http.get<DadoProspeccaoConfig[]>(`${this.configUrl}/dados-prospeccao`, { params, context }));
  }

  getDadoProspeccao(id: number): Observable<DadoProspeccaoConfig> {
    return this.http.get<DadoProspeccaoConfig>(`${this.configUrl}/dados-prospeccao/${id}`);
  }

  createDadoProspeccao(dto: { jogoId: number; nome: string; numeroFaces: number; descricao?: string }): Observable<DadoProspeccaoConfig> {
    return this.http.post<DadoProspeccaoConfig>(`${this.configUrl}/dados-prospeccao`, dto);
  }

  updateDadoProspeccao(id: number, dto: { nome?: string; numeroFaces?: number; descricao?: string }): Observable<DadoProspeccaoConfig> {
    return this.http.put<DadoProspeccaoConfig>(`${this.configUrl}/dados-prospeccao/${id}`, dto);
  }

  deleteDadoProspeccao(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/dados-prospeccao/${id}`);
  }

  reordenarDadosProspeccao(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/dados-prospeccao/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Presenças =====
  // Base: /api/v1/configuracoes/presencas

  listPresencas(jogoId: number, nome?: string, context?: HttpContext): Observable<PresencaConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<PresencaConfig[]>(`${this.configUrl}/presencas`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'presencas', rota);
  }

  getPresenca(id: number): Observable<PresencaConfig> {
    return this.http.get<PresencaConfig>(`${this.configUrl}/presencas/${id}`);
  }

  createPresenca(dto: { jogoId: number; nome: string; descricao?: string }): Observable<PresencaConfig> {
    return this.http.post<PresencaConfig>(`${this.configUrl}/presencas`, dto);
  }

  updatePresenca(id: number, dto: { nome?: string; descricao?: string }): Observable<PresencaConfig> {
    return this.http.put<PresencaConfig>(`${this.configUrl}/presencas/${id}`, dto);
  }

  deletePresenca(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/presencas/${id}`);
  }

  reordenarPresencas(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/presencas/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Gêneros =====
  // Base: /api/v1/configuracoes/generos

  listGeneros(jogoId: number, nome?: string, context?: HttpContext): Observable<GeneroConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<GeneroConfig[]>(`${this.configUrl}/generos`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'generos', rota);
  }

  getGenero(id: number): Observable<GeneroConfig> {
    return this.http.get<GeneroConfig>(`${this.configUrl}/generos/${id}`);
  }

  createGenero(dto: { jogoId: number; nome: string; descricao?: string }): Observable<GeneroConfig> {
    return this.http.post<GeneroConfig>(`${this.configUrl}/generos`, dto);
  }

  updateGenero(id: number, dto: { nome?: string; descricao?: string }): Observable<GeneroConfig> {
    return this.http.put<GeneroConfig>(`${this.configUrl}/generos/${id}`, dto);
  }

  deleteGenero(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/generos/${id}`);
  }

  reordenarGeneros(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/generos/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Índoles =====
  // Base: /api/v1/configuracoes/indoles

  listIndoles(jogoId: number, nome?: string, context?: HttpContext): Observable<IndoleConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<IndoleConfig[]>(`${this.configUrl}/indoles`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'indoles', rota);
  }

  getIndole(id: number): Observable<IndoleConfig> {
    return this.http.get<IndoleConfig>(`${this.configUrl}/indoles/${id}`);
  }

  createIndole(dto: { jogoId: number; nome: string; descricao?: string }): Observable<IndoleConfig> {
    return this.http.post<IndoleConfig>(`${this.configUrl}/indoles`, dto);
  }

  updateIndole(id: number, dto: { nome?: string; descricao?: string }): Observable<IndoleConfig> {
    return this.http.put<IndoleConfig>(`${this.configUrl}/indoles/${id}`, dto);
  }

  deleteIndole(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/indoles/${id}`);
  }

  reordenarIndoles(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/indoles/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Membros do Corpo =====
  // Base: /api/v1/configuracoes/membros-corpo

  listMembrosCorpo(jogoId: number, nome?: string, context?: HttpContext): Observable<MembroCorpoConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<MembroCorpoConfig[]>(`${this.configUrl}/membros-corpo`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'membrosCorpo', rota);
  }

  getMembroCorpo(id: number): Observable<MembroCorpoConfig> {
    return this.http.get<MembroCorpoConfig>(`${this.configUrl}/membros-corpo/${id}`);
  }

  createMembroCorpo(dto: { jogoId: number; nome: string; porcentagemVida: number; posicao?: string | null }): Observable<MembroCorpoConfig> {
    return this.http.post<MembroCorpoConfig>(`${this.configUrl}/membros-corpo`, dto);
  }

  updateMembroCorpo(id: number, dto: { nome?: string; porcentagemVida?: number; posicao?: string | null }): Observable<MembroCorpoConfig> {
    return this.http.put<MembroCorpoConfig>(`${this.configUrl}/membros-corpo/${id}`, dto);
  }

  deleteMembroCorpo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/membros-corpo/${id}`);
  }

  reordenarMembrosCorpo(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/membros-corpo/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Bônus =====
  // Base: /api/v1/configuracoes/bonus

  listBonus(jogoId: number, nome?: string, context?: HttpContext): Observable<BonusConfig[]> {
    let params = new HttpParams().set('jogoId', jogoId.toString());
    if (nome) {
      params = params.set('nome', nome);
    }
    const rota = () => this.http.get<BonusConfig[]>(`${this.configUrl}/bonus`, { params, context });
    return nome ? rota() : this.doPacote(jogoId, 'bonus', rota);
  }

  getBonus(id: number): Observable<BonusConfig> {
    return this.http.get<BonusConfig>(`${this.configUrl}/bonus/${id}`);
  }

  createBonus(
    dto: { jogoId: number; nome: string; sigla?: string; descricao?: string; formulaBase?: string },
    context?: HttpContext,
  ): Observable<BonusConfig> {
    return this.http.post<BonusConfig>(`${this.configUrl}/bonus`, dto, { context });
  }

  updateBonus(
    id: number,
    dto: { nome?: string; sigla?: string; descricao?: string; formulaBase?: string },
    context?: HttpContext,
  ): Observable<BonusConfig> {
    return this.http.put<BonusConfig>(`${this.configUrl}/bonus/${id}`, dto, { context });
  }

  deleteBonus(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/bonus/${id}`);
  }

  reordenarBonus(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/bonus/reordenar?jogoId=${jogoId}`, request);
  }

  // ===== Efeitos de Vantagem =====
  // Base: /api/v1/jogos/{jogoId}/configuracoes/vantagens/{vantagemId}/efeitos

  /**
   * GET /api/v1/jogos/{jogoId}/configuracoes/vantagens/{vantagemId}/efeitos
   * Lista efeitos de uma vantagem. MESTRE e JOGADOR podem listar.
   */
  listVantagemEfeitos(jogoId: number, vantagemId: number): Observable<VantagemEfeito[]> {
    return this.http.get<VantagemEfeito[]>(
      `${environment.apiUrl}/jogos/${jogoId}/configuracoes/vantagens/${vantagemId}/efeitos`
    );
  }

  /**
   * POST /api/v1/jogos/{jogoId}/configuracoes/vantagens/{vantagemId}/efeitos
   * Adiciona um efeito concreto a uma vantagem. Apenas MESTRE.
   */
  criarVantagemEfeito(jogoId: number, vantagemId: number, dto: CriarVantagemEfeitoDto): Observable<VantagemEfeito> {
    return this.http.post<VantagemEfeito>(
      `${environment.apiUrl}/jogos/${jogoId}/configuracoes/vantagens/${vantagemId}/efeitos`,
      dto
    );
  }

  /**
   * DELETE /api/v1/jogos/{jogoId}/configuracoes/vantagens/{vantagemId}/efeitos/{efeitoId}
   * Remove um efeito de uma vantagem. Apenas MESTRE.
   */
  deletarVantagemEfeito(jogoId: number, vantagemId: number, efeitoId: number): Observable<void> {
    return this.http.delete<void>(
      `${environment.apiUrl}/jogos/${jogoId}/configuracoes/vantagens/${vantagemId}/efeitos/${efeitoId}`
    );
  }

  // ===== Moedas =====
  // Base: /api/v1/configuracoes/moedas

  listMoedas(jogoId: number, context?: HttpContext): Observable<MoedaConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'moedas', () => this.http.get<MoedaConfig[]>(`${this.configUrl}/moedas`, { params, context }));
  }

  createMoeda(dto: CreateMoedaDto): Observable<MoedaConfig> {
    return this.http.post<MoedaConfig>(`${this.configUrl}/moedas`, dto);
  }

  /** Bronze, Prata, Ouro e Joia; o servidor recusa se o jogo já tem moeda */
  criarMoedasPadrao(jogoId: number): Observable<MoedaConfig[]> {
    return this.http.post<MoedaConfig[]>(`${this.configUrl}/moedas/padrao?jogoId=${jogoId}`, null);
  }

  updateMoeda(id: number, dto: UpdateMoedaDto): Observable<MoedaConfig> {
    return this.http.put<MoedaConfig>(`${this.configUrl}/moedas/${id}`, dto);
  }

  reordenarMoedas(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/moedas/reordenar?jogoId=${jogoId}`, request);
  }

  deleteMoeda(id: number): Observable<void> {
    // Quem exclui mostra a recusa no diálogo: sem o aviso por cima
    const context = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true);
    return this.http.delete<void>(`${this.configUrl}/moedas/${id}`, { context });
  }

  // ===== Dinheiro inicial de classe e de raça =====

  private urlDoDinheiro(dono: DonoDoKit, donoId: number): string {
    return `${this.configUrl}/${dono === 'raca' ? 'racas' : 'classes'}/${donoId}/dinheiro-inicial`;
  }

  getDinheiroInicial(dono: DonoDoKit, donoId: number): Observable<DinheiroInicial[]> {
    const nome = dono === 'raca' ? 'racaDinheiro' : 'classeDinheiro';
    return this.doDono(dono === 'raca' ? 'racas' : 'classes', donoId, nome,
      () => this.http.get<DinheiroInicial[]>(this.urlDoDinheiro(dono, donoId)),
      // Dono sem dinheiro não aparece no mapa
      (mapa) => mapa[donoId] ?? []);
  }

  /** A lista inteira: vazia limpa */
  salvarDinheiroInicial(dono: DonoDoKit, donoId: number, itens: DinheiroInicialItem[]): Observable<DinheiroInicial[]> {
    return this.http.put<DinheiroInicial[]>(this.urlDoDinheiro(dono, donoId), { itens });
  }

  // ===== Raridades de Item =====
  // Base: /api/v1/configuracoes/raridades-item

  listRaridadesItem(jogoId: number, context?: HttpContext): Observable<RaridadeItemConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'raridadesItem', () => this.http.get<RaridadeItemConfig[]>(`${this.configUrl}/raridades-item`, { params, context }));
  }

  getRaridadeItem(id: number): Observable<RaridadeItemConfig> {
    return this.http.get<RaridadeItemConfig>(`${this.configUrl}/raridades-item/${id}`);
  }

  createRaridadeItem(dto: CreateRaridadeItemDto): Observable<RaridadeItemConfig> {
    return this.http.post<RaridadeItemConfig>(`${this.configUrl}/raridades-item`, dto);
  }

  updateRaridadeItem(id: number, dto: UpdateRaridadeItemDto): Observable<RaridadeItemConfig> {
    return this.http.put<RaridadeItemConfig>(`${this.configUrl}/raridades-item/${id}`, dto);
  }

  deleteRaridadeItem(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/raridades-item/${id}`);
  }

  // ===== Tipos de Item =====
  // Base: /api/v1/configuracoes/tipos-item

  listTiposItem(jogoId: number, context?: HttpContext): Observable<TipoItemConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'tiposItem', () => this.http.get<TipoItemConfig[]>(`${this.configUrl}/tipos-item`, { params, context }));
  }

  getTipoItem(id: number): Observable<TipoItemConfig> {
    return this.http.get<TipoItemConfig>(`${this.configUrl}/tipos-item/${id}`);
  }

  createTipoItem(dto: CreateTipoItemDto): Observable<TipoItemConfig> {
    return this.http.post<TipoItemConfig>(`${this.configUrl}/tipos-item`, dto);
  }

  updateTipoItem(id: number, dto: UpdateTipoItemDto): Observable<TipoItemConfig> {
    return this.http.put<TipoItemConfig>(`${this.configUrl}/tipos-item/${id}`, dto);
  }

  deleteTipoItem(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/tipos-item/${id}`);
  }

  // ===== Itens (ItemConfig) =====
  // Base: /api/v1/configuracoes/itens

  listItens(
    jogoId: number,
    page = 0,
    size = 20,
    nomeQuery?: string,
    raridadeId?: number,
    categoriaItem?: CategoriaItem,
    context?: HttpContext,
  ): Observable<PageResponse<ItemConfigResumo>> {
    let params = new HttpParams()
      .set('jogoId', jogoId.toString())
      .set('page', page.toString())
      .set('size', size.toString());
    if (nomeQuery) params = params.set('nomeQuery', nomeQuery);
    if (raridadeId) params = params.set('raridadeId', raridadeId.toString());
    if (categoriaItem) params = params.set('categoriaItem', categoriaItem);
    return this.http.get<PageResponse<ItemConfigResumo>>(`${this.configUrl}/itens`, { params, context });
  }

  /** Só o total: do pacote conferido; sem ele, uma página de um item. */
  contarItens(jogoId: number, context?: HttpContext): Observable<number> {
    const rota = () =>
      this.listItens(jogoId, 0, 1, undefined, undefined, undefined, context).pipe(map((p) => p.totalElements));
    return this.doPacote(jogoId, 'itens', rota, (dados) => (dados.itens as unknown[] | undefined)?.length);
  }

  getItem(id: number): Observable<ItemConfigResponse> {
    return this.http.get<ItemConfigResponse>(`${this.configUrl}/itens/${id}`);
  }

  createItem(dto: CreateItemConfigDto): Observable<ItemConfigResponse> {
    return this.http.post<ItemConfigResponse>(`${this.configUrl}/itens`, dto);
  }

  updateItem(id: number, dto: UpdateItemConfigDto): Observable<ItemConfigResponse> {
    return this.http.put<ItemConfigResponse>(`${this.configUrl}/itens/${id}`, dto);
  }

  deleteItem(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/itens/${id}`);
  }

  // ItemEfeito sub-resource

  listItemEfeitos(itemId: number): Observable<ItemEfeitoResponse[]> {
    return this.http.get<ItemEfeitoResponse[]>(`${this.configUrl}/itens/${itemId}/efeitos`);
  }

  addItemEfeito(itemId: number, dto: ItemEfeitoRequest): Observable<ItemEfeitoResponse> {
    // O motivo da recusa aparece embaixo do formulário
    return this.http.post<ItemEfeitoResponse>(`${this.configUrl}/itens/${itemId}/efeitos`, dto,
      { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true) });
  }

  updateItemEfeito(itemId: number, efeitoId: number, dto: ItemEfeitoRequest): Observable<ItemEfeitoResponse> {
    return this.http.put<ItemEfeitoResponse>(`${this.configUrl}/itens/${itemId}/efeitos/${efeitoId}`, dto,
      { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true) });
  }

  removeItemEfeito(itemId: number, efeitoId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/itens/${itemId}/efeitos/${efeitoId}`);
  }

  // ItemRequisito sub-resource

  listItemRequisitos(itemId: number): Observable<ItemRequisitoResponse[]> {
    return this.http.get<ItemRequisitoResponse[]>(`${this.configUrl}/itens/${itemId}/requisitos`);
  }

  addItemRequisito(itemId: number, dto: ItemRequisitoRequest): Observable<ItemRequisitoResponse> {
    return this.http.post<ItemRequisitoResponse>(`${this.configUrl}/itens/${itemId}/requisitos`, dto,
      { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true) });
  }

  updateItemRequisito(itemId: number, requisitoId: number, dto: ItemRequisitoRequest): Observable<ItemRequisitoResponse> {
    return this.http.put<ItemRequisitoResponse>(`${this.configUrl}/itens/${itemId}/requisitos/${requisitoId}`, dto,
      { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true) });
  }

  removeItemRequisito(itemId: number, requisitoId: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/itens/${itemId}/requisitos/${requisitoId}`);
  }

  // ===== Equipamentos Iniciais de Classe =====
  // Base: /api/v1/configuracoes/{classes|racas}/{id}/equipamentos-iniciais

  private urlDoKit(dono: DonoDoKit, donoId: number): string {
    return `${this.configUrl}/${dono === 'raca' ? 'racas' : 'classes'}/${donoId}/equipamentos-iniciais`;
  }

  listEquipamentosIniciais(dono: DonoDoKit, donoId: number): Observable<ClasseEquipamentoInicial[]> {
    const campo = dono === 'raca' ? 'racaId' : 'classeId';
    return this.doDono(dono === 'raca' ? 'racas' : 'classes', donoId,
      dono === 'raca' ? 'racaEquipamentos' : 'classeEquipamentos',
      () => this.http.get<ClasseEquipamentoInicial[]>(this.urlDoKit(dono, donoId)),
      (lista) => lista.filter((x: Record<string, unknown>) => x[campo] === donoId));
  }

  addEquipamentoInicial(dono: DonoDoKit, donoId: number, dto: CreateClasseEquipamentoInicialDto): Observable<ClasseEquipamentoInicial> {
    return this.http.post<ClasseEquipamentoInicial>(this.urlDoKit(dono, donoId), dto);
  }

  removeEquipamentoInicial(dono: DonoDoKit, donoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.urlDoKit(dono, donoId)}/${id}`);
  }

  // ===== Níveis de Dificuldade de NPC =====
  // Base: /api/v1/configuracoes/npc-dificuldades?jogoId={jogoId}

  listNpcDificuldades(jogoId: number, context?: HttpContext): Observable<NpcDificuldadeConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.doPacote(jogoId, 'npcDificuldades', () => this.http.get<NpcDificuldadeConfig[]>(`${this.configUrl}/npc-dificuldades`, { params, context }));
  }

  createNpcDificuldade(dto: CreateNpcDificuldadeDto, context?: HttpContext): Observable<NpcDificuldadeConfig> {
    return this.http.post<NpcDificuldadeConfig>(`${this.configUrl}/npc-dificuldades`, dto, { context });
  }

  updateNpcDificuldade(id: number, dto: UpdateNpcDificuldadeDto, context?: HttpContext): Observable<NpcDificuldadeConfig> {
    return this.http.put<NpcDificuldadeConfig>(`${this.configUrl}/npc-dificuldades/${id}`, dto, { context });
  }

  deleteNpcDificuldade(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/npc-dificuldades/${id}`);
  }

  // ===== Modelos de companheiro =====
  // Base: /api/v1/configuracoes/companheiro-modelos?jogoId={jogoId}
  // Fora do pacote de regras: o servidor não os manda nele

  listCompanheiroModelos(jogoId: number, context?: HttpContext): Observable<CompanheiroModeloConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.http.get<CompanheiroModeloConfig[]>(`${this.configUrl}/companheiro-modelos`, { params, context });
  }

  createCompanheiroModelo(dto: CreateCompanheiroModeloDto, context?: HttpContext): Observable<CompanheiroModeloConfig> {
    return this.http.post<CompanheiroModeloConfig>(`${this.configUrl}/companheiro-modelos`, dto, { context });
  }

  updateCompanheiroModelo(id: number, dto: UpdateCompanheiroModeloDto, context?: HttpContext): Observable<CompanheiroModeloConfig> {
    return this.http.put<CompanheiroModeloConfig>(`${this.configUrl}/companheiro-modelos/${id}`, dto, { context });
  }

  deleteCompanheiroModelo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/companheiro-modelos/${id}`);
  }

  // ===== Itens do catálogo padrão =====

  listItensPadrao(jogoId: number, context?: HttpContext): Observable<ItemDoPadrao[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.http.get<ItemDoPadrao[]>(`${this.configUrl}/itens/padrao`, { params, context });
  }

  trazerItensPadrao(jogoId: number, nomes: string[], context?: HttpContext): Observable<ItensDoPadraoResultado> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.http.post<ItensDoPadraoResultado>(`${this.configUrl}/itens/padrao`, { nomes }, { params, context });
  }

  previaAtualizacaoItens(jogoId: number, context?: HttpContext): Observable<AtualizacaoDeItens> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.http.get<AtualizacaoDeItens>(`${this.configUrl}/itens/padrao/atualizacao`, { params, context });
  }

  atualizarItensProntos(jogoId: number, nomes: string[], context?: HttpContext): Observable<ItensAtualizadosResultado> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.http.post<ItensAtualizadosResultado>(`${this.configUrl}/itens/padrao/atualizacao`, { nomes }, { params, context });
  }

  // ===== Kits de aventureiro =====
  // Fora do pacote de regras, como os modelos de companheiro

  listKits(jogoId: number, context?: HttpContext): Observable<KitConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId.toString());
    return this.http.get<KitConfig[]>(`${this.configUrl}/kits`, { params, context }).pipe(
      tap((kits) => this.kitsLidos.guardar(jogoId, kits.map((k) => k.nome))),
    );
  }

  createKit(dto: CreateKitDto, context?: HttpContext): Observable<KitConfig> {
    return this.http.post<KitConfig>(`${this.configUrl}/kits`, dto, { context });
  }

  updateKit(id: number, dto: UpdateKitDto, context?: HttpContext): Observable<KitConfig> {
    return this.http.put<KitConfig>(`${this.configUrl}/kits/${id}`, dto, { context });
  }

  deleteKit(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/kits/${id}`);
  }

  // ===== Badalares =====

  listBadalares(jogoId: number, context?: HttpContext): Observable<BadalarConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId);
    return this.doPacote(jogoId, 'badalares', () => this.http.get<BadalarConfig[]>(`${this.configUrl}/badalares`, { params, context }));
  }

  createBadalar(dto: Partial<BadalarConfig>): Observable<BadalarConfig> {
    return this.http.post<BadalarConfig>(`${this.configUrl}/badalares`, dto);
  }

  updateBadalar(id: number, dto: Partial<BadalarConfig>): Observable<BadalarConfig> {
    return this.http.put<BadalarConfig>(`${this.configUrl}/badalares/${id}`, dto);
  }

  deleteBadalar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/badalares/${id}`);
  }

  /** Traz só os Badalares prontos que faltam */
  criarBadalaresPadrao(jogoId: number): Observable<BadalarConfig[]> {
    return this.http.post<BadalarConfig[]>(`${environment.apiUrl}/jogos/${jogoId}/configuracoes/badalares/padrao`, {});
  }

  // ===== Habilidades =====
  // Base: /api/jogos/{jogoId}/config/habilidades  (sem /v1/ — mesmo padrão de CategoriaVantagem)
  // Diferença: MESTRE e JOGADOR têm permissões simétricas (POST, PUT, DELETE)

  listHabilidades(jogoId: number, context?: HttpContext): Observable<HabilidadeConfig[]> {
    return this.doPacote(jogoId, 'habilidades', () => this.http.get<HabilidadeConfig[]>(`${this.jogosUrl}/${jogoId}/config/habilidades`, { context }));
  }

  getHabilidade(jogoId: number, id: number): Observable<HabilidadeConfig> {
    return this.http.get<HabilidadeConfig>(`${this.jogosUrl}/${jogoId}/config/habilidades/${id}`);
  }

  createHabilidade(jogoId: number, dto: CreateHabilidadeConfigDto, context?: HttpContext): Observable<HabilidadeConfig> {
    return this.http.post<HabilidadeConfig>(`${this.jogosUrl}/${jogoId}/config/habilidades`, dto, { context });
  }

  updateHabilidade(jogoId: number, id: number, dto: UpdateHabilidadeConfigDto, context?: HttpContext): Observable<HabilidadeConfig> {
    return this.http.put<HabilidadeConfig>(`${this.jogosUrl}/${jogoId}/config/habilidades/${id}`, dto, { context });
  }

  deleteHabilidade(jogoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.jogosUrl}/${jogoId}/config/habilidades/${id}`);
  }

  habilidadesPadrao(jogoId: number): Observable<HabilidadesProntas[]> {
    return this.http.get<HabilidadesProntas[]>(`${this.jogosUrl}/${jogoId}/config/habilidades/padrao`);
  }

  criarHabilidadesPadrao(jogoId: number, classeIds: number[]): Observable<HabilidadeConfig[]> {
    return this.http.post<HabilidadeConfig[]>(`${this.jogosUrl}/${jogoId}/config/habilidades/padrao`, { classeIds });
  }

  // ===== Condições =====
  // Base: /api/v1/configuracoes/condicoes

  listCondicoes(jogoId: number, context?: HttpContext): Observable<CondicaoConfig[]> {
    const params = new HttpParams().set('jogoId', jogoId);
    return this.doPacote(jogoId, 'condicoes', () => this.http.get<CondicaoConfig[]>(`${this.configUrl}/condicoes`, { params, context }));
  }

  createCondicao(dto: Partial<CondicaoConfig>): Observable<CondicaoConfig> {
    return this.http.post<CondicaoConfig>(`${this.configUrl}/condicoes`, dto);
  }

  updateCondicao(id: number, dto: Partial<CondicaoConfig>): Observable<CondicaoConfig> {
    return this.http.put<CondicaoConfig>(`${this.configUrl}/condicoes/${id}`, dto);
  }

  deleteCondicao(id: number): Observable<void> {
    return this.http.delete<void>(`${this.configUrl}/condicoes/${id}`);
  }

  reordenarCondicoes(jogoId: number, request: ReordenarRequest): Observable<void> {
    return this.http.put<void>(`${this.configUrl}/condicoes/reordenar?jogoId=${jogoId}`, request);
  }

  /** Cria só as condições padrão que faltam */
  criarCondicoesPadrao(jogoId: number): Observable<CondicaoConfig[]> {
    return this.http.post<CondicaoConfig[]>(`${environment.apiUrl}/jogos/${jogoId}/configuracoes/condicoes/padrao`, {});
  }
}
