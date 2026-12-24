import { render, screen, fireEvent } from '@testing-library/angular';
import { vi } from 'vitest';

import { ThemeService } from '@services/theme.service';
import { AparenciaComponent } from './aparencia.component';

describe('Aparência', () => {
  beforeEach(() => localStorage.clear());

  it('mostra as três aparências e os três temas pelo nome, e escolher troca na hora', async () => {
    const { fixture } = await render(AparenciaComponent);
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
});
