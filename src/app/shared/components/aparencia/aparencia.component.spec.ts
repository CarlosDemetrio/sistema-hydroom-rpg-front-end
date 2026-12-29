import { render, screen, fireEvent } from '@testing-library/angular';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { MessageService } from 'primeng/api';

import { ThemeService } from '@services/theme.service';
import { temaPorId } from '../../../theme/temas';
import { PreferenciasDaContaService } from '@core/services/preferencias-da-conta.service';
import { AparenciaComponent } from './aparencia.component';

describe('Aparência', () => {
  beforeEach(() => localStorage.clear());

  // Primeiro: os de baixo trocam o tema do PrimeNG, que é global e aqui não tem provedor
  it('(FE-245) com o aparelho diferente da conta, oferece usar a da conta', async () => {
    const diferencas = signal({ aparencia: 'claro' });
    const usarDaConta = vi.fn(() => diferencas.set({} as never));
    const { fixture } = await render(AparenciaComponent, {
      providers: [MessageService, { provide: PreferenciasDaContaService, useValue: { diferencas, usarDaConta } }],
    });
    expect(screen.getByText('Este aparelho está diferente da sua conta.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Usar a da conta' }));
    fixture.detectChanges();

    expect(usarDaConta).toHaveBeenCalledWith(['tema', 'aparencia']);
    expect(screen.queryByText('Este aparelho está diferente da sua conta.')).toBeNull();
  });

  it('mostra as três aparências e os três temas pelo nome, e escolher troca na hora', async () => {
    const { fixture } = await render(AparenciaComponent, { providers: [MessageService] });
    const tema = fixture.debugElement.injector.get(ThemeService);
    const escolher = vi.spyOn(tema, 'escolherTema');

    for (const nome of ['Claro', 'Escuro', 'Aparelho', 'Escama', 'Runa', 'Animus']) {
      expect(screen.getByText(nome)).toBeTruthy();
    }
    fireEvent.click(screen.getByLabelText('Runa'));
    expect(escolher).toHaveBeenCalledWith('runa');

    fireEvent.click(screen.getByText('Claro'));
    expect(tema.aparencia()).toBe('claro');
  });

  it('se o tema não baixa, a marca volta para o tema em uso e sai o aviso', async () => {
    const espiao = vi.spyOn(temaPorId('runa'), 'carregar')
      .mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'));
    const avisos = { add: vi.fn() };
    const { fixture } = await render(AparenciaComponent, {
      providers: [{ provide: MessageService, useValue: avisos }],
    });
    const marcados = () => Array.from(document.querySelectorAll('p-radiobutton'))
      .filter((r) => r.querySelector('.p-radiobutton-checked') || r.classList.contains('p-radiobutton-checked'))
      .map((r) => r.querySelector('input')!.id);
    await fixture.whenStable();
    expect(marcados()).toEqual(['tema-escama']);

    fireEvent.click(screen.getByLabelText('Runa'));

    await vi.waitFor(() => expect(avisos.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      severity: 'error', detail: 'Não deu para baixar o tema. Recarregue a página.',
    })));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(marcados()).toEqual(['tema-escama']);
    espiao.mockRestore();
  });
});
