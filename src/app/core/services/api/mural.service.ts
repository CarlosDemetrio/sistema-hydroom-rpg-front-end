import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Aviso, TextoDoAviso } from '@models/aviso.model';
import { environment } from '@env/environment';

@Injectable({ providedIn: 'root' })
export class MuralApiService {
  private readonly http = inject(HttpClient);

  listar(jogoId: number): Observable<Aviso[]> {
    return this.http.get<{ avisos: Aviso[] }>(this.url(jogoId)).pipe(map((r) => r.avisos));
  }

  contar(jogoId: number): Observable<number> {
    return this.http.get<{ total: number }>(`${this.url(jogoId)}/novos`).pipe(map((r) => r.total));
  }

  /** `ate`: o maior `publicadoEm` que a tela mostrou. */
  marcarLido(jogoId: number, ate: string): Observable<void> {
    return this.http.post<void>(`${this.url(jogoId)}/lido`, { ate });
  }

  publicar(jogoId: number, aviso: TextoDoAviso & { fixado: boolean }): Observable<Aviso> {
    return this.http.post<Aviso>(this.url(jogoId), aviso);
  }

  editar(jogoId: number, id: number, texto: TextoDoAviso): Observable<Aviso> {
    return this.http.put<Aviso>(`${this.url(jogoId)}/${id}`, texto);
  }

  fixar(jogoId: number, id: number, fixado: boolean): Observable<Aviso> {
    return this.http.put<Aviso>(`${this.url(jogoId)}/${id}/fixado`, { fixado });
  }

  apagar(jogoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(jogoId)}/${id}`);
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/mural`;
  }
}
