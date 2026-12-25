import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  Carteira,
  Moeda,
  MovimentoDaCarteira,
  PaginaDoExtrato,
  TrocaDeMoedas,
} from '@core/models/carteira.model';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '../../../../environments/environment';

/** As telas do dinheiro mostram o próprio erro: sem aviso genérico, mas o 401 leva ao login. */
@Injectable({ providedIn: 'root' })
export class CarteiraApiService {
  private readonly http = inject(HttpClient);

  private base(fichaId: number): string {
    return `${environment.apiUrl}/fichas/${fichaId}/carteira`;
  }

  private calado() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true) };
  }

  obter(fichaId: number): Observable<Carteira> {
    return this.http.get<Carteira>(this.base(fichaId), this.calado());
  }

  movimentar(fichaId: number, pedido: MovimentoDaCarteira): Observable<Carteira> {
    return this.http.post<Carteira>(`${this.base(fichaId)}/movimentos`, pedido, this.calado());
  }

  trocar(fichaId: number, pedido: TrocaDeMoedas): Observable<Carteira> {
    return this.http.post<Carteira>(`${this.base(fichaId)}/trocas`, pedido, this.calado());
  }

  extrato(fichaId: number, page: number, size: number): Observable<PaginaDoExtrato> {
    return this.http.get<PaginaDoExtrato>(`${this.base(fichaId)}/extrato`, {
      ...this.calado(),
      params: { page, size },
    });
  }

  moedas(jogoId: number): Observable<Moeda[]> {
    return this.http.get<Moeda[]>(`${environment.apiUrl}/configuracoes/moedas`, {
      ...this.calado(),
      params: { jogoId },
    });
  }
}
