import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { FaixaCarga } from '@core/models/carga.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** Penalidades por excesso de peso. O erro é de quem chama, que o mostra no campo. */
@Injectable({ providedIn: 'root' })
export class FaixasCargaApiService {
  private readonly http = inject(HttpClient);

  listar(jogoId: number): Observable<FaixaCarga[]> {
    return this.http.get<FaixaCarga[]>(this.url(jogoId), this.silencioso());
  }

  /** Vai a lista inteira: o que não for deixa de existir */
  salvar(jogoId: number, faixas: FaixaCarga[]): Observable<FaixaCarga[]> {
    const semNome = faixas.map(({ aPartirDe, penalidades }) => ({
      aPartirDe,
      penalidades: penalidades.map(({ alvo, alvoConfigId, valor }) => ({ alvo, alvoConfigId, valor })),
    }));
    return this.http.put<FaixaCarga[]>(this.url(jogoId), { faixas: semNome }, this.silencioso());
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/regras/faixas-carga`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
