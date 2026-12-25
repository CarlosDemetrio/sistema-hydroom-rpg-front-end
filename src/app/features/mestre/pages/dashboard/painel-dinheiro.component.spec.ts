import { Input, Output } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ligarCarteira } from '../../../jogador/pages/ficha-detail/components/carteira/carteira.testing';
import { PainelDinheiroComponent } from './painel-dinheiro.component';

ligarCarteira();
for (const nome of ['moedas', 'alvos']) {
  Input({ isSignal: true, alias: nome } as Input)(PainelDinheiroComponent.prototype, nome);
}
for (const nome of ['fechar', 'resultado']) Output(nome)(PainelDinheiroComponent.prototype, nome);

const MOEDAS = [{ id: 3, nome: 'Ouro', cor: '#fc0', ordemExibicao: 1 }];
const ALVOS = [
  { id: 1, nome: 'Aria' },
  { id: 2, nome: 'Bruno' },
  { id: 3, nome: 'Cora' },
];
type Chamada = [number, { id: string; itens: { moedaId: number; valor: number }[] }];

async function montar() {
  const api = { movimentar: vi.fn((_ficha: number, _pedido: unknown) => of({ moedas: [], podeEditar: true })) };
  const fechar = vi.fn();
  const tela = await render(PainelDinheiroComponent, {
    providers: [{ provide: CarteiraApiService, useValue: api }],
    componentInputs: { moedas: MOEDAS, alvos: ALVOS },
    on: { fechar },
  });
  const tocar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    for (let i = 0; i < 6; i++) await tela.fixture.whenStable();
    tela.fixture.detectChanges();
  };
  return { api, tela, tocar, fechar };
}

describe('PainelDinheiroComponent', () => {
  it('grupo de 3 com falha no 2º: os outros não se repetem, e o 2º repete com o mesmo id', async () => {
    const t = await montar();
    let falhou = false;
    t.api.movimentar.mockImplementation((ficha: number) => {
      if (ficha === 2 && !falhou) {
        falhou = true;
        return throwError(() => ({ status: 0 }));
      }
      return of({ moedas: [], podeEditar: true });
    });

    await t.tocar('Dar 1 Ouro');
    expect(document.body.textContent).toContain('Entregue a 2 personagens.');
    expect(document.body.textContent).toContain('Bruno: Sem resposta do servidor.');
    expect(t.fechar).not.toHaveBeenCalled();
    await t.tocar('Tentar novamente');

    const chamadas = t.api.movimentar.mock.calls as unknown as Chamada[];
    expect(chamadas.map(([ficha]) => ficha)).toEqual([1, 2, 3, 2]);
    expect(chamadas[3][1]).toEqual(chamadas[1][1]);
    expect(new Set(chamadas.slice(0, 3).map(([, p]) => p.id)).size).toBe(3);
    expect(t.fechar).toHaveBeenCalled();
  });

  it('Tirar manda o valor negativo e a recusa mostra o texto do servidor', async () => {
    const t = await montar();
    t.api.movimentar.mockReturnValue(
      throwError(() => ({ status: 422, error: { message: 'Você tem 0 de Ouro e precisa de 1.' } })),
    );
    await t.tocar('Tirar');
    await t.tocar('Tirar 1 Ouro');
    const [, pedido] = t.api.movimentar.mock.calls[0] as unknown as Chamada;
    expect(pedido.itens).toEqual([{ moedaId: 3, valor: -1 }]);
    expect(document.body.textContent).toContain('Aria: Você tem 0 de Ouro e precisa de 1.');
  });

  it('quantidade com vírgula não envia e diz o motivo', async () => {
    const t = await montar();
    fireEvent.input(document.querySelector('#painel-quantidade')!, { target: { value: '2,5' } });
    await t.tela.fixture.whenStable();
    t.tela.fixture.detectChanges();
    expect(document.body.textContent).toContain('Diga um número inteiro, a partir de 1.');
    fireEvent.submit(document.querySelector('form')!);
    expect(t.api.movimentar).not.toHaveBeenCalled();
  });

  it('sessão vencida para no primeiro: a tela guardada para o login é uma só', async () => {
    const t = await montar();
    t.api.movimentar.mockReturnValue(throwError(() => ({ status: 401 })));
    await t.tocar('Dar 1 Ouro');
    expect(t.api.movimentar).toHaveBeenCalledTimes(1);
  });
});
