import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AjudaComponent } from '../../ajuda/ajuda.component';
import { prepararAjuda } from '../../ajuda/ajuda.testing';
import { TelaCelular } from '../barra-acoes/tela-celular.service';
import { registrarInputs, setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { ContaComDadoComponent } from '../parcelas/conta-com-dado.component';
import { ParcelasComponent } from '../parcelas/parcelas.component';
import { GavetaDaContaComponent } from '../parcelas/gaveta-da-conta.component';
import { ACOES_DO_NUMERO, AcoesDoNumeroComponent } from './acoes-do-numero.component';

registrarInputs(AcoesDoNumeroComponent, ['numero']);
registrarInputs(ContaComDadoComponent, ['conta', 'dado', 'de', 'daFicha', 'jogoId', 'comLigacao']);

registrarInputs(ParcelasComponent, ['parcelas', 'total', 'numero', 'comLigacao']);

const acoesDoNumero = vi.fn(() => ({ ajustar: vi.fn(), regra: vi.fn() }));
const providers = [
  provideRouter([]),
  { provide: ACOES_DO_NUMERO, useValue: { acoesDoNumero } },
  { provide: TelaCelular, useValue: { celular: signal(false) } },
];
const botao = () => screen.queryByRole('button', { name: 'Ajustar neste personagem' });

describe('as ações no fim do detalhe (FE-225)', () => {
  beforeAll(prepararAjuda);
  afterEach(() => {
    acoesDoNumero.mockClear();
    TestBed.resetTestingModule();
  });

  it('o detalhe do bônus as mostra para o número aberto', async () => {
    const numero = { alvo: 'BONUS' as const, configId: 4, nome: 'Ataque' };
    const view = await render(GavetaDaContaComponent, { detectChangesOnRender: false, providers });
    setInput(view.fixture.componentInstance, 'conta', { nome: 'Ataque', total: 2, parcelas: [], numero });
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
    expect(acoesDoNumero).toHaveBeenCalledWith(numero);
    expect(botao()).toBeTruthy();
  });

  it.each([
    ['ficha.vida', 'VIDA'],
    ['sessao.vida', 'VIDA'],
    ['ficha.essencia', 'ESSENCIA'],
    ['sessao.essencia', 'ESSENCIA'],
    ['ficha.ameaca', 'AMEACA'],
  ])('a ajuda %s as mostra para %s', async (chave, alvo) => {
    const view = await render(AjudaComponent, { detectChangesOnRender: false, providers });
    setInput(view.fixture.componentInstance, 'chave', chave);
    view.fixture.detectChanges();
    fireEvent.click(screen.getByRole('button', { name: /^Ajuda:/ }));
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
    expect(acoesDoNumero).toHaveBeenCalledWith({ alvo });
    expect(botao()).toBeTruthy();
  });

  it('outra ajuda não as mostra', async () => {
    const view = await render(AjudaComponent, { detectChangesOnRender: false, providers });
    setInput(view.fixture.componentInstance, 'chave', 'ficha.gloria');
    view.fixture.detectChanges();
    fireEvent.click(screen.getByRole('button', { name: /^Ajuda:/ }));
    view.fixture.detectChanges();
    expect(botao()).toBeNull();
  });
});
