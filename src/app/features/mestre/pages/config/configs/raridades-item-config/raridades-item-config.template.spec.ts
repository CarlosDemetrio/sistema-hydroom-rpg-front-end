/**
 * Template de verdade, só sem jogo: com a tabela base na tela, os inputs por
 * signal dela não ligam no JIT do Vitest (NG0950).
 */
import { render, screen } from '@testing-library/angular';
import { vi } from 'vitest';

import { RaridadesItemConfigComponent } from './raridades-item-config.component';
import { RaridadeItemConfigService } from '@core/services/business/config/raridade-item-config.service';
import { ToastService } from '@services/toast.service';

describe('RaridadesItemConfigComponent — tela', () => {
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
