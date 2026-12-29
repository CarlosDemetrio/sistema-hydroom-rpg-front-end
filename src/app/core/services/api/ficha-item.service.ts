import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  FichaInventarioResponse,
  FichaItemResponse,
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
  Compra,
  AlterarDurabilidadeRequest,
  ItemEfeitoProprio,
  FichaItemDadiva, ItemDadivaDto, ItemEfeitoProprioDto,
  DestinosDeItem,
  GastoDeItem,
  MovimentoDeItem,
} from '@core/models/ficha-item.model';
import { AcaoSessao, AcoesSessaoResposta } from '@core/models/ficha.model';
import { LOGIN_NO_401, SEM_AVISO_DE_REDE, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '../../../../environments/environment';

/**
 * HTTP Service para endpoints de inventario de fichas.
 * Base: /api/v1/fichas/{fichaId}/itens
 */
@Injectable({ providedIn: 'root' })
export class FichaItemService {
  private readonly http = inject(HttpClient);

  private base(fichaId: number): string {
    return `${environment.apiUrl}/fichas/${fichaId}/itens`;
  }

  /**
   * GET /api/v1/fichas/{fichaId}/itens
   * Retorna inventario completo separado por equipados e em estoque.
   */
  listarInventario(fichaId: number): Observable<FichaInventarioResponse> {
    return this.http.get<FichaInventarioResponse>(this.base(fichaId));
  }

  /**
   * POST /api/v1/fichas/{fichaId}/itens
   * Adiciona item do catalogo ao inventario.
   */
  adicionar(
    fichaId: number,
    request: AdicionarFichaItemRequest,
  ): Observable<FichaItemResponse> {
    return this.http.post<FichaItemResponse>(this.base(fichaId), request,
      request.compraId ? this.semAviso() : this.semAvisoDeRede());
  }

  /**
   * POST /api/v1/fichas/{fichaId}/itens/customizado
   * Adiciona item customizado (apenas Mestre).
   */
  adicionarCustomizado(
    fichaId: number,
    request: AdicionarFichaItemCustomizadoRequest,
  ): Observable<FichaItemResponse> {
    return this.http.post<FichaItemResponse>(
      `${this.base(fichaId)}/customizado`,
      request, this.semAvisoDeRede());
  }

  /**
   * POST /api/v1/fichas/{fichaId}/itens/kit
   * Entrega as peças do kit separadas; devolve os itens criados ou somados.
   */
  adicionarKit(fichaId: number, kitId: number, compra?: Compra): Observable<FichaItemResponse[]> {
    return this.http.post<FichaItemResponse[]>(`${this.base(fichaId)}/kit`, { kitId, ...compra },
      compra ? this.semAviso() : this.semAvisoDeRede());
  }

  /**
   * PATCH /api/v1/fichas/{fichaId}/itens/{itemId}/equipar
   * Marca o item como equipado.
   */
  equipar(fichaId: number, itemId: number): Observable<FichaItemResponse> {
    return this.http.patch<FichaItemResponse>(
      `${this.base(fichaId)}/${itemId}/equipar`,
      {},
    );
  }

  /**
   * PATCH /api/v1/fichas/{fichaId}/itens/{itemId}/desequipar
   * Remove o item da posicao equipada sem remover do inventario.
   */
  desequipar(fichaId: number, itemId: number): Observable<FichaItemResponse> {
    return this.http.patch<FichaItemResponse>(
      `${this.base(fichaId)}/${itemId}/desequipar`,
      {},
    );
  }

  /**
   * POST /api/v1/fichas/{fichaId}/itens/{itemId}/durabilidade
   * Decrementa ou restaura a durabilidade (apenas Mestre).
   */
  alterarDurabilidade(
    fichaId: number,
    itemId: number,
    request: AlterarDurabilidadeRequest,
  ): Observable<FichaItemResponse> {
    return this.http.post<FichaItemResponse>(
      `${this.base(fichaId)}/${itemId}/durabilidade`,
      request,
      { context: new HttpContext().set(SEM_AVISO_DE_REDE, true) },
    );
  }

  /**
   * DELETE /api/v1/fichas/{fichaId}/itens/{itemId}
   * Remove o item do inventario.
   */
  remover(fichaId: number, itemId: number): Observable<void> {
    return this.http.delete<void>(`${this.base(fichaId)}/${itemId}`);
  }

  destinos(fichaId: number): Observable<DestinosDeItem> {
    return this.http.get<DestinosDeItem>(`${this.base(fichaId)}/destinos`, this.semAviso());
  }

  transferir(fichaId: number, itemId: number, fichaDestinoId: number, quantidade: number): Observable<void> {
    return this.http.post<void>(
      `${this.base(fichaId)}/${itemId}/transferir`, { fichaDestinoId, quantidade }, this.semAviso());
  }

  /** `chave` repetida não gasta de novo */
  gastar(fichaId: number, itemId: number, quantidade: number, chave: string): Observable<GastoDeItem> {
    return this.http.post<GastoDeItem>(
      `${this.base(fichaId)}/${itemId}/gastar`, { quantidade, chave }, this.semAviso());
  }

  desfazerGasto(fichaId: number, movimentoId: number): Observable<GastoDeItem> {
    return this.http.post<GastoDeItem>(`${this.base(fichaId)}/gastos/${movimentoId}/desfazer`, {}, this.semAviso());
  }

  movimentos(fichaId: number): Observable<MovimentoDeItem[]> {
    return this.http.get<MovimentoDeItem[]>(`${this.base(fichaId)}/movimentos`, this.semAviso());
  }

  /** Usar, repor e desfazer da mochila; quem chama mostra o erro no lugar */
  agir(fichaId: number, acao: AcaoSessao): Observable<AcoesSessaoResposta> {
    return this.http.post<AcoesSessaoResposta>(
      `${environment.apiUrl}/fichas/${fichaId}/sessao/acoes`,
      { acoes: [acao] },
      this.semAviso(),
    );
  }

  criarEfeito(fichaId: number, itemId: number, dto: ItemEfeitoProprioDto): Observable<ItemEfeitoProprio> {
    return this.http.post<ItemEfeitoProprio>(`${this.base(fichaId)}/${itemId}/efeitos`, dto, this.semAviso());
  }

  atualizarEfeito(
    fichaId: number, itemId: number, efeitoId: number, dto: ItemEfeitoProprioDto,
  ): Observable<ItemEfeitoProprio> {
    return this.http.put<ItemEfeitoProprio>(
      `${this.base(fichaId)}/${itemId}/efeitos/${efeitoId}`, dto, this.semAviso());
  }

  criarDadiva(fichaId: number, itemId: number, dto: ItemDadivaDto): Observable<FichaItemDadiva> {
    return this.http.post<FichaItemDadiva>(`${this.base(fichaId)}/${itemId}/dadivas`, dto, this.semAviso());
  }

  atualizarDadiva(fichaId: number, itemId: number, dadivaId: number, dto: ItemDadivaDto): Observable<FichaItemDadiva> {
    return this.http.put<FichaItemDadiva>(`${this.base(fichaId)}/${itemId}/dadivas/${dadivaId}`, dto, this.semAviso());
  }

  removerDadiva(fichaId: number, itemId: number, dadivaId: number): Observable<void> {
    return this.http.delete<void>(`${this.base(fichaId)}/${itemId}/dadivas/${dadivaId}`);
  }

  removerEfeito(fichaId: number, itemId: number, efeitoId: number): Observable<void> {
    return this.http.delete<void>(`${this.base(fichaId)}/${itemId}/efeitos/${efeitoId}`);
  }

  /** Quem chamou mostra o erro no lugar; sessão vencida segue levando ao login */
  private semAviso() {
    return { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true) };
  }

  /** Sem resposta, quem avisa é o store, depois de reler a mochila */
  private semAvisoDeRede() {
    return { context: new HttpContext().set(SEM_AVISO_DE_REDE, true) };
  }
}
