/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { Input } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ClasseEquipInicialComponent } from './classe-equip-inicial.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

// Em JIT o input() não recebe binding do teste sem este registro
for (const nome of ['classeId', 'jogoId']) {
  Input({ isSignal: true, alias: nome } as Input)(ClasseEquipInicialComponent.prototype, nome);
}

async function abrir(listItens = vi.fn().mockReturnValue(of({ content: [], totalPages: 1 }))) {
  return render(ClasseEquipInicialComponent, {
    componentInputs: { classeId: 1, jogoId: 10 },
    providers: [
      provideRouter([]),
      {
        provide: ConfigApiService,
        useValue: { listClasseEquipamentosIniciais: vi.fn().mockReturnValue(of([])), listItens },
      },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
}

describe('Equipamentos iniciais — tela', () => {
  it('jogo sem itens leva ao cadastro já na seção', async () => {
    await abrir();

    expect(screen.getByRole('link', { name: 'Cadastrar itens' }).getAttribute('href')).toBe(
      '/mestre/config/itens',
    );
  });

  it('falha ao carregar o catálogo não afirma que o jogo não tem itens', async () => {
    await abrir(vi.fn().mockReturnValue(throwError(() => new Error('x'))));

    expect(screen.queryByRole('link', { name: 'Cadastrar itens' })).toBeNull();
  });
});
