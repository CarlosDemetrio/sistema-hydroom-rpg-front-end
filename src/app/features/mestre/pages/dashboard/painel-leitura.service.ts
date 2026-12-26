import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, throwError } from 'rxjs';

import {
  Ficha, FichaEstadoCombate, FichaResumo, FichaVantagemResponse, ProspeccaoUsoResponse,
} from '@core/models/ficha.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { Participante } from '@core/models/participante.model';
import { CondicaoConfig, CondicoesDaFicha } from '@core/models/condicao.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/**
 * Leituras do painel. Saem sem o aviso global: o painel relê sozinho e diz na
 * própria tela quando não conseguiu. Ações do Mestre seguem pelos serviços da API.
 */
@Injectable({ providedIn: 'root' })
export class PainelLeituraService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  listFichas(jogoId: number): Observable<Ficha[]> {
    return this.ler(`/jogos/${jogoId}/fichas`);
  }

  /** Vêm à parte: o servidor tira os NPCs da lista de fichas */
  listNpcs(jogoId: number): Observable<Ficha[]> {
    return this.ler(`/jogos/${jogoId}/npcs`);
  }

  /** Também fora da lista de fichas */
  listCompanheiros(jogoId: number): Observable<Ficha[]> {
    return this.ler(`/jogos/${jogoId}/companheiros`);
  }

  getFichaResumo(fichaId: number): Observable<FichaResumo> {
    return this.ler(`/fichas/${fichaId}/resumo`);
  }

  getEstadoCombate(fichaId: number): Observable<FichaEstadoCombate> {
    return this.ler(`/fichas/${fichaId}/estado-combate`);
  }

  listParticipantes(jogoId: number): Observable<Participante[]> {
    return this.ler(`/jogos/${jogoId}/participantes`);
  }

  listarPendentesJogo(jogoId: number): Observable<ProspeccaoUsoResponse[]> {
    return this.ler(`/jogos/${jogoId}/prospeccao/pendentes`);
  }

  /** Só quem está em jogo e tem alguma */
  listCondicoesAtivas(jogoId: number): Observable<CondicoesDaFicha[]> {
    return this.ler(`/jogos/${jogoId}/condicoes/ativas`);
  }

  listCondicoes(jogoId: number): Observable<CondicaoConfig[]> {
    return this.ler(`/configuracoes/condicoes?jogoId=${jogoId}`);
  }

  listVantagens(fichaId: number): Observable<FichaVantagemResponse[]> {
    return this.ler(`/fichas/${fichaId}/vantagens`);
  }

  /** Só para a descrição: a lista da ficha não a traz */
  listConfigVantagens(jogoId: number): Observable<VantagemConfig[]> {
    return this.ler(`/configuracoes/vantagens?jogoId=${jogoId}`);
  }

  private ler<T>(caminho: string): Observable<T> {
    const url = this.api + caminho;
    return this.http.get<T>(url, { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) }).pipe(
      // Sessão vencida é a exceção: o caminho normal avisa e leva ao login
      catchError((erro: HttpErrorResponse) =>
        erro.status === 401 ? this.http.get<T>(url) : throwError(() => erro),
      ),
    );
  }
}
