import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

export interface AcaoInfluencia {
  nome: string;
  /** Positivo é ganho; negativo, perda */
  pontos: number;
}

export interface ConfigInfluencia {
  acoes: AcaoInfluencia[];
  maximoGanho: number;
  maximoPerda: number;
  pontosPorNivel: number;
  nivelInicial: number;
  jogadorVe: boolean;
}

export interface NivelInfluencia {
  fichaId: number;
  nome: string;
  nivel: number;
  faixa: string;
  significado: string;
  privilegios: string[];
}

export interface PersonagemInfluencia extends NivelInfluencia {
  sobra: number;
}

export interface LancamentoInfluencia {
  id: number;
  fichaId: number;
  nome: string;
  data: string;
  acoes: AcaoInfluencia[];
  pontos: number;
  participou: boolean;
  desfeito: boolean;
}

export interface PainelInfluencia {
  config: ConfigInfluencia;
  personagens: PersonagemInfluencia[];
  grupo: { nivel: number; data: string; participantes: number; estado: string; efeito: string; xp: string } | null;
  lancamentos: LancamentoInfluencia[];
}

export interface SessaoInfluencia {
  data: string;
  personagens: { fichaId: number; acoes: string[]; participou: boolean }[];
}

/** Influência do jogo. O erro é de quem chama. */
@Injectable({ providedIn: 'root' })
export class InfluenciaApiService {
  private readonly http = inject(HttpClient);

  painel(jogoId: number): Observable<PainelInfluencia> {
    return this.http.get<PainelInfluencia>(this.url(jogoId), this.silencioso());
  }

  /** Vazio quando o Mestre não deixa o jogador ver */
  minha(jogoId: number): Observable<NivelInfluencia[]> {
    return this.http.get<NivelInfluencia[]>(`${this.url(jogoId)}/minha`, this.silencioso());
  }

  salvarConfig(jogoId: number, config: ConfigInfluencia): Observable<PainelInfluencia> {
    return this.http.put<PainelInfluencia>(`${this.url(jogoId)}/config`, config, this.silencioso());
  }

  fecharSessao(jogoId: number, sessao: SessaoInfluencia): Observable<PainelInfluencia> {
    return this.http.post<PainelInfluencia>(`${this.url(jogoId)}/sessoes`, sessao, this.silencioso());
  }

  corrigir(jogoId: number, id: number, mudanca: { acoes: string[]; participou: boolean }): Observable<PainelInfluencia> {
    return this.http.put<PainelInfluencia>(`${this.url(jogoId)}/lancamentos/${id}`, mudanca, this.silencioso());
  }

  desfazer(jogoId: number, id: number): Observable<PainelInfluencia> {
    return this.http.delete<PainelInfluencia>(`${this.url(jogoId)}/lancamentos/${id}`, this.silencioso());
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/influencia`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
