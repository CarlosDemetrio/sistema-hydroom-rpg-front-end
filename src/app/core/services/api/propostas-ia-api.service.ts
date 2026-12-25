import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { PaginaDePropostas, PropostaIa } from '@core/models/proposta-ia.model';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** A tela mostra o erro no lugar dele; sessão vencida continua levando ao login. */
const erroNaTela = () => ({
  context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true),
});

/** Mudanças que a IA propôs: conferir, aplicar, recusar e desfazer. Quem cria é a IA, fora daqui. */
@Injectable({ providedIn: 'root' })
export class PropostasIaApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  listar(jogoId: number, pagina: number, tamanho: number): Observable<PaginaDePropostas> {
    return this.http.get<PaginaDePropostas>(`${this.base}/jogos/${jogoId}/ia/propostas`, {
      ...erroNaTela(), params: { page: pagina, size: tamanho },
    });
  }

  buscar(id: number): Observable<PropostaIa> {
    return this.http.get<PropostaIa>(`${this.base}/ia/propostas/${id}`, erroNaTela());
  }

  aplicar(id: number, confirmaExclusoes: boolean): Observable<PropostaIa> {
    return this.http.post<PropostaIa>(`${this.base}/ia/propostas/${id}/aplicar`, { confirmaExclusoes }, erroNaTela());
  }

  recusar(id: number): Observable<PropostaIa> {
    return this.http.post<PropostaIa>(`${this.base}/ia/propostas/${id}/recusar`, {}, erroNaTela());
  }

  /** Não desfaz: devolve a proposta inversa, para conferir e aplicar. */
  proporDesfazer(jogoId: number): Observable<PropostaIa> {
    return this.http.post<PropostaIa>(`${this.base}/jogos/${jogoId}/ia/propostas/desfazer`, {}, erroNaTela());
  }
}
