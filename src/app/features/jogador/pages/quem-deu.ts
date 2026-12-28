import { HttpContext } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { Ficha, FichaVantagemResponse } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** Raça ou classe da ficha e as vantagens que ela dá */
export interface Doador {
  nome: string;
  vantagens: ReadonlySet<number>;
}

export interface Doadores {
  raca: Doador | null;
  classe: Doador | null;
}

/** "da raça Atlas", "da classe Guerreiro" ou as duas; nulo quando não dá para dizer */
export function quemDeu(
  vantagemConfigId: number,
  doadores: Doadores | null,
  concedidaPor?: FichaVantagemResponse['concedidaPor'],
): string | null {
  const { raca, classe } = doadores ?? {};
  // Servidor novo diz qual das duas; o antigo não manda nada
  if (concedidaPor === 'RACA' && raca) return `da raça ${raca.nome}`;
  if (concedidaPor === 'CLASSE' && classe) return `da classe ${classe.nome}`;
  const de = [
    raca?.vantagens.has(vantagemConfigId) ? `da raça ${raca.nome}` : '',
    classe?.vantagens.has(vantagemConfigId) ? `da classe ${classe.nome}` : '',
  ].filter(Boolean);
  return de.length ? de.join(' e ') : null;
}

/** Leitura calada: falhou, a tela segue com o texto genérico (nulo) */
export function lerDoadores(api: ConfigApiService, ficha: Ficha): Observable<Doadores | null> {
  const calado = () => new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
  const ler = (nome: string | null, lista: () => Observable<{ vantagemConfigId: number }[]>) =>
    lista().pipe(map((l): Doador => ({ nome: nome ?? '', vantagens: new Set(l.map((v) => v.vantagemConfigId)) })));
  return forkJoin({
    raca: ficha.racaId ? ler(ficha.racaNome, () => api.listRacaVantagensPreDefinidas(ficha.racaId!, calado())) : of(null),
    classe: ficha.classeId ? ler(ficha.classeNome, () => api.listClasseVantagensPreDefinidas(ficha.classeId!, calado())) : of(null),
  }).pipe(catchError(() => of(null)));
}
