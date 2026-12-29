import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

export interface DadoEtapa {
  id: number;
  nome: string;
  faces: number;
}

export interface Etapa {
  dado: DadoEtapa | null;
  maximo: number | null;
}

export interface Escada {
  renascimento: Etapa[];
  ascensao: Etapa[];
  padrao: boolean;
  gloriaPorCiclo: number;
  gloriaParaAscender: number;
  ganhaCom20: boolean;
  perdeNoFim: boolean;
  /** Os três: servidor antigo não manda; nulo é o padrão (6, 20 e 20); zero desliga */
  renascerDadoBase?: number | null;
  renascerPontosVantagem?: number | null;
  renascerPontosOutros?: number | null;
  /** Por cento a mais de XP por renascimento; vazio ou zero não muda nada. Servidor antigo não manda */
  renascerXpAMais?: number | null;
}

export interface EtapaPedida {
  dadoId: number | null;
  /** Nulo: o número de faces do dado */
  maximo: number | null;
}

/** Campo ausente fica como está */
export interface MudancaEscada {
  renascimento?: EtapaPedida[];
  ascensao?: EtapaPedida[];
  gloriaPorCiclo?: number;
  gloriaParaAscender?: number;
  ganhaCom20?: boolean;
  perdeNoFim?: boolean;
  renascerDadoBase?: number | null;
  renascerPontosVantagem?: number | null;
  renascerPontosOutros?: number | null;
  renascerXpAMais?: number | null;
  voltarAoPadrao?: boolean;
}

export interface VantagemComRenascimento {
  id: number;
  nome: string;
  exige: number;
  personagensQueTem: number;
}

/** Vantagem cujo requisito ainda está só na descrição */
export interface RequisitoDoTexto {
  id: number;
  nome: string;
  antes: string;
  depois: string;
  personagensQueTem: number;
  personagensQueNaoCumprem: number;
}

/** A escada de renascimento e ascensão do jogo. O erro é de quem chama. */
@Injectable({ providedIn: 'root' })
export class EscadaApiService {
  private readonly http = inject(HttpClient);

  buscar(jogoId: number): Observable<Escada> {
    return this.http.get<Escada>(this.url(jogoId), this.silencioso());
  }

  salvar(jogoId: number, mudanca: MudancaEscada): Observable<Escada> {
    return this.http.put<Escada>(this.url(jogoId), mudanca, this.silencioso());
  }

  /** Sem `simular: false`, só diz o que falta exigir */
  exigirRenascimento(jogoId: number, pedido: { simular: boolean; vantagemIds?: number[] }): Observable<VantagemComRenascimento[]> {
    const url = `${environment.apiUrl}/jogos/${jogoId}/regras/renascimento/vantagens`;
    return this.http.post<VantagemComRenascimento[]>(url, pedido, this.silencioso());
  }

  /** Sem `simular: false`, só diz o que falta exigir */
  requisitosDoTexto(jogoId: number, pedido: { simular: boolean; vantagemIds?: number[] }): Observable<RequisitoDoTexto[]> {
    const url = `${environment.apiUrl}/jogos/${jogoId}/regras/requisitos-do-texto`;
    return this.http.post<RequisitoDoTexto[]>(url, pedido, this.silencioso());
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/regras/escada`;
  }

  private silencioso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) };
  }
}
