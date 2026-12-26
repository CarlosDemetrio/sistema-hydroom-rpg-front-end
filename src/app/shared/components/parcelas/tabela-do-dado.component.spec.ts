import { Input } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';

import { TabelaDoDadoComponent } from './tabela-do-dado.component';

// O Vitest daqui não compila input() e output(): o registro é feito à mão
for (const nome of ['bonus', 'faces']) Input({ isSignal: true, alias: nome } as Input)(TabelaDoDadoComponent.prototype, nome);

const montar = async (bonus: number, faces: number) => {
  await render(TabelaDoDadoComponent, { inputs: { bonus, faces } });
  return screen.getAllByRole('listitem');
};
const lida = (casa: HTMLElement) => casa.querySelector('.p-hidden-accessible')!.textContent!.trim();

describe('TabelaDoDadoComponent', () => {
  it('bônus +6 no d20: 20 casas, o 1 dá 7 e o 20 dá 26', async () => {
    const casas = await montar(6, 20);
    expect(casas).toHaveLength(20);
    expect(lida(casas[0])).toBe('Dado 1, total 7');
    expect(lida(casas[19])).toBe('Dado 20, total 26');
    expect(screen.getByText('Ache o número do d20. O total está embaixo.')).toBeTruthy();
  });

  it('bônus −3: o 1 dá −2 e o 3 dá 0', async () => {
    const casas = await montar(-3, 20);
    expect(lida(casas[0])).toBe('Dado 1, total −2');
    expect(lida(casas[2])).toBe('Dado 3, total 0');
  });

  it('d12 tem 12 casas, nenhuma é botão', async () => {
    expect(await montar(0, 12)).toHaveLength(12);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
