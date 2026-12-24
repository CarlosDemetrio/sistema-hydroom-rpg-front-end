import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { vi } from 'vitest';

import { ItemConfigService } from './item-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';

const pagina = (ids: number[], totalPages: number) => of({ content: ids.map((id) => ({ id })), totalPages });

function criar(listItens: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    providers: [
      { provide: ConfigApiService, useValue: { listItens } },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10 } },
    ],
  });
  return TestBed.inject(ItemConfigService);
}

describe('ItemConfigService — FM-80: catálogo inteiro', () => {
  it('busca todas as páginas, na ordem', async () => {
    const listItens = vi.fn((_jogo: number, p: number) => pagina([p + 1], 3));

    const itens = await firstValueFrom(criar(listItens).loadItems());

    expect(itens.map((i) => i.id)).toEqual([1, 2, 3]);
    expect(listItens).toHaveBeenCalledTimes(3);
  });

  it('com catálogo vazio faz um pedido só', async () => {
    const listItens = vi.fn(() => pagina([], 0));

    expect(await firstValueFrom(criar(listItens).loadItems())).toEqual([]);
    expect(listItens).toHaveBeenCalledTimes(1);
  });
});
