import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { CriarFichaHabilidadeDto, FichaHabilidade, HabilidadePropriaDto, ProgressaoHabilidades } from '@core/models/ficha-habilidade.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** Criar e atualizar não passam pelo interceptor: o erro fica no diálogo */
@Injectable({ providedIn: 'root' })
export class FichaHabilidadeService {
  private readonly http = inject(HttpClient);

  private url(fichaId: number): string {
    return `${environment.apiUrl}/fichas/${fichaId}/habilidades`;
  }

  private semAviso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }

  listar(fichaId: number): Observable<FichaHabilidade[]> {
    return this.http.get<FichaHabilidade[]>(this.url(fichaId));
  }

  progressao(fichaId: number): Observable<ProgressaoHabilidades> {
    return this.http.get<ProgressaoHabilidades>(`${this.url(fichaId)}/progressao`, this.semAviso());
  }

  criar(fichaId: number, dto: CriarFichaHabilidadeDto): Observable<FichaHabilidade> {
    return this.http.post<FichaHabilidade>(this.url(fichaId), dto, this.semAviso());
  }

  atualizar(fichaId: number, id: number, dto: HabilidadePropriaDto): Observable<FichaHabilidade> {
    return this.http.put<FichaHabilidade>(`${this.url(fichaId)}/${id}`, dto, this.semAviso());
  }

  remover(fichaId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(fichaId)}/${id}`);
  }
}
