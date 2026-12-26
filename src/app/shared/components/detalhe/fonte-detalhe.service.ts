import { Injectable, inject } from '@angular/core';
import { Observable, concat, defer, forkJoin, map, of } from 'rxjs';
import { ItemConfigResponse } from '@core/models/item-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { textosDoKit } from './kit';
import { DadosRegras, RegrasJogoService } from '@core/services/regras/regras-jogo.service';

/** Única porta de leitura do detalhe: quem mudar a fonte muda só aqui. */
@Injectable({ providedIn: 'root' })
export class FonteDetalheService {
  private readonly regrasJogo = inject(RegrasJogoService);
  private readonly configApi = inject(ConfigApiService);

  item(_jogoId: number, itemId: number): Observable<ItemConfigResponse> {
    return this.configApi.getItem(itemId);
  }

  /** O que raça ou classe dão de saída, já por extenso */
  comecaCom(tipo: 'raca' | 'classe', id: number): Observable<string[]> {
    return forkJoin({
      itens: this.configApi.listEquipamentosIniciais(tipo, id),
      dinheiro: this.configApi.getDinheiroInicial(tipo, id),
    }).pipe(map(({ itens, dinheiro }) => textosDoKit(dinheiro, itens)));
  }

  /** Guardado na hora, se houver; depois o conferido com o servidor. */
  regras(jogoId: number): Observable<DadosRegras | null> {
    const lido = () => this.regrasJogo.dados(jogoId);
    // O aviso em tempo real ignora as mudanças deste aparelho: conferir é obrigatório
    return concat(
      defer(() => of(lido())),
      this.regrasJogo.conferir(jogoId).pipe(map(lido)),
    );
  }
}
