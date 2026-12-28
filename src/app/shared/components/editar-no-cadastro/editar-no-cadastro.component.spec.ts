import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { EditarNoCadastroComponent } from './editar-no-cadastro.component';

async function montar(mestre: boolean, nome: string | null = 'Visão') {
  const router = { navigate: vi.fn() };
  const view = await render(EditarNoCadastroComponent, {
    detectChangesOnRender: false,
    providers: [
      { provide: FichaBusinessService, useValue: { ligaNaConfiguracao: () => mestre } },
      { provide: Router, useValue: router },
    ],
  });
  setInput(view.fixture.componentInstance, 'jogoId', 7);
  setInput(view.fixture.componentInstance, 'tela', 'vantagens');
  setInput(view.fixture.componentInstance, 'nome', nome);
  view.fixture.detectChanges();
  return router;
}

const botao = () => screen.queryByRole('button', { name: 'Editar no cadastro' });

describe('EditarNoCadastroComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('o Mestre lê que vale para todos e vai ao item no cadastro', async () => {
    const router = await montar(true);
    expect(screen.getByText('A mudança vale para todos os personagens.')).toBeTruthy();
    fireEvent.click(botao()!);
    await vi.waitFor(() => expect(router.navigate)
      .toHaveBeenCalledWith(['/mestre/config', 'vantagens'], { queryParams: { busca: 'Visão' } }));
  });

  it.each([
    ['o jogador', false, 'Visão'],
    ['o que não é do cadastro', true, null],
  ])('%s não vê o botão', async (_, mestre, nome) => {
    await montar(mestre, nome);
    expect(botao()).toBeNull();
  });
});
