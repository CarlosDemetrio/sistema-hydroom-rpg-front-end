import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  FichaResumo,
  ProspeccaoUsoResponse,
  ConcederProspeccaoRequest,
  UsarProspeccaoRequest,
} from '@core/models/ficha.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** Quanto a ficha tem de um dado: GET /fichas/{id}/prospeccao */
export interface ProspeccaoSaldo {
  dadoProspeccaoConfigId: number;
  dadoNome: string;
  numeroFaces: number;
  quantidade: number;
  /** Parte da quantidade que veio do 20 nesta sessão */
  daSessao?: number;
  ganhasNaSessao?: number;
  /** Só no dado da etapa atual, com o 20 valendo */
  maximoNaSessao?: number | null;
}

/** Um 20 registrado na sessão atual */
export interface ProspeccaoGanho {
  id: number;
  dadoNome: string;
  criadoEm: string;
  desfeito: boolean;
}

/** Leituras em segundo plano: quem mostra o erro é a própria seção, sem aviso a cada tentativa */
const silencioso = () => ({ context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) });

/**
 * API Service para prospecção semântica de fichas.
 *
 * Endpoints do backend:
 * - POST   /api/v1/fichas/{id}/prospeccao/conceder              — conceder dados (MESTRE)
 * - POST   /api/v1/fichas/{id}/prospeccao/usar                  — registrar uso (MESTRE+JOGADOR)
 * - PATCH  /api/v1/fichas/{id}/prospeccao/usos/{usoId}/confirmar — confirmar uso (MESTRE)
 * - PATCH  /api/v1/fichas/{id}/prospeccao/usos/{usoId}/reverter  — reverter uso (MESTRE)
 * - GET    /api/v1/fichas/{id}/prospeccao/usos                  — listar usos (MESTRE+JOGADOR)
 * - GET    /api/v1/jogos/{jogoId}/prospeccao/pendentes          — listar pendentes do jogo (MESTRE)
 */
@Injectable({ providedIn: 'root' })
export class ProspeccaoApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/fichas`;
  private readonly jogosUrl = `${environment.apiUrl}/jogos`;

  /**
   * POST /api/v1/fichas/{id}/prospeccao/conceder
   * Concede dados de prospecção a uma ficha. Retorna o resumo atualizado da ficha.
   */
  conceder(fichaId: number, req: ConcederProspeccaoRequest): Observable<FichaResumo> {
    return this.http.post<FichaResumo>(
      `${this.baseUrl}/${fichaId}/prospeccao/conceder`,
      req,
    );
  }

  /**
   * POST /api/v1/fichas/{id}/prospeccao/usar
   * Registra o uso de um dado de prospecção. Decrementa a quantidade e cria registro PENDENTE.
   */
  usar(fichaId: number, req: UsarProspeccaoRequest): Observable<ProspeccaoUsoResponse> {
    return this.http.post<ProspeccaoUsoResponse>(
      `${this.baseUrl}/${fichaId}/prospeccao/usar`,
      req,
    );
  }

  /**
   * PATCH /api/v1/fichas/{id}/prospeccao/usos/{usoId}/confirmar
   * Confirma um uso PENDENTE. Apenas MESTRE.
   */
  confirmar(fichaId: number, usoId: number): Observable<ProspeccaoUsoResponse> {
    return this.http.patch<ProspeccaoUsoResponse>(
      `${this.baseUrl}/${fichaId}/prospeccao/usos/${usoId}/confirmar`,
      {},
    );
  }

  /**
   * PATCH /api/v1/fichas/{id}/prospeccao/usos/{usoId}/reverter
   * Reverte um uso PENDENTE e restaura a quantidade. Apenas MESTRE.
   */
  reverter(fichaId: number, usoId: number): Observable<ProspeccaoUsoResponse> {
    return this.http.patch<ProspeccaoUsoResponse>(
      `${this.baseUrl}/${fichaId}/prospeccao/usos/${usoId}/reverter`,
      {},
    );
  }

  /** GET /api/v1/fichas/{id}/prospeccao — quantidades por dado */
  listarSaldo(fichaId: number): Observable<ProspeccaoSaldo[]> {
    return this.http.get<ProspeccaoSaldo[]>(`${this.baseUrl}/${fichaId}/prospeccao`, silencioso());
  }

  /**
   * GET /api/v1/fichas/{id}/prospeccao/usos
   * Lista todos os usos de prospecção da ficha. Mestre vê todos; Jogador vê os próprios.
   */
  listarUsos(fichaId: number): Observable<ProspeccaoUsoResponse[]> {
    return this.http.get<ProspeccaoUsoResponse[]>(
      `${this.baseUrl}/${fichaId}/prospeccao/usos`,
      silencioso(),
    );
  }

  /** POST .../prospeccao/vinte: repetir a chave não soma de novo. O erro é de quem chama. */
  vinte(fichaId: number, chave: string): Observable<ProspeccaoSaldo[]> {
    return this.http.post<ProspeccaoSaldo[]>(`${this.baseUrl}/${fichaId}/prospeccao/vinte`, { chave }, silencioso());
  }

  /** GET .../prospeccao/ganhos — os 20 da sessão atual */
  ganhos(fichaId: number): Observable<ProspeccaoGanho[]> {
    return this.http.get<ProspeccaoGanho[]>(`${this.baseUrl}/${fichaId}/prospeccao/ganhos`, silencioso());
  }

  desfazerGanho(fichaId: number, ganhoId: number): Observable<ProspeccaoSaldo[]> {
    return this.http.delete<ProspeccaoSaldo[]>(
      `${this.baseUrl}/${fichaId}/prospeccao/ganhos/${ganhoId}`,
      silencioso(),
    );
  }

  /**
   * GET /api/v1/jogos/{jogoId}/prospeccao/pendentes
   * Lista todos os usos PENDENTES do jogo. Apenas MESTRE.
   */
  listarPendentesJogo(jogoId: number): Observable<ProspeccaoUsoResponse[]> {
    return this.http.get<ProspeccaoUsoResponse[]>(
      `${this.jogosUrl}/${jogoId}/prospeccao/pendentes`,
    );
  }
}
