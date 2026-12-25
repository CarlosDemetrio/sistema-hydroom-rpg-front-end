import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

export interface UsuarioAdmin {
  id: number;
  nome: string;
  email: string;
  imagemUrl?: string;
  tipoUsuario: 'USUARIO' | 'ADMIN' | null;
  role: 'MESTRE' | 'JOGADOR';
  status: 'ATIVO' | 'BANIDO' | 'PENDENTE';
  criadoEm: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface AlterarTipoUsuarioRequest {
  novoTipo: 'USUARIO' | 'ADMIN';
  novaRole?: 'MESTRE' | 'JOGADOR';
}

export interface AlterarStatusRequest {
  status: 'ATIVO' | 'BANIDO';
  novaRole?: 'MESTRE' | 'JOGADOR';
}

/**
 * API Service para administração de usuários.
 *
 * Endpoints do backend (todos sob /api/v1/admin):
 * - GET  /admin/usuarios?page=&size=&search=&tipo=         — listar com paginação e filtros
 * - PUT  /admin/usuarios/{id}/tipo-usuario                 — alterar tipo/role do usuário
 * - GET  /admin/usuarios/pendentes/contagem                — quantas contas aguardam
 * - PUT  /admin/usuarios/{id}/status                       — aprovar, recusar, banir ou desbanir
 */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/usuarios`;

  /**
   * GET /api/v1/admin/usuarios
   * Lista usuários com paginação, busca por nome/email e filtro por tipo.
   */
  listar(
    page: number,
    size: number,
    search?: string,
    tipoUsuario?: string,
  ): Observable<PageResponse<UsuarioAdmin>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    if (search?.trim()) {
      params = params.set('search', search.trim());
    }
    if (tipoUsuario && tipoUsuario !== 'TODOS') {
      params = params.set('tipo', tipoUsuario);
    }

    return this.http.get<PageResponse<UsuarioAdmin>>(this.baseUrl, { params });
  }

  private readonly _pendentes = signal(0);
  /** Contas aguardando liberação, para o menu do administrador. */
  readonly totalPendentes = this._pendentes.asReadonly();

  /** O contador é acessório: falha não avisa e mantém o último número. */
  atualizarPendentes(): void {
    this.http.get<{ total: number }>(`${this.baseUrl}/pendentes/contagem`, {
      context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true),
    }).subscribe({
      next: ({ total }) => this._pendentes.set(total),
      error: () => undefined,
    });
  }

  /** As contas pendentes, da mais antiga para a mais nova. */
  listarPendentes(search?: string): Observable<PageResponse<UsuarioAdmin>> {
    let params = new HttpParams().set('status', 'PENDENTE').set('page', '0').set('size', '50');
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<PageResponse<UsuarioAdmin>>(this.baseUrl, { params });
  }

  /**
   * PUT /api/v1/admin/usuarios/{id}/tipo-usuario
   * Altera o tipo (USUARIO/ADMIN) e opcionalmente a role (MESTRE/JOGADOR).
   */
  alterarTipoUsuario(
    id: number,
    novoTipo: 'USUARIO' | 'ADMIN',
    novaRole?: 'MESTRE' | 'JOGADOR',
  ): Observable<UsuarioAdmin> {
    const body: AlterarTipoUsuarioRequest = { novoTipo };
    if (novaRole) {
      body.novaRole = novaRole;
    }
    return this.http.put<UsuarioAdmin>(`${this.baseUrl}/${id}/tipo-usuario`, body);
  }

  /**
   * PUT /api/v1/admin/usuarios/{id}/status
   * Bane ou desbane um usuário.
   */
  alterarStatus(id: number, status: 'ATIVO' | 'BANIDO', novaRole?: 'MESTRE' | 'JOGADOR'): Observable<UsuarioAdmin> {
    // O papel só vai na aprovação: fora dela o servidor recusa o campo
    const body: AlterarStatusRequest = { status, ...(novaRole && { novaRole }) };
    return this.http.put<UsuarioAdmin>(`${this.baseUrl}/${id}/status`, body);
  }
}
