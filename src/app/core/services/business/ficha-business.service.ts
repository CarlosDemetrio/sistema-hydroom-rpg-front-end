import { Injectable, inject, computed } from '@angular/core';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { SEM_AVISO_DE_RECUSA } from '@core/tokens/skip-error.token';
import { FichasStore } from '@core/stores/fichas.store';
import { FichasApiService, FichaFilters } from '@core/services/api/fichas-api.service';
import {
  Ficha,
  FichaAtributoResponse,
  FichaAptidaoResponse,
  FichaVantagemResponse,
  FichaCompletaData,
  ComprarVantagemDto,
  DuplicarFichaResponse,
  npcTravado,
} from '@core/models/ficha.model';
import { CreateFichaDto, UpdateFichaDto, DuplicarFichaDto, NpcCreateDto } from '@core/models/dtos/ficha.dto';
import { Anotacao, CriarAnotacaoDto, AtualizarAnotacaoDto } from '@core/models/anotacao.model';
import { AnotacaoPasta, CriarPastaDto, AtualizarPastaDto } from '@core/models/anotacao-pasta.model';
import { FichaImagem, UploadImagemDto, AtualizarImagemDto } from '@core/models/ficha-imagem.model';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';

/**
 * Ficha Business Service
 *
 * Responsabilidades:
 * - Lógica de negócio de Fichas (personagens)
 * - Validações
 * - Atualiza Store
 *
 * Backend é a fonte oficial de todos os valores calculados.
 */
@Injectable({
  providedIn: 'root'
})
export class FichaBusinessService {
  private fichasStore = inject(FichasStore);
  private fichasApi = inject(FichasApiService);
  private authService = inject(AuthService);
  private contextService = inject(ContextService);
  private currentGameService = inject(CurrentGameService);

  // Exposed state
  fichas = this.fichasStore.fichas;
  currentFicha = this.fichasStore.currentFicha;
  loading = this.fichasStore.loading;
  error = this.fichasStore.error;

  // ============================================
  // COMPUTED (BUSINESS LOGIC)
  // ============================================

  minhasFichas = computed(() => {
    const user = this.authService.currentUser();
    const isMestre = this.contextService.ehMestreAtivo();

    if (isMestre) {
      return this.fichasStore.fichas();
    }

    const userId = user?.id ? Number(user.id) : undefined;
    return this.fichasStore.fichas().filter(f => f.jogadorId === userId);
  });

  totalFichas = computed(() => this.minhasFichas().length);

  fichasRecentes = computed(() => {
    return this.minhasFichas()
      .slice()
      .sort((a, b) =>
        new Date(b.dataUltimaAtualizacao || 0).getTime() -
        new Date(a.dataUltimaAtualizacao || 0).getTime()
      )
      .slice(0, 5);
  });

  // ============================================
  // LOAD
  // ============================================

  loadFichas(jogoId: number, filtros?: FichaFilters): Observable<Ficha[]> {
    return this.fichasApi.listFichas(jogoId, filtros).pipe(
      tap(fichas => this.fichasStore.setFichas(fichas))
    );
  }

  /** Tira da tela as fichas de um jogo ao qual se perdeu o acesso. */
  esquecerFichas(): void {
    this.fichasStore.setFichas([]);
  }

  loadMinhasFichas(jogoId: number): Observable<Ficha[]> {
    return this.fichasApi.listMinhasFichas(jogoId).pipe(
      tap(fichas => this.fichasStore.setFichas(fichas))
    );
  }

  getFicha(id: number): Observable<Ficha> {
    return this.fichasApi.getFicha(id).pipe(
      tap(ficha => {
        this.fichasStore.updateFichaInState(id, ficha);
        this.fichasStore.setCurrentFicha(ficha);
      })
    );
  }

  // ============================================
  // CRUD
  // ============================================

  createFicha(jogoId: number, dto: CreateFichaDto): Observable<Ficha> {
    return this.fichasApi.createFicha(jogoId, dto).pipe(
      tap(novaFicha => {
        this.fichasStore.addFicha(novaFicha);
        this.fichasStore.setCurrentFicha(novaFicha);
      })
    );
  }

  updateFicha(id: number, dto: UpdateFichaDto): Observable<Ficha> {
    return this.fichasApi.updateFicha(id, dto).pipe(
      tap(fichaAtualizada => {
        this.fichasStore.updateFichaInState(id, fichaAtualizada);
        this.fichasStore.setCurrentFicha(fichaAtualizada);
      })
    );
  }

  deleteFicha(id: number): Observable<void> {
    return this.fichasApi.deleteFicha(id).pipe(
      tap(() => {
        this.fichasStore.removeFicha(id);
        if (this.fichasStore.currentFicha()?.id === id) {
          this.fichasStore.clearCurrentFicha();
        }
      })
    );
  }

