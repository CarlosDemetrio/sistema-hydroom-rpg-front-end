import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { catchError, tap } from 'rxjs/operators';
import { environment } from '@env/environment';

export interface JogoMembro {
  jogoId: number;
  jogoNome: string;
  roles: string[];
  statusParticipacao: string;
}

/** Mesmo formato do UsuarioResponse do back (GET /usuarios/me). */
export interface UserInfo {
  id?: number;
  nome: string;
  email: string;
  imagemUrl?: string | null;
  role?: 'MESTRE' | 'JOGADOR';
  tipoUsuario?: 'USUARIO' | 'ADMIN' | null;
  status?: 'ATIVO' | 'BANIDO';
  jogos?: JogoMembro[];
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = environment.apiUrl;
  private backendUrl = environment.backendUrl; // ✅ URL absoluta para OAuth2

  // ✅ SEGURO - Usar Signals ao invés de BehaviorSubject
  private currentUserSignal = signal<UserInfo | null>(null);
  public currentUser = this.currentUserSignal.asReadonly();

  // Computed signals para roles
  public isAuthenticated = computed(() => this.currentUser() !== null);

  // isMestre: ADMIN sempre tem acesso de Mestre; ou role === 'MESTRE' explícita
  public isMestre = computed(() =>
    this.currentUser()?.tipoUsuario === 'ADMIN'
    || this.currentUser()?.role === 'MESTRE'
  );

  // isJogador: role JOGADOR sem ser ADMIN
  public isJogador = computed(() =>
    this.currentUser()?.role === 'JOGADOR'
    && this.currentUser()?.tipoUsuario !== 'ADMIN'
  );

  private _saiu = signal(false);
  /** A pessoa saiu de propósito. Sessão expirada não conta: ela volta para o mesmo jogo. */
  public saiu = this._saiu.asReadonly();

  private http = inject(HttpClient);

  setCurrentUser(user: UserInfo | null) {
    this.currentUserSignal.set(user);
    if (user) this._saiu.set(false);
    // ✅ NÃO salvar em localStorage - estado vem do backend via session cookie
  }

  getCurrentUser(): UserInfo | null {
    return this.currentUser();
  }

  getUserInfo(): Observable<UserInfo> {
    return this.http.get<UserInfo>(`${this.apiUrl}/usuarios/me`, {
      withCredentials: true,
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true)
    }).pipe(
      tap(user => this.setCurrentUser(user))
    );
  }

  login() {
    // Guarda a tela atual para voltar a ela depois do login, sem apagar o destino
    // que o authGuard já salvou nem gravar a própria tela de login.
    const { pathname, search } = window.location;
    if (pathname !== '/login' && !sessionStorage.getItem('REDIRECT_URL')) {
      sessionStorage.setItem('REDIRECT_URL', pathname + search);
    }

    // ✅ FIX: Usar URL absoluta do backend para OAuth2
    // Navegador acessa diretamente localhost:8080, não passa pelo proxy Docker
    // Isso garante que o Host header seja "localhost:8080" e não "backend:8080"
    window.location.href = `${this.backendUrl}/oauth2/authorization/google`;
  }

  /**
   * Tela guardada antes do login, uma vez só. `null` quando não há, quando não é um caminho
   * deste app ou quando só levaria à própria entrada.
   */
  consumirDestino(): string | null {
    const destino = sessionStorage.getItem('REDIRECT_URL');
    sessionStorage.removeItem('REDIRECT_URL');
    if (!destino || !/^\/[^/\\]/.test(destino)) return null;
    return /^\/(login|dashboard|oauth2)(?![\w-])/.test(destino) ? null : destino;
  }

  /** Sessão perdida: guarda para onde voltar depois do login. Quem chama leva ao /login. */
  expirarSessao(destino: string) {
    // Vindo da raiz não há tela a guardar: apagaria a que já estava esperando o login
    if (destino && !/^\/(login|dashboard)?$/.test(destino.split(/[?#]/)[0])) {
      sessionStorage.setItem('REDIRECT_URL', destino);
    }
    this.setCurrentUser(null);
  }

  logout(): Observable<any> {
    const url = `${this.apiUrl}/auth/logout`;

    return this.http.post(url, {}, { withCredentials: true }).pipe(
      // 401: a sessão já tinha acabado, e a pessoa quer sair do mesmo jeito.
      catchError((erro: HttpErrorResponse) => erro.status === 401 ? of(null) : throwError(() => erro)),
      tap(() => {
        sessionStorage.removeItem('REDIRECT_URL');
        this.setCurrentUser(null);
        this._saiu.set(true);
      })
    );
  }
}
