/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ItensConfigComponent } from './itens-config.component';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

async function abrir(loadItems = vi.fn().mockReturnValue(of([]))) {
  const vazio = vi.fn().mockReturnValue(of([]));
  const r = await render(ItensConfigComponent, {
    providers: [
      provideRouter([]),
      {
        provide: ItemConfigService,
        useValue: {
          loadItems,
          createItem: vi.fn().mockReturnValue(of({})),
          currentGameId: () => 10,
          hasCurrentGame: () => true,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      {
        provide: ConfigApiService,
        useValue: {
          listRaridadesItem: vazio,
          listTiposItem: vazio,
          listAtributos: vazio,
          listAptidoes: vazio,
          listBonus: vazio,
        },
      },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
    ],
  });
  return { ...r, loadItems };
}

const link = (nome: string) => screen.getAllByRole('link', { name: new RegExp(nome) })[0].getAttribute('href');

describe('ItensConfigComponent — tela', () => {
  beforeAll(() => {
    // O jsdom não tem ResizeObserver, que as abas do PrimeNG usam
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterAll(() => vi.unstubAllGlobals());

  it('jogo vazio diz o que falta e leva até lá', async () => {
    await abrir();

    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
    expect(link('Raridades')).toBe('/mestre/config/raridades-item');
    expect(link('Tipos de Item')).toBe('/mestre/config/tipos-item');
  });

  it('erro de carga oferece tentar de novo e não parece lista vazia', async () => {
    const carga = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of([]));
    const { fixture } = await abrir(carga);

    expect(screen.queryByText('Nenhum item cadastrado')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    fixture.detectChanges();

    expect(carga).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
  });

  it('o diálogo tem os botões no rodapé e o rótulo de durabilidade sem "null"', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Novo Item/ }));
    fixture.detectChanges();
    await fixture.whenStable();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Criar Item');
    expect(rodape.textContent).toContain('Cancelar');
    expect(document.body.textContent).toContain('deixe vazio para indestrutível');
    expect(document.body.textContent).not.toContain('null =');
  });
});
