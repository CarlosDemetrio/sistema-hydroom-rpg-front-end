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

  const abrir = () => fireEvent.click(screen.getByRole('button', { name: 'Ficha vazia para imprimir' }));

  it.each([
    ['Deste jogo, com os nomes dele', ['/jogos', 7, 'ficha-vazia']],
    ['Modelo em branco, para qualquer jogo', ['/fichas/vazia']],
  ])('com jogo, o botão abre as duas opções; "%s" vai à sua rota pedindo impressão', async (opcao, rota) => {
    const navigate = await montar(7);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    abrir();
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText(opcao));
    expect(navigate).toHaveBeenCalledExactlyOnceWith(rota, { state: { imprimir: true } });
  });

  it('sem jogo, um toque abre o modelo', async () => {
    const navigate = await montar(null);
    abrir();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/fichas/vazia'], { state: { imprimir: true } });
    expect(screen.queryByText('Modelo em branco, para qualquer jogo')).toBeNull();
  });
});
