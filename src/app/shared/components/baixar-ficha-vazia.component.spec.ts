import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';

import { CurrentGameService } from '@core/services/current-game.service';
import { BaixarFichaVaziaComponent } from './baixar-ficha-vazia.component';

describe('(FE-200) BaixarFichaVaziaComponent', () => {
  const montar = async (jogoId: number | null) => {
    const navigate = vi.fn();
    await render(BaixarFichaVaziaComponent, {
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: CurrentGameService, useValue: { currentGameId: signal(jogoId) } },
      ],
    });
    return navigate;
  };

  it('um toque abre o modelo, e outro a do jogo, já pedindo a impressão', async () => {
    const navigate = await montar(7);
    fireEvent.click(screen.getByRole('button', { name: 'Baixar ficha vazia' }));
    expect(navigate).toHaveBeenLastCalledWith(['/fichas/vazia'], { state: { imprimir: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Ficha vazia do jogo' }));
    expect(navigate).toHaveBeenLastCalledWith(['/jogos', 7, 'ficha-vazia'], { state: { imprimir: true } });
  });

  it('sem jogo escolhido, só o modelo', async () => {
    await montar(null);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