  // ============================================
  // FICHA COMPLETA (ficha + resumo em paralelo)
  // ============================================

  /**
   * Carrega ficha e resumo calculado. NPC travado vem sem resumo (o servidor recusa com 403),
   * então ele, ou o que nunca foi visto aqui, pede a ficha primeiro; o resto pede os dois juntos.
   */
  loadFichaCompleta(fichaId: number, jaAbertaPorInteiro = false): Observable<FichaCompletaData> {
    const conhecida = this.fichasStore.fichas().find((f) => f.id === fichaId);
    const mestre = !!conhecida && this.ehMestreNoJogo(conhecida.jogoId);
    const juntos = conhecida ? !npcTravado(conhecida) || mestre : jaAbertaPorInteiro;
    // O Mestre pode ter retirado o acesso ao NPC depois do que se sabe aqui
    const podeTerTravado = conhecida ? conhecida.isNpc && !mestre : true;
    // A tela já diz "Ficha indisponível": o aviso no topo repetiria
    const context = new HttpContext().set(SEM_AVISO_DE_RECUSA, true);
    const ficha$ = this.fichasApi.getFicha(fichaId, context);
    const dados$: Observable<FichaCompletaData> = !juntos
      ? ficha$.pipe(
          switchMap((ficha) =>
            npcTravado(ficha)
              ? of({ ficha, resumo: null })
              : this.fichasApi.getFichaResumo(fichaId, context).pipe(map((resumo) => ({ ficha, resumo }))),
          ),
        )
      : podeTerTravado
        ? this.juntosTolerandoRetirada(fichaId, ficha$, context)
        : forkJoin({ ficha: ficha$, resumo: this.fichasApi.getFichaResumo(fichaId, context) });
    return dados$.pipe(
      tap(({ ficha }) => {
        this.fichasStore.updateFichaInState(fichaId, ficha);
        this.fichasStore.setCurrentFicha(ficha);
      })
    );
  }

  /** Os dois juntos; a recusa do resumo só vale como erro se a ficha não voltar travada */
  private juntosTolerandoRetirada(
    fichaId: number, ficha$: Observable<Ficha>, context: HttpContext,
  ): Observable<FichaCompletaData> {
    const resumo$ = this.fichasApi.getFichaResumo(fichaId, context).pipe(
      map((resumo) => ({ resumo, recusa: null })),
      catchError((erro: HttpErrorResponse) =>
        erro.status === 403 ? of({ resumo: null, recusa: erro }) : throwError(() => erro),
      ),
    );
    return forkJoin({ ficha: ficha$, lido: resumo$ }).pipe(
      map(({ ficha, lido }) => {
        if (npcTravado(ficha)) return { ficha, resumo: null };
        if (lido.recusa) throw lido.recusa;
        return { ficha, resumo: lido.resumo };
      }),
    );
  }

  // ============================================
  // ATRIBUTOS / APTIDOES
  // ============================================

  loadAtributos(fichaId: number): Observable<FichaAtributoResponse[]> {
    return this.fichasApi.getAtributos(fichaId);
  }

  loadAptidoes(fichaId: number): Observable<FichaAptidaoResponse[]> {
    return this.fichasApi.getAptidoes(fichaId);
  }

  // ============================================
  // VANTAGENS
  // ============================================

  loadVantagens(fichaId: number): Observable<FichaVantagemResponse[]> {
    return this.fichasApi.listVantagens(fichaId);
  }

  comprarVantagem(fichaId: number, dto: ComprarVantagemDto): Observable<FichaVantagemResponse> {
    return this.fichasApi.comprarVantagem(fichaId, dto);
  }

  aumentarNivelVantagem(fichaId: number, vantagemId: number): Observable<FichaVantagemResponse> {
    return this.fichasApi.aumentarNivelVantagem(fichaId, vantagemId);
  }

  concederInsolitus(fichaId: number, vantagemConfigId: number): Observable<FichaVantagemResponse> {
    return this.fichasApi.concederInsolitus(fichaId, vantagemConfigId);
  }

  revogarVantagem(fichaId: number, fichaVantagemId: number): Observable<void> {
    return this.fichasApi.revogarVantagem(fichaId, fichaVantagemId);
  }

  // ============================================
  // ANOTAÇÕES
  // ============================================

  loadAnotacoes(fichaId: number): Observable<Anotacao[]> {
    return this.fichasApi.getAnotacoes(fichaId);
  }

  listarAnotacoes(fichaId: number, pastaPaiId?: number): Observable<Anotacao[]> {
    return this.fichasApi.listarAnotacoes(fichaId, pastaPaiId);
  }

