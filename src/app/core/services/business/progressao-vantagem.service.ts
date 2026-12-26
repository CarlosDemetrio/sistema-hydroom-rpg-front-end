import { inject, Injectable } from '@angular/core';
import { catchError, defer, forkJoin, map, Observable, of } from 'rxjs';
import { comBrutos, RegrasCalculo, SnapshotFicha } from '@core/calculo/calculo-ficha';
import { DadosDoJogo } from '@core/calculo/progressao-vantagem';
import { Ficha, FichaResumo } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';

export interface LeituraProgressao {
  base: SnapshotFicha;
  regras: RegrasCalculo;
  dadosDoJogo: DadosDoJogo;
}

/** O retrato da ficha para prever o nível seguinte. É só um extra: se falhar, devolve null. */
@Injectable({ providedIn: 'root' })
export class ProgressaoVantagemService {
  private readonly fichasApi = inject(FichasApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);

  ler(fichaId: number, jogoId: number, ficha: Ficha, resumo: FichaResumo): Observable<LeituraProgressao | null> {
    return defer(() => forkJoin({
      previa: this.fichasApi.previewFicha(fichaId, {}),
      aptidoes: this.fichasApi.getAptidoes(fichaId),
      atributos: this.configApi.listAtributos(jogoId),
      bonus: this.configApi.listBonus(jogoId),
      membros: this.configApi.listMembrosCorpo(jogoId),
      dados: this.configApi.listDadosProspeccao(jogoId),
      papeis: this.partes.ler(jogoId),
    })).pipe(
      map(({ previa, aptidoes, atributos, bonus, membros, dados, papeis }): LeituraProgressao => ({
        base: comBrutos(
          { ...previa, aptidoes, rascunho: ficha.status === 'RASCUNHO' } as SnapshotFicha,
          resumo,
        ),
        regras: {
          atributoVidaId: papeis.atributoVidaId ?? null,
          atributoEssenciaId: papeis.atributoEssenciaId ?? null,
          formulasImpeto: Object.fromEntries(atributos.map((a) => [a.id, a.formulaImpeto])),
          formulasBonus: Object.fromEntries(bonus.map((b) => [b.id, b.formulaBase])),
          porcentagensMembros: Object.fromEntries(membros.map((m) => [m.id, m.porcentagemVida])),
        },
        dadosDoJogo: { dadosProspeccao: dados, ligada: (parte) => this.partes.ligada(parte, jogoId) },
      })),
      catchError(() => of(null)),
      emSilencio(),
    );
  }
}
