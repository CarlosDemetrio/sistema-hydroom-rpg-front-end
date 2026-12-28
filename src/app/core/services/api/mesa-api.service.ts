import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import type {
  ChamarRequest, Dano, DanoRequest, EstadoDaMesa, JogadaAVista, Jogada, JogarRequest, MesaAnterior, PaginaDeJogadas,
  VisibilidadeJogada,
} from '@core/models/mesa.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** A mesa online de um jogo. O erro é de quem chama. */
@Injectable({ providedIn: 'root' })
export class MesaApiService {
  private readonly http = inject(HttpClient);

  estado(jogoId: number): Observable<EstadoDaMesa> {
    return this.http.get<EstadoDaMesa>(this.url(jogoId), this.silencioso());
  }

  abrir(jogoId: number): Observable<EstadoDaMesa> {
    return this.post(jogoId, '/abrir');
  }

  encerrar(jogoId: number): Observable<EstadoDaMesa> {
    return this.post(jogoId, '/encerrar');
  }

  rolagemLivre(jogoId: number, livre: boolean): Observable<EstadoDaMesa> {
    return this.http.put<EstadoDaMesa>(`${this.url(jogoId)}/rolagem-livre`, { livre }, this.silencioso());
  }

  entrar(jogoId: number, fichaId?: number): Observable<EstadoDaMesa> {
    return this.post(jogoId, '/entrar', { fichaId });
  }

  sair(jogoId: number): Observable<void> {
    return this.post(jogoId, '/sair');
  }

  anteriores(jogoId: number): Observable<MesaAnterior[]> {
    return this.http.get<MesaAnterior[]>(`${this.url(jogoId)}/anteriores`, this.silencioso());
  }

  jogadas(jogoId: number, filtro: { antesDe?: string; mesa?: string } = {}): Observable<PaginaDeJogadas> {
    const params: Record<string, string> = {};
    if (filtro.antesDe) params['antesDe'] = filtro.antesDe;
    if (filtro.mesa) params['mesa'] = filtro.mesa;
    return this.http.get<PaginaDeJogadas>(`${this.url(jogoId)}/jogadas`, { ...this.silencioso(), params });
  }

  jogar(jogoId: number, pedido: JogarRequest): Observable<Jogada> {
    return this.post(jogoId, '/jogadas', pedido);
  }

  mostrar(jogoId: number, id: string, visibilidade: VisibilidadeJogada): Observable<JogadaAVista> {
    return this.post(jogoId, `/jogadas/${id}/mostrar`, { visibilidade });
  }

  anular(jogoId: number, id: string, motivo: string): Observable<JogadaAVista> {
    return this.post(jogoId, `/jogadas/${id}/anular`, { motivo });
  }

  chamar(jogoId: number, pedido: ChamarRequest): Observable<EstadoDaMesa> {
    return this.post(jogoId, '/pedidos', pedido);
  }

  cancelarPedido(jogoId: number, id: string): Observable<EstadoDaMesa> {
    return this.post(jogoId, `/pedidos/${id}/cancelar`);
  }

  agoraNao(jogoId: number, id: string, fichaId: number): Observable<void> {
    return this.post(jogoId, `/pedidos/${id}/agora-nao`, { fichaId });
  }

  queroRolar(jogoId: number, quer: boolean): Observable<void> {
    return this.http.put<void>(`${this.url(jogoId)}/quero-rolar`, { quer }, this.silencioso());
  }

  aplicarDano(jogoId: number, pedido: DanoRequest): Observable<Dano> {
    return this.post(jogoId, '/danos', pedido);
  }

  desfazerDano(jogoId: number, id: string, acaoId: string): Observable<Dano> {
    return this.post(jogoId, `/danos/${id}/desfazer`, { acaoId });
  }

  private post<T>(jogoId: number, caminho: string, corpo: unknown = {}): Observable<T> {
    return this.http.post<T>(`${this.url(jogoId)}${caminho}`, corpo, this.silencioso());
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/mesa`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
