import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { Cena, Cenas, GrupoNpcDto } from '@core/models/cena.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** NPCs em cena e grupos (Mestre). Sem o aviso global: quem chama mostra o erro no lugar. */
@Injectable({ providedIn: 'root' })
export class CenaApiService {
  private readonly http = inject(HttpClient);

  ler(jogoId: number): Observable<Cena> {
    return this.http.get<Cena>(this.url(jogoId, 'cena'), this.opcoes());
  }

  porNpcs(jogoId: number, fichaIds: number[], emCena: boolean): Observable<Cena> {
    return this.http.put<Cena>(this.url(jogoId, 'cena/npcs'), { fichaIds, emCena }, this.opcoes());
  }

  cenas(jogoId: number): Observable<Cenas> {
    return this.http.get<Cenas>(this.url(jogoId, 'cenas'), this.opcoes());
  }

  criarCena(jogoId: number, nome: string): Observable<Cenas> {
    return this.http.post<Cenas>(this.url(jogoId, 'cenas'), { nome }, this.opcoes());
  }

  renomearCena(jogoId: number, cenaId: number, nome: string): Observable<Cenas> {
    return this.http.put<Cenas>(this.url(jogoId, `cenas/${cenaId}`), { nome }, this.opcoes());
  }

  apagarCena(jogoId: number, cenaId: number): Observable<Cenas> {
    return this.http.delete<Cenas>(this.url(jogoId, `cenas/${cenaId}`), this.opcoes());
  }

  /** `cenaId` nulo tira de cena */
  mover(jogoId: number, fichaIds: number[], cenaId: number | null): Observable<Cenas> {
    return this.http.put<Cenas>(this.url(jogoId, 'cenas/mover'), { fichaIds, cenaId }, this.opcoes());
  }

  criarGrupo(jogoId: number, dto: GrupoNpcDto): Observable<Cena> {
    return this.http.post<Cena>(this.url(jogoId, 'npc-grupos'), dto, this.opcoes());
  }

  editarGrupo(jogoId: number, grupoId: number, dto: GrupoNpcDto): Observable<Cena> {
    return this.http.put<Cena>(this.url(jogoId, `npc-grupos/${grupoId}`), dto, this.opcoes());
  }

  apagarGrupo(jogoId: number, grupoId: number): Observable<Cena> {
    return this.http.delete<Cena>(this.url(jogoId, `npc-grupos/${grupoId}`), this.opcoes());
  }

  porGrupo(jogoId: number, grupoId: number, emCena: boolean): Observable<Cena> {
    return this.http.put<Cena>(this.url(jogoId, `npc-grupos/${grupoId}/cena`), { emCena }, this.opcoes());
  }

  private url(jogoId: number, caminho: string): string {
    return `${environment.apiUrl}/jogos/${jogoId}/${caminho}`;
  }

  private opcoes() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
