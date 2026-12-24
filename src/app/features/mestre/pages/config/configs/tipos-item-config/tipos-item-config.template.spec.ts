/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { TiposItemConfigComponent } from './tipos-item-config.component';
import { TipoItemConfigService } from '@core/services/business/config/tipo-item-config.service';
import { ToastService } from '@services/toast.service';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';

async function abrir(loadItems = vi.fn().mockReturnValue(of([]))) {
  return render(TiposItemConfigComponent, {
    providers: [
      {
        provide: TipoItemConfigService,
        useValue: {
          loadItems,
          currentGameId: () => 10,
          hasCurrentGame: () => true,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
    ],
  });
}

describe('TiposItemConfigComponent — tela', () => {
  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());

  it('o "?" da tela abre o texto pelo toque', async () => {
    const { fixture } = await abrir();

    const aberto = await tocarNaAjuda('config.tipoItem.tela', () => fixture.detectChanges());

    expect(aberto).toContain(AJUDA['config.tipoItem.tela'].texto);
  });

  it('erro de carga oferece tentar de novo e não parece lista vazia', async () => {
    const carga = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of([]));
    const { fixture } = await abrir(carga);

    expect(screen.queryByText(/Nenhum tipo de item cadastrado/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    fixture.detectChanges();

    expect(carga).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Nenhum tipo de item cadastrado/)).toBeTruthy();
  });

  it('o diálogo tem os botões no rodapé', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getAllByRole('button', { name: /Novo Tipo/ })[0]);
    fixture.detectChanges();
    await fixture.whenStable();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Criar Tipo');
    expect(rodape.textContent).toContain('Cancelar');
  });
});
