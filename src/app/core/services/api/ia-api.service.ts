import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '@env/environment';
import {
  ChaveIa, ConexaoIa, CriarChaveIa, EscolhaAutorizacaoIa, EstadoIa, PedidoAutorizacaoIa,
} from '@core/models/ia.model';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** A tela mostra o erro no lugar dele; sessão vencida continua levando ao login. */
const erroNaTela = () => ({
  context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true),
});

/** Conexões de IA e o interruptor geral. A chave criada só passa por aqui, nunca fica. */
@Injectable({ providedIn: 'root' })
export class IaApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  private readonly estado = signal<EstadoIa | null>(null);
  /** Decide a entrada no menu da conta. Sem resposta do servidor, fica escondida. */
  readonly ligada = computed(() => !!this.estado()?.ligada);

  /** Para o menu: é acessório, então a falha não avisa. */
  atualizarEstado(): void {
    this.http.get<EstadoIa>(`${this.base}/ia/estado`, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    }).subscribe({ next: (e) => this.estado.set(e), error: () => undefined });
  }

  verEstado(): Observable<EstadoIa> {
    return this.http.get<EstadoIa>(`${this.base}/ia/estado`, erroNaTela()).pipe(tap((e) => this.estado.set(e)));
  }

  listar(): Observable<ConexaoIa[]> {
    return this.http.get<ConexaoIa[]>(`${this.base}/ia/conexoes`, erroNaTela());
  }

  criarChave(jogoId: number, pedido: CriarChaveIa): Observable<ChaveIa> {
    return this.http.post<ChaveIa>(`${this.base}/jogos/${jogoId}/ia/conexoes/chave`, pedido, erroNaTela());
  }

  desconectar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/ia/conexoes/${id}`);
  }

  verPedido(clienteId: string, state: string): Observable<PedidoAutorizacaoIa> {
    return this.http.get<PedidoAutorizacaoIa>(`${this.base}/ia/autorizacoes`, {
      ...erroNaTela(), params: { client_id: clienteId, state },
    });
  }

  /** Só guarda a escolha. Quem conclui é o `responderPedido`. */
  escolherNoPedido(escolha: EscolhaAutorizacaoIa): Observable<void> {
    return this.http.post<void>(`${this.base}/ia/autorizacoes`, escolha, erroNaTela());
  }

  /**
   * Aceite (um `scope` por escopo) ou recusa (nenhum). Na mesma origem e pedindo JSON: um formulário seria
   * seguido até o site da IA, e a política de segurança do site barra essa ida.
   */
  responderPedido(clienteId: string, state: string, escopos: string[]): Observable<{ destino: string }> {
    const corpo = new URLSearchParams({ client_id: clienteId, state });
    escopos.forEach((escopo) => corpo.append('scope', escopo));
    return this.http.post<{ destino: string }>('/oauth2/authorize', corpo, {
      ...erroNaTela(),
      // Sem dizer, o Angular manda URLSearchParams como JSON, e o servidor recusa
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  }

  verInterruptor(): Observable<EstadoIa> {
    return this.http.get<EstadoIa>(`${this.base}/admin/ia`, erroNaTela()).pipe(tap((e) => this.estado.set(e)));
  }

  ligar(ligada: boolean): Observable<EstadoIa> {
    return this.http.put<EstadoIa>(`${this.base}/admin/ia`, { ligada }).pipe(tap((e) => this.estado.set(e)));
  }
}
