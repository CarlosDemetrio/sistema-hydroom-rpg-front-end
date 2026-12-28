import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { ACOES_DO_NUMERO, AcoesDoNumeroComponent } from './acoes-do-numero.component';

const VIDA = { alvo: 'VIDA' as const };

async function montar(acoes?: { ajustar: (() => void) | null; regra: (() => void) | null } | null) {
  const acoesDoNumero = vi.fn(() => acoes ?? null);
  const view = await render(AcoesDoNumeroComponent, {
    detectChangesOnRender: false,
    providers: acoes === undefined ? [] : [{ provide: ACOES_DO_NUMERO, useValue: { acoesDoNumero } }],
  });
  setInput(view.fixture.componentInstance, 'numero', VIDA);
  view.fixture.detectChanges();
  return { ...view, acoesDoNumero };
}

describe('AcoesDoNumeroComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    ['fora da ficha', undefined],
    ['para quem não é o Mestre', null],
  ])('%s não mostra nada', async (_, acoes) => {
    await montar(acoes);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('o Mestre ajusta neste personagem ou muda a regra do jogo', async () => {
    const ajustar = vi.fn();
    const regra = vi.fn();
    const { acoesDoNumero } = await montar({ ajustar, regra });
    expect(acoesDoNumero).toHaveBeenCalledWith(VIDA);

    fireEvent.click(screen.getByRole('button', { name: 'Ajustar neste personagem' }));
    await vi.waitFor(() => expect(ajustar).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Mudar a regra do jogo' }));
    await vi.waitFor(() => expect(regra).toHaveBeenCalled());
  });

  it('personagem encerrado só tem a regra', async () => {
    await montar({ ajustar: null, regra: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Ajustar neste personagem' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mudar a regra do jogo' })).toBeTruthy();
  });
});
