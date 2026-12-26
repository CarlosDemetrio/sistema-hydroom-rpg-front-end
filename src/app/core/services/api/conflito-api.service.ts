import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  ConfigConflito, Conflito, GrupoDaLuta, ListaConflitos, PedidoConflito, PreviaConflito,
  RegrasDaLuta, RelatoConflito,
} from '@core/models/conflito.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** Conflitos entre NPCs. O erro é de quem chama. */
@Injectable({ providedIn: 'root' })
export class ConflitoApiService {
  private readonly http = inject(HttpClient);

  previa(jogoId: number, pedido: PedidoConflito): Observable<PreviaConflito> {
    return this.http.post<PreviaConflito>(`${this.url(jogoId)}/previa`, pedido, this.silencioso());
  }

  lutar(jogoId: number, pedido: PedidoConflito): Observable<Conflito> {
    return this.http.post<Conflito>(this.url(jogoId), pedido, this.silencioso());
  }

  listar(jogoId: number, busca: string, pagina: number): Observable<ListaConflitos> {
    let params = new HttpParams().set('pagina', pagina);
    if (busca) params = params.set('busca', busca);
    return this.http.get<ListaConflitos>(this.url(jogoId), { ...this.silencioso(), params });
  }

  buscar(jogoId: number, id: number): Observable<Conflito> {
    return this.http.get<Conflito>(`${this.url(jogoId)}/${id}`, this.silencioso());
  }

  relato(jogoId: number, id: number, pagina: number): Observable<RelatoConflito> {
    return this.http.get<RelatoConflito>(`${this.url(jogoId)}/${id}/relato`,
      { ...this.silencioso(), params: new HttpParams().set('pagina', pagina) });
  }

  aplicar(jogoId: number, id: number): Observable<Conflito> {
    return this.http.post<Conflito>(`${this.url(jogoId)}/${id}/aplicar`, null, this.silencioso());
  }

  desfazer(jogoId: number, id: number): Observable<Conflito> {
    return this.http.post<Conflito>(`${this.url(jogoId)}/${id}/desfazer`, null, this.silencioso());
  }

  apagar(jogoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(jogoId)}/${id}`, this.silencioso());
  }

  regras(jogoId: number): Observable<RegrasDaLuta> {
    return this.http.get<RegrasDaLuta>(`${this.url(jogoId)}/config`, this.silencioso());
  }

  salvarRegras(jogoId: number, config: ConfigConflito): Observable<RegrasDaLuta> {
    return this.http.put<RegrasDaLuta>(`${this.url(jogoId)}/config`, config, this.silencioso());
  }

  grupos(jogoId: number): Observable<GrupoDaLuta[]> {
    return this.http
      .get<{ grupos: GrupoDaLuta[] }>(`${environment.apiUrl}/jogos/${jogoId}/cena`, this.silencioso())
      .pipe(map((cena) => cena.grupos));
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/conflitos`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
