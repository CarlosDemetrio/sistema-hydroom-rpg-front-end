import { Injectable, inject } from '@angular/core';
import { Observable, concat, defer, map, of } from 'rxjs';
import { DadosRegras, RegrasJogoService } from '@core/services/regras/regras-jogo.service';

/** Única porta de leitura do detalhe: quem mudar a fonte muda só aqui. */
@Injectable({ providedIn: 'root' })
export class FonteDetalheService {
  private readonly regrasJogo = inject(RegrasJogoService);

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
