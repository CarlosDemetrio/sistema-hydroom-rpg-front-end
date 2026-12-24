import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { ConfigLoaderService } from './config-loader.service';

const LISTAS = [
  'listAtributos', 'listAptidoes', 'listTiposAptidao', 'listNiveis', 'listClasses',
  'listVantagens', 'listCategoriasVantagem', 'listPontosVantagem', 'listRacas',
  'listDadosProspeccao', 'listPresencas', 'listGeneros', 'listIndoles',
  'listMembrosCorpo', 'listBonus',
] as const;

describe('ConfigLoaderService', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let toast: { error: ReturnType<typeof vi.fn> };
  let loader: ConfigLoaderService;
  let store: InstanceType<typeof ConfigStore>;

  beforeEach(() => {
    api = Object.fromEntries(
      LISTAS.map((nome) => [nome, vi.fn((jogoId: number) => of([{ id: jogoId, nome }]))]),
    );
    toast = { error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfigApiService, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    loader = TestBed.inject(ConfigLoaderService);
    store = TestBed.inject(ConfigStore);
  });

  it('preenche todas as regras do jogo no store', () => {
    loader.carregar(7).subscribe();

    for (const lista of [
      store.atributos(), store.aptidoes(), store.tiposAptidao(), store.niveis(), store.classes(),
      store.vantagens(), store.categoriasVantagem(), store.pontosVantagem(), store.racas(),
      store.dadosProspeccao(), store.presencas(), store.generos(), store.indoles(),
      store.membrosCorpo(), store.bonus(),
    ]) {
      expect(lista).toHaveLength(1);
      expect(lista[0].id).toBe(7);
    }
    expect(store.jogoId()).toBe(7);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('uma lista que falha não derruba as outras e avisa uma vez só', () => {
    api['listNiveis'].mockReturnValue(throwError(() => new Error('500')));
    api['listBonus'].mockReturnValue(throwError(() => new Error('500')));

    let terminou = false;
    loader.carregar(7).subscribe(() => (terminou = true));

    expect(terminou).toBe(true);
    expect(store.niveis()).toEqual([]);
    expect(store.membrosCorpo()).toHaveLength(1);
    expect(store.error()).toBeTruthy();
    expect(store.loading()).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('ao trocar de jogo não deixa regra do jogo anterior', () => {
    loader.carregar(1).subscribe();
    api['listNiveis'].mockReturnValue(new Subject());

    loader.carregar(2).subscribe();

    expect(store.jogoId()).toBe(2);
    expect(store.niveis()).toEqual([]);
    expect(store.atributos()).toEqual([]);
    expect(store.loading()).toBe(true);
  });

  it('resposta atrasada de outro jogo é descartada', () => {
    const atrasada = new Subject<unknown[]>();
    api['listNiveis'].mockImplementation((jogoId: number): Observable<unknown> =>
      jogoId === 1 ? atrasada : of([{ id: 2 }]),
    );
    loader.carregar(1).subscribe();
    loader.carregar(2).subscribe();

    atrasada.next([{ id: 1 }]);
    atrasada.complete();

    expect(store.niveis()[0].id).toBe(2);
    expect(store.atributos()[0].id).toBe(2);
  });
});
