import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/**
 * API Service para contexto de simulação do Mestre como Jogador.
 *
 * Endpoints do backend:
 * - POST   /api/v1/jogos/{jogoId}/participantes/entrar-como-jogador  — cria JP(JOGADOR, APROVADO) idempotente
 * - DELETE /api/v1/jogos/{jogoId}/participantes/sair-como-jogador    — soft-delete do JP(JOGADOR)
 */
@Injectable({ providedIn: 'root' })
export class JogoContextoApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/jogos`;

  /**
   * POST /api/v1/jogos/{jogoId}/participantes/entrar-como-jogador
   * Cria um JogoParticipante(JOGADOR, APROVADO) para o Mestre atual no jogo.
   * Responde 409 se ele já participa como Jogador. Fora do toast global: quem chama avisa.
   */
  entrarComoJogador(jogoId: number): Observable<void> {
    return this.http.post<void>(
      `${this.baseUrl}/${jogoId}/participantes/entrar-como-jogador`,
      {},
      { withCredentials: true, context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) }
    );
  }

  /**
   * DELETE /api/v1/jogos/{jogoId}/participantes/sair-como-jogador
   * Soft-deleta o JP(JOGADOR) do Mestre atual. A role MESTRE é mantida.
   */
  sairComoJogador(jogoId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/${jogoId}/participantes/sair-como-jogador`,
      { withCredentials: true }
    );
  }
}
