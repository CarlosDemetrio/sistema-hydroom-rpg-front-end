import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { AuthService } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { JogoResumo, Jogo, MeuJogo } from '@core/models/jogo.model';
import { CreateJogoDto, UpdateJogoDto } from '@core/models/dtos/jogo.dto';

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

  // Exposed state
  jogos = this.jogosStore.jogos;
  loading = this.jogosStore.loading;
  error = this.jogosStore.error;

  // ============================================
  // LOAD
  // ============================================

  loadJogos(): Observable<JogoResumo[]> {
    return this.jogosApi.listJogos().pipe(
      tap(jogos => this.jogosStore.setJogos(jogos))
    );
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
  private recarregar(): Observable<void> {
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
