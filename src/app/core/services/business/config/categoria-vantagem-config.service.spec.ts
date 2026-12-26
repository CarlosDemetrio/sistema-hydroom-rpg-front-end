import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { MessageService } from 'primeng/api';

import { CategoriaVantagemConfigService } from './categoria-vantagem-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';

describe('CategoriaVantagemConfigService', () => {
  const api = {
    createCategoriaVantagem: vi.fn((..._args: unknown[]) => of({})),
    updateCategoriaVantagem: vi.fn((..._args: unknown[]) => of({})),
  };
  const dados = { nome: 'Combate', descricao: '', cor: '#112233', ordemExibicao: 7 };

  function servico(): CategoriaVantagemConfigService {
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: ConfigApiService, useValue: api },
        {
          provide: CurrentGameService,
          useValue: { currentGameId: signal(10), hasCurrentGame: () => true, currentGame: () => null },
        },
      ],
    });
    return TestBed.inject(CategoriaVantagemConfigService);
  }

  afterEach(() => TestBed.resetTestingModule());

  it('cria com a ordem informada', () => {
    servico().createItem(dados);
    expect(api.createCategoriaVantagem).toHaveBeenCalledWith(10, dados);
  });

  it('atualiza com a ordem informada', () => {
    servico().updateItem(3, dados).subscribe();
    expect(api.updateCategoriaVantagem).toHaveBeenCalledWith(10, 3, dados);
  });
});
