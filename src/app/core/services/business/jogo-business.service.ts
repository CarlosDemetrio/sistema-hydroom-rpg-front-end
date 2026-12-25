import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, defer, forkJoin, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { AuthService } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { JogoResumo, Jogo, MeuJogo, DuplicarJogoResponse } from '@core/models/jogo.model';
import { CreateJogoDto, DuplicarJogoDto, UpdateJogoDto } from '@core/models/dtos/jogo.dto';

/**
 * Jogo Business Service
 *
 * Responsabilidades:
 * - Lógica de negócio de Jogos
 * - Chama API Service
 * - Atualiza Store
 * - Depois de criar, editar ou excluir, recarrega a lista e o usuário (/usuarios/me),
 *   de onde saem os contextos do cabeçalho
 *
 * NÃO tem:
 * - Coordenação com outros services (isso é do Facade)
 * - Lógica de UI (isso é do Component)
 */
@Injectable({
  providedIn: 'root'
})
export class JogoBusinessService {
  private jogosStore = inject(JogosStore);
  private jogosApi = inject(JogosApiService);
  private auth = inject(AuthService);
  private currentGameService = inject(CurrentGameService);
  private router = inject(Router);
  /** O último `GET /jogos`, para quem abre junto com ele. */
  private ultimo: { navegacao?: number; pedido: Observable<JogoResumo[]> } | null = null;

  // Exposed state
  jogos = this.jogosStore.jogos;
  loading = this.jogosStore.loading;
  error = this.jogosStore.error;

  // ============================================
  // LOAD
  // ============================================

  /**
   * Sem opções, sempre pede de novo. `reaproveitar`: usa o pedido (em voo ou concluído)
   * da mesma navegação; com `daAnterior`, o da que redirecionou para esta.
   */
  loadJogos(opcoes: { reaproveitar?: boolean; daAnterior?: boolean } = {}): Observable<JogoResumo[]> {
    return defer(() => {
      const navegacao = (this.router.currentNavigation?.() ?? this.router.lastSuccessfulNavigation?.())?.id;
      const ultimo = this.ultimo;
      if (opcoes.reaproveitar && ultimo && (opcoes.daAnterior || ultimo.navegacao === navegacao)) {
        ultimo.navegacao = navegacao;
        // O pedido alheio falhou: este faz o seu
        return ultimo.pedido.pipe(catchError(() => this.loadJogos()));
      }
      const pedido: Observable<JogoResumo[]> = this.jogosApi.listJogos().pipe(
        tap({
          next: jogos => this.jogosStore.setJogos(jogos),
          error: () => {
            if (this.ultimo?.pedido === pedido) this.ultimo = null;
          },
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.ultimo = { navegacao, pedido };
      return pedido;
    });
  }

  loadMeusJogos(): Observable<MeuJogo[]> {
    return this.jogosApi.listMeusJogos();
  }

  getJogo(id: number): Observable<Jogo> {
    return this.jogosApi.getJogo(id);
  }

  // ============================================
  // CRUD
  // ============================================

  createJogo(dto: CreateJogoDto): Observable<Jogo> {
    return this.jogosApi.createJogo(dto).pipe(
      switchMap(jogo => this.recarregar().pipe(map(() => jogo))),
      tap(jogo => this.currentGameService.selectGame(jogo.id))
    );
  }

  /** Não escolhe o jogo atual: quem faz isso é a rota, ao abrir a cópia. */
  duplicarJogo(id: number, dto: DuplicarJogoDto): Observable<DuplicarJogoResponse> {
    return this.jogosApi.duplicarJogo(id, dto).pipe(
      switchMap(novo => this.recarregar().pipe(map(() => novo)))
    );
  }

  updateJogo(id: number, dto: UpdateJogoDto): Observable<Jogo> {
    return this.jogosApi.updateJogo(id, dto).pipe(
      switchMap(jogo => this.recarregar().pipe(map(() => jogo)))
    );
  }

  deleteJogo(id: number): Observable<void> {
    return this.jogosApi.deleteJogo(id).pipe(
      tap(() => {
        this.jogosStore.removeJogo(id);
        if (this.currentGameService.currentGameId() === id) {
          this.currentGameService.clearGame();
        }
      }),
      switchMap(() => this.recarregar()),
      tap(() => {
        this.esquecerParticipacao(id);
        this.currentGameService.reconcileSelection();
      })
    );
  }

  /** O jogo já foi gravado: falha ao recarregar não pode virar erro da operação. */
  recarregar(): Observable<void> {
    return forkJoin([
      this.loadJogos().pipe(catchError(() => of(null))),
      this.auth.getUserInfo().pipe(catchError(() => of(null))),
    ]).pipe(map(() => undefined));
  }

  /** O back pode ainda listar a participação do jogo excluído, ou falhar por causa dela. */
  private esquecerParticipacao(jogoId: number): void {
    const usuario = this.auth.currentUser();
    if (usuario?.jogos?.some(j => j.jogoId === jogoId)) {
      this.auth.setCurrentUser({ ...usuario, jogos: usuario.jogos.filter(j => j.jogoId !== jogoId) });
    }
  }
}
