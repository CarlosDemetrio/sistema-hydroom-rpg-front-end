import { Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { DinheiroInicialComponent } from './dinheiro-inicial.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

// Em JIT o input() não recebe binding do teste sem este registro
for (const nome of ['dono', 'donoId', 'jogoId']) {
  Input({ isSignal: true, alias: nome } as Input)(DinheiroInicialComponent.prototype, nome);
}

const moedas = [{ id: 1, nome: 'Bronze', cor: '#cd7f32' }, { id: 2, nome: 'Prata', cor: '#c0c0c0' }];

async function abrir({ lista = moedas as unknown[], falha = false, dono = 'classe' } = {}) {
  const api = {
    listMoedas: vi.fn().mockReturnValue(falha ? throwError(() => new Error('x')) : of(lista)),
    getDinheiroInicial: vi.fn().mockReturnValue(of([{ moedaId: 2, quantidade: 10 }])),
    salvarDinheiroInicial: vi.fn((_d, _i, itens) => of(itens)),
  };
  const r = await render(DinheiroInicialComponent, {
    componentInputs: { dono, donoId: 7, jogoId: 10 },
    providers: [
      provideRouter([]),
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: { success: vi.fn() } },
    ],
  });
  for (let i = 0; i < 2; i++) {
    r.fixture.detectChanges();
    await r.fixture.whenStable();
  }
  const campo = (nome: string) => screen.getByRole('textbox', { name: nome }) as HTMLInputElement;
  const digitar = (nome: string, valor: string) => {
    fireEvent.input(campo(nome), { target: { value: valor } });
    fireEvent.blur(campo(nome));
    r.fixture.detectChanges();
  };
  return { ...r, api, campo, digitar, tela: r.fixture.componentInstance };
}

describe('Dinheiro inicial', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('um campo por moeda, com o que já está salvo', async () => {
    const { campo, tela, api } = await abrir({ dono: 'raca' });

    expect(api.getDinheiroInicial).toHaveBeenCalledWith('raca', 7);
    expect(campo('Prata').value).toBe('10');
    expect(campo('Bronze').getAttribute('inputmode')).toBe('numeric');
    expect(tela.temPendencia()).toBe(false);
  });

  it('manda a lista sem os zeros', async () => {
    const { api, tela } = await abrir();
    (tela as any).mudar(1, 5);
    (tela as any).mudar(2, 0);
    expect(tela.temPendencia()).toBe(true);
    screen.getByRole('button', { name: 'Salvar dinheiro inicial' }).click();

    expect(api.salvarDinheiroInicial).toHaveBeenCalledWith('classe', 7, [{ moedaId: 1, quantidade: 5 }]);
    expect(tela.temPendencia()).toBe(false);
  });

  it('sem moedas leva para a tela de Moedas', async () => {
    await abrir({ lista: [] });

    expect(screen.getByRole('link', { name: 'Cadastrar moedas' }).getAttribute('href')).toBe('/mestre/config/moedas');
    expect(screen.queryByRole('button', { name: 'Salvar dinheiro inicial' })).toBeNull();
  });

  it('falha ao carregar não afirma que não há moedas', async () => {
    await abrir({ falha: true });

    expect(screen.queryByRole('link', { name: 'Cadastrar moedas' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
  });

  it.each(['1,5', '1.5', '1,500', '0.500'])('"%s" é recusado com texto e não vira outro número', async (texto) => {
    const { api, campo, digitar } = await abrir();
    digitar('Bronze', texto);

    expect(campo('Bronze').value).toBe(texto);
    expect(screen.getByRole('alert').textContent).toContain('Use número inteiro, sem vírgula');
    screen.getByRole('button', { name: 'Salvar dinheiro inicial' }).click();
    expect(api.salvarDinheiroInicial).not.toHaveBeenCalled();
  });

  it('campo apagado fica vazio: o próximo número não nasce com um 0 na frente', async () => {
    const { campo, digitar, fixture } = await abrir();
    digitar('Prata', '');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(campo('Prata').value).toBe('');
  });

  it('"1.500" vale mil e quinhentos', async () => {
    const { api, digitar } = await abrir();
    digitar('Bronze', '1.500');
    screen.getByRole('button', { name: 'Salvar dinheiro inicial' }).click();

    expect(api.salvarDinheiroInicial).toHaveBeenCalledWith('classe', 7, [
      { moedaId: 1, quantidade: 1500 },
      { moedaId: 2, quantidade: 10 },
    ]);
  });
});
