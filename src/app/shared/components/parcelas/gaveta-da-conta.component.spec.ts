import { Input } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';

import { ContaComDadoComponent } from './conta-com-dado.component';
import { ContaAberta, GavetaDaContaComponent } from './gaveta-da-conta.component';
import { ParcelasComponent } from './parcelas.component';
import { TabelaDoDadoComponent } from './tabela-do-dado.component';

// O Vitest daqui não compila input() e output(): o registro é feito à mão
for (const nome of ['conta', 'dado', 'de', 'daFicha', 'jogoId']) Input({ isSignal: true, alias: nome } as Input)(GavetaDaContaComponent.prototype, nome);
for (const nome of ['conta', 'dado', 'de', 'daFicha', 'jogoId']) Input({ isSignal: true, alias: nome } as Input)(ContaComDadoComponent.prototype, nome);
for (const nome of ['parcelas', 'total', 'numero', 'comLigacao']) Input({ isSignal: true, alias: nome } as Input)(ParcelasComponent.prototype, nome);
for (const nome of ['bonus', 'faces', 'daFicha', 'chave', 'semFrase', 'marcada']) Input({ isSignal: true, alias: nome } as Input)(TabelaDoDadoComponent.prototype, nome);

const bba = (total: number): ContaAberta => ({ nome: 'B.B.A', total, parcelas: [{ rotulo: 'Atributos', valor: total }] });

describe('GavetaDaContaComponent', () => {
  it('com dado: título com o total, tabela e de onde vem', async () => {
    await render(GavetaDaContaComponent, { inputs: { conta: bba(6), dado: 20 } });
    expect(screen.getByText('B.B.A +6')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(20);
    expect(screen.getByRole('heading', { name: 'De onde vem o +6' })).toBeTruthy();
    expect(screen.getByRole('status').textContent!.trim()).toBe('');
  });

  it('avisa quando o total muda com o mesmo número aberto; trocar de número ou fechar não', async () => {
    const tela = await render(GavetaDaContaComponent, { inputs: { conta: bba(6), dado: 20 } });
    const trocar = async (conta: ContaAberta | null) => {
      await tela.rerender({ inputs: { conta, dado: 20 }, partialUpdate: true });
      tela.fixture.detectChanges();
    };
    const aviso = () => screen.getByRole('status').textContent!.trim();

    await trocar(bba(4));
    expect(aviso()).toBe('Mudou agora: era +6, ficou +4.');
    await trocar(bba(4));
    expect(aviso()).toBe('Mudou agora: era +6, ficou +4.');
    await trocar({ nome: 'Defesa', total: 2, parcelas: null });
    expect(aviso()).toBe('');
    await trocar(null);
    await trocar(bba(9));
    expect(aviso()).toBe('');
  });

  it('diz de quem é, e trocar de pessoa com o mesmo bônus não é mudança', async () => {
    const tela = await render(GavetaDaContaComponent, { inputs: { conta: bba(6), dado: 20, de: 'Bandido 01' } });
    expect(screen.getByText('Bandido 01')).toBeTruthy();
    await tela.rerender({ inputs: { conta: bba(2), dado: 20, de: 'Bandido 02' } });
    tela.fixture.detectChanges();
    expect(screen.getByText('Bandido 02')).toBeTruthy();
    expect(screen.getByRole('status').textContent!.trim()).toBe('');
  });

  it('o que é de uma ficha não passa para a outra, e a escolha do dado some', async () => {
    const daFicha = { ascensao: { nome: 'd4', faces: 4 }, anulaCom: null, sorte: null };
    const tela = await render(GavetaDaContaComponent, { inputs: { conta: bba(6), dado: 20, de: 'Kael', daFicha } });
    screen.getByRole('button', { name: '3' }).click();
    tela.fixture.detectChanges();
    expect(screen.getByText('Já com os 3 do d4.')).toBeTruthy();
    await tela.rerender({ inputs: { conta: bba(6), dado: 20, de: 'Bandido 01', daFicha: null }, partialUpdate: true });
    expect(screen.queryByText('Quanto saiu no d4?')).toBeNull();
    await tela.rerender({ inputs: { de: 'Kael', daFicha }, partialUpdate: true });
    expect(screen.getByText('Os totais ainda não têm o d4 da ascensão.')).toBeTruthy();
  });

  it('sem dado é a gaveta de antes: só a conta', async () => {
    await render(GavetaDaContaComponent, { inputs: { conta: bba(6) } });
    expect(screen.getByText('B.B.A')).toBeTruthy();
    expect(screen.getByText('Total')).toBeTruthy();
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('heading', { name: /De onde vem/ })).toBeNull();
  });
});
