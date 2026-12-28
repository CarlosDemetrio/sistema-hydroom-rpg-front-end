import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';
import { PontosDaFicha } from '@core/models/ficha.model';

export interface EtapaNpc {
  renascimentos: number;
  ascensoes: number;
}

export interface CelulaTabelaNpc {
  atributos: number;
  gloria: number;
  atributosPadrao: number;
  gloriaPadrao: number;
}

export interface LinhaTabelaNpc {
  nivel: number;
  /** Na ordem das etapas */
  celulas: CelulaTabelaNpc[];
}

export interface TabelaNpc {
  etapas: EtapaNpc[];
  linhas: LinhaTabelaNpc[];
}

export interface CelulaNpcPedida extends EtapaNpc {
  nivel: number;
  /** Nulo: volta ao padrão */
  atributos: number | null;
  gloria: number | null;
}

export interface MudancaTabelaNpc {
  celulas?: CelulaNpcPedida[];
  voltarAoPadrao?: boolean;
}

export interface EscolhaNpc extends EtapaNpc {
  nivel: number;
  /** Sem ela, só `pontos` vem preenchido */
  dificuldadeId?: number;
  racaId?: number;
  classeId?: number;
}

export interface ValoresNpc {
  xpNecessaria: number;
  segueTabela: boolean;
  atributoVidaId: number | null;
  atributos: { atributoConfigId: number; valor: number }[];
  gloria: { bonusConfigId: number; valor: number }[];
  pontos?: PontosDaFicha | null;
  /** Servidor antigo não manda os dois */
  vidaInicial?: number;
  ameaca?: number;
}

export function nomeDaEtapa(renascimentos: number, ascensoes: number): string {
  if (ascensoes > 0) return `${ascensoes}ª ascensão`;
  return renascimentos > 0 ? `${renascimentos}º renascimento` : 'Sem renascimento';
}

/** A tabela de NPC do jogo e os valores que ela sugere. O erro é de quem chama. */
@Injectable({ providedIn: 'root' })
export class NpcTabelaApiService {
  private readonly http = inject(HttpClient);

  tabela(jogoId: number): Observable<TabelaNpc> {
    return this.http.get<TabelaNpc>(this.url(jogoId, 'npc-tabela'), this.silencioso());
  }

  salvar(jogoId: number, mudanca: MudancaTabelaNpc): Observable<TabelaNpc> {
    return this.http.put<TabelaNpc>(this.url(jogoId, 'npc-tabela'), mudanca, this.silencioso());
  }

  valores(jogoId: number, escolha: EscolhaNpc): Observable<ValoresNpc> {
    const params = new HttpParams({ fromObject: { ...escolha } });
    return this.http.get<ValoresNpc>(this.url(jogoId, 'npc-valores'), { ...this.silencioso(), params });
  }

  private url(jogoId: number, recurso: string): string {
    return `${environment.apiUrl}/jogos/${jogoId}/regras/${recurso}`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
