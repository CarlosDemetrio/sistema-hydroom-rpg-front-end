import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

export interface SessaoDoJogo {
  /** Volta no pedido de encerrar: já encerrada por outro, não encerra duas vezes */
  atual: number;
  perdeNoFim: boolean;
  ultima: { id: number; criadoEm: string } | null;
  sobras: { fichaId: number; nome: string; dadoNome: string; quantidade: number }[];
  /** Alguém da mesa já renasceu; servidor mais antigo não manda */
  temRenascido?: boolean;
}

/** A sessão de jogo da mesa (só MESTRE). O erro é de quem chama. */
@Injectable({ providedIn: 'root' })
export class SessaoApiService {
  private readonly http = inject(HttpClient);

  buscar(jogoId: number): Observable<SessaoDoJogo> {
    return this.http.get<SessaoDoJogo>(this.url(jogoId), this.silencioso());
  }

  encerrar(jogoId: number, atual: number): Observable<SessaoDoJogo> {
    return this.http.post<SessaoDoJogo>(`${this.url(jogoId)}/encerrar`, { atual }, this.silencioso());
  }

  reabrir(jogoId: number, id: number): Observable<SessaoDoJogo> {
    return this.http.delete<SessaoDoJogo>(`${this.url(jogoId)}/${id}`, this.silencioso());
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/sessao`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
