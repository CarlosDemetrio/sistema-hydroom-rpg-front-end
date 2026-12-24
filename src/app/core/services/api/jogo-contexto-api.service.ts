import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

/**
 * API Service para contexto de simulação do Mestre como Jogador.
 *
 * Endpoints do backend:
 * - POST   /api/v1/jogos/{jogoId}/entrar-como-jogador  — cria JP(JOGADOR, APROVADO) idempotente
 * - DELETE /api/v1/jogos/{jogoId}/sair-como-jogador    — soft-delete do JP(JOGADOR)
 */
@Injectable({ providedIn: 'root' })
export class JogoContextoApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/jogos`;

  /**
   * POST /api/v1/jogos/{jogoId}/entrar-como-jogador
   * Cria um JogoParticipante(JOGADOR, APROVADO) para o Mestre atual no jogo.
   * Idempotente: retorna 200 se já existir (ou 409 se já participante ativo).
   */
  entrarComoJogador(jogoId: number): Observable<void> {
    return this.http.post<void>(
      `${this.baseUrl}/${jogoId}/entrar-como-jogador`,
      {},
      { withCredentials: true }
    );
  }

  /**
   * DELETE /api/v1/jogos/{jogoId}/sair-como-jogador
   * Soft-deleta o JP(JOGADOR) do Mestre atual. A role MESTRE é mantida.
   */
  sairComoJogador(jogoId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/${jogoId}/sair-como-jogador`,
      { withCredentials: true }
    );
  }
}
