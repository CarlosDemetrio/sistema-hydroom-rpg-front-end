import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '@services/toast.service';
import { TextoNaoSalvoComponent } from './texto-nao-salvo.component';

describe('TextoNaoSalvoComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('mostra o texto e copia', async () => {
    const escrever = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    const toast = { success: vi.fn(), error: vi.fn() };
    await render(TextoNaoSalvoComponent, {
      componentProperties: { texto: 'Pista no poço' },
      providers: [{ provide: ToastService, useValue: toast }],
    });
    expect(screen.getByText('Este texto não foi salvo')).toBeTruthy();
    expect(screen.getByText('Pista no poço')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Copiar/ }));
    await Promise.resolve();

    expect(escrever).toHaveBeenCalledWith('Pista no poço');
    expect(toast.success).toHaveBeenCalledWith('Texto copiado.');
  });
});