  criarAnotacao(fichaId: number, dto: CriarAnotacaoDto): Observable<Anotacao> {
    return this.fichasApi.criarAnotacao(fichaId, dto);
  }

  atualizarAnotacao(fichaId: number, anotacaoId: number, dto: CriarAnotacaoDto): Observable<Anotacao> {
    return this.fichasApi.atualizarAnotacao(fichaId, anotacaoId, dto);
  }

  editarAnotacao(fichaId: number, anotacaoId: number, dto: AtualizarAnotacaoDto): Observable<Anotacao> {
    return this.fichasApi.editarAnotacao(fichaId, anotacaoId, dto);
  }

  deletarAnotacao(fichaId: number, anotacaoId: number): Observable<void> {
    return this.fichasApi.deletarAnotacao(fichaId, anotacaoId);
  }

  // ============================================
  // PASTAS DE ANOTAÇÃO
  // ============================================

  listarPastas(fichaId: number): Observable<AnotacaoPasta[]> {
    return this.fichasApi.listarPastas(fichaId);
  }

  criarPasta(fichaId: number, dto: CriarPastaDto): Observable<AnotacaoPasta> {
    return this.fichasApi.criarPasta(fichaId, dto);
  }

  atualizarPasta(fichaId: number, pastaId: number, dto: AtualizarPastaDto): Observable<AnotacaoPasta> {
    return this.fichasApi.atualizarPasta(fichaId, pastaId, dto);
  }

  deletarPasta(fichaId: number, pastaId: number): Observable<void> {
    return this.fichasApi.deletarPasta(fichaId, pastaId);
  }

  // ============================================
  // GALERIA DE IMAGENS
  // ============================================

  loadImagens(fichaId: number): Observable<FichaImagem[]> {
    return this.fichasApi.getImagens(fichaId);
  }

  adicionarImagem(fichaId: number, dto: UploadImagemDto): Observable<FichaImagem> {
    return this.fichasApi.adicionarImagem(fichaId, dto);
  }

  atualizarImagem(fichaId: number, imagemId: number, dto: AtualizarImagemDto): Observable<FichaImagem> {
    return this.fichasApi.atualizarImagem(fichaId, imagemId, dto);
  }

  deletarImagem(fichaId: number, imagemId: number): Observable<void> {
    return this.fichasApi.deletarImagem(fichaId, imagemId);
  }

  // ============================================
  // DUPLICAR / NPC
  // ============================================

  duplicarFicha(fichaId: number, dto: DuplicarFichaDto): Observable<DuplicarFichaResponse> {
    return this.fichasApi.duplicarFicha(fichaId, dto);
  }

  criarNpc(jogoId: number, dto: NpcCreateDto, context?: HttpContext): Observable<Ficha> {
    return this.fichasApi.criarNpc(jogoId, dto, context);
  }

  loadNpcs(jogoId: number): Observable<Ficha[]> {
    return this.fichasApi.listNpcs(jogoId);
  }

  // ============================================
  // UI HELPERS
  // ============================================

  setCurrentFicha(ficha: Ficha | null) {
    this.fichasStore.setCurrentFicha(ficha);
  }

  clearCurrentFicha() {
    this.fichasStore.clearCurrentFicha();
  }

  // ============================================
  // BUSINESS LOGIC / VALIDATIONS
  // ============================================

  canEdit(ficha: Ficha): boolean {
    const user = this.authService.currentUser();

    if (this.ehMestreNoJogo(ficha.jogoId)) return true;

    const userId = user?.id ? Number(user.id) : undefined;
    return ficha.jogadorId === userId;
  }

  /** Papel no jogo informado, que pode não ser o jogo atual. */
  ehMestreNoJogo(jogoId: number): boolean {
    if (jogoId === this.currentGameService.currentGameId()) {
      return this.contextService.ehMestreAtivo();
    }
    return this.contextService
      .contextOptions()
      .some(o => o.type === 'ADMIN' || o.key === `${jogoId}-MESTRE`);
  }

  /**
   * As telas de configuração abrem no jogo do seletor: ligar a ficha de outro jogo levaria à regra errada.
   */
  ligaNaConfiguracao(jogoId: number): boolean {
    return jogoId === this.currentGameService.currentGameId() && this.ehMestreNoJogo(jogoId);
  }

  /** Antes de abrir a configuração: o jogo da ficha, como Mestre */
  irParaConfiguracaoDoJogo(jogoId: number): void {
    const mestre = this.contextService.contextOptions().find((o) => o.key === `${jogoId}-MESTRE`);
    if (mestre) this.contextService.selecionar(mestre);
    else this.currentGameService.selectGame(jogoId); // ADMIN sem participação
  }

  hasJogo(ficha: Ficha): boolean {
    return !!ficha.jogoId;
  }
}
