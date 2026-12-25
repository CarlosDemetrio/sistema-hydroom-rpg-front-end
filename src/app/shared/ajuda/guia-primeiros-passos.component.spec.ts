import { render, screen, fireEvent } from '@testing-library/angular';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { GuiaPrimeirosPassosComponent } from './guia-primeiros-passos.component';
import { GuiaService } from './guia.service';
import { GuiaPapel } from './guia.textos';

async function montar(papel: GuiaPapel) {
  const visivel = signal(true);
  const guia = { visivel, papel: signal(papel), fechar: vi.fn(() => visivel.set(false)) };
  const router = { navigateByUrl: vi.fn() };
  await render(GuiaPrimeirosPassosComponent, {
    providers: [
      { provide: GuiaService, useValue: guia },
      { provide: Router, useValue: router },
    ],
  });
  return { guia, router };
}

describe('GuiaPrimeirosPassosComponent', () => {
  it('mostra os 4 passos do papel e onde reabrir', async () => {
    await montar('mestre');

    expect(screen.getByText('Primeiros passos do Mestre')).toBeTruthy();
    expect(document.querySelectorAll('.guia-passo').length).toBe(4);
    expect(screen.getByText('Para rever, toque na sua foto e em Primeiros passos.')).toBeTruthy();
  });

  it('"Ir" fecha e navega', async () => {
    const { guia, router } = await montar('jogador');

    fireEvent.click(screen.getByRole('button', { name: 'Ir: Entre em um jogo' }));

    expect(guia.fechar).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/jogador/jogos');
  });

  it('o passo sem destino não tem "Ir"', async () => {
    await montar('jogador');

    expect(screen.getAllByRole('button', { name: /^Ir: / }).length).toBe(3);
  });

  it('os botões têm 44px de toque', async () => {
    await montar('jogador');

    for (const nome of ['Fechar o guia', 'Ir: Entre em um jogo']) {
      expect(screen.getByRole('button', { name: nome }).style.minHeight).toBe('44px');
    }
  });

  it('"Fechar" fecha', async () => {
    const { guia } = await montar('jogador');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar o guia' }));

    expect(guia.fechar).toHaveBeenCalled();
  });
});
