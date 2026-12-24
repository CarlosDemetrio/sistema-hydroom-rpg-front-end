import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { tap } from 'rxjs/operators';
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

  private http = inject(HttpClient);

  setCurrentUser(user: UserInfo | null) {
    this.currentUserSignal.set(user);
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

  logout(): Observable<any> {
    const url = `${this.apiUrl}/auth/logout`;

    return this.http.post(url, {}, { withCredentials: true }).pipe(
      tap(() => {
        this.setCurrentUser(null);
      })
    );
  }
}
