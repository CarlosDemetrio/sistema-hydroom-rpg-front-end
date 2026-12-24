/**
 * Template de verdade, só sem jogo: com a tabela base na tela, os inputs por
 * signal dela não ligam no JIT do Vitest (NG0950).
 */
import { render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { RaridadesItemConfigComponent } from './raridades-item-config.component';
import { RaridadeItemConfigService } from '@core/services/business/config/raridade-item-config.service';
import { ToastService } from '@services/toast.service';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';

async function comJogo() {
  const r = await render(RaridadesItemConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(RaridadesItemConfigComponent, {
        remove: { imports: [BaseConfigTableComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      {
        provide: RaridadeItemConfigService,
        useValue: {
          loadItems: vi.fn().mockReturnValue(of([])),
          currentGameId: () => 10,
          hasCurrentGame: () => true,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      { provide: ToastService, useValue: { warning: vi.fn() } },
    ],
  });
  const atualizar = async () => {
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  return { ...r, atualizar };
}

describe('RaridadesItemConfigComponent — tela', () => {
  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());

  it('com jogo mostra o jogo, a lista e o "?" da tela', async () => {
    const { container } = await comJogo();
    const tabela = container.querySelector('app-base-config-table') as unknown as { ajuda: string };

    expect(screen.getByText(/Configurando: Campanha/)).toBeTruthy();
    expect(screen.queryByText('Nenhum jogo selecionado')).toBeNull();
    expect(tabela.ajuda).toBe('config.raridade.tela');
  });

  it.each(['config.raridade.jogadorPode', 'config.raridade.faixas'] as const)(
    'o "?" %s abre o texto pelo toque',
    async (chave) => {
      const { fixture, atualizar } = await comJogo();
      (fixture.componentInstance as any).openDialog();
      await atualizar();

      expect(await tocarNaAjuda(chave, atualizar)).toContain(AJUDA[chave].texto);
    },
  );

  it('sem jogo não oferece criar raridade', async () => {
    await render(RaridadesItemConfigComponent, {
      providers: [
        {
          provide: RaridadeItemConfigService,
          useValue: { currentGameId: () => null, hasCurrentGame: () => false, currentGame: () => null },
        },
        { provide: ToastService, useValue: { warning: vi.fn() } },
      ],
    });

    expect(screen.getByText('Nenhum jogo selecionado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nova Raridade/ })).toBeNull();
  });
});
