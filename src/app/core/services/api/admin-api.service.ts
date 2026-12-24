import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

export interface UsuarioAdmin {
  id: number;
  nome: string;
  email: string;
  imagemUrl?: string;
  tipoUsuario: 'USUARIO' | 'ADMIN' | null;
  role: 'MESTRE' | 'JOGADOR';
  status: 'ATIVO' | 'BANIDO';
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
}

/**
 * API Service para administração de usuários.
 *
 * Endpoints do backend (todos sob /api/v1/admin):
 * - GET  /admin/usuarios?page=&size=&search=&tipoUsuario=  — listar com paginação e filtros
 * - PUT  /admin/usuarios/{id}/tipo-usuario                 — alterar tipo/role do usuário
 * - PUT  /admin/usuarios/{id}/status                       — banir ou desbanir usuário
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
      params = params.set('tipoUsuario', tipoUsuario);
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
  alterarStatus(id: number, status: 'ATIVO' | 'BANIDO'): Observable<UsuarioAdmin> {
    const body: AlterarStatusRequest = { status };
    return this.http.put<UsuarioAdmin>(`${this.baseUrl}/${id}/status`, body);
  }
}
