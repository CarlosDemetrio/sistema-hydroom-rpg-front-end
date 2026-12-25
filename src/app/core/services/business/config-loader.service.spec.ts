import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { ConfigLoaderService } from './config-loader.service';

describe('ConfigLoaderService', () => {
  it('carregar usa o guardado; recarregar aproveita o pedido do evento', () => {
    const regras = { carregar: vi.fn(() => of(undefined)), aposMudanca: vi.fn(() => of(undefined)) };
    TestBed.configureTestingModule({ providers: [{ provide: RegrasJogoService, useValue: regras }] });
    const loader = TestBed.inject(ConfigLoaderService);

    loader.carregar(7).subscribe();
    expect(regras.carregar).toHaveBeenCalledWith(7);
    loader.recarregar(7).subscribe();
    expect(regras.aposMudanca).toHaveBeenCalledWith(7);
  });
});
