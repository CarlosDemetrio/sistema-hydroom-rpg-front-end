import { Input } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';

import { DadoDaFicha } from './dado-da-ficha';
import { TabelaDoDadoComponent } from './tabela-do-dado.component';

// O Vitest daqui não compila input() e output(): o registro é feito à mão
for (const nome of ['bonus', 'faces', 'daFicha', 'chave', 'semFrase', 'marcada']) Input({ isSignal: true, alias: nome } as Input)(TabelaDoDadoComponent.prototype, nome);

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

const dado = (faces: number, extra: Partial<DadoDaFicha> = {}): DadoDaFicha =>
  ({ ascensao: { nome: `d${faces}`, faces }, anulaCom: null, sorte: null, ...extra });
const casa = (i: number) => lida(screen.getAllByRole('listitem')[i - 1]);
const tocar = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));
const aviso = () => screen.getByRole('status').textContent!.trim();
const montarCom = (daFicha: DadoDaFicha, bonus = 6, faces = 20) =>
  render(TabelaDoDadoComponent, { inputs: { bonus, faces, daFicha, chave: 'B.B.A' } });

describe('TabelaDoDadoComponent com o que a ficha acrescenta', () => {
  it('ascensão d4: tocar em 3 soma em todas as casas; tocar de novo volta', async () => {
    await montarCom(dado(4));
    expect(screen.getByRole('group', { name: 'Quanto saiu no d4?' })).toBeTruthy();
    expect(casa(12)).toBe('Dado 12, total 18');
    expect(aviso()).toBe('Os totais ainda não têm o d4 da ascensão.');
    tocar('3');
    expect(casa(12)).toBe('Dado 12, mais 3 do d4, total 21');
    expect(casa(1)).toBe('Dado 1, mais 3 do d4, total 10');
    expect(aviso()).toBe('Já com os 3 do d4.');
    expect(screen.getByRole('button', { name: '3' }).getAttribute('aria-pressed')).toBe('true');
    // FE-172: o escolhido é o único cheio, como a casa marcada do dado
    const cheios = () => ['1', '2', '3', '4'].filter((n) => {
      const b = screen.getByRole('button', { name: n });
      return !b.classList.contains('p-button-outlined') && !b.classList.contains('p-button-secondary');
    });
    expect(cheios()).toEqual(['3']);
    tocar('3');
    expect(casa(12)).toBe('Dado 12, total 18');
  });

  it('d12 tem 12 botões; d20 tem campo; bônus negativo soma igual', async () => {
    const tela = await montarCom(dado(12), -3);
    expect(screen.getAllByRole('button')).toHaveLength(12);
    tocar('12');
    expect(casa(1)).toBe('Dado 1, mais 12 do d12, total 10');
    await tela.rerender({ inputs: { daFicha: dado(20) }, partialUpdate: true });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('spinbutton')).toBeTruthy();
    expect(casa(1)).toBe('Dado 1, total −2');
    (tela.fixture.componentInstance as unknown as { digitar(v: number): void }).digitar(15);
    tela.fixture.detectChanges();
    expect(casa(1)).toBe('Dado 1, mais 15 do d20, total 13');
  });

  it('a escolha fica se o total muda e some ao trocar de número', async () => {
    const tela = await montarCom(dado(4));
    tocar('3');
    await tela.rerender({ inputs: { bonus: 4 }, partialUpdate: true });
    expect(casa(1)).toBe('Dado 1, mais 3 do d4, total 8');
    await tela.rerender({ inputs: { chave: 'Defesa' }, partialUpdate: true });
    expect(casa(1)).toBe('Dado 1, total 5');
  });

  it('o erro crítico: com o dado que anula, sem ele, e nada sem ascensão', async () => {
    const tela = await montarCom(dado(4, { anulaCom: 'd12' }));
    expect(screen.getByText('Saiu 1? É erro crítico, a menos que você gaste 1 d12.')).toBeTruthy();
    await tela.rerender({ inputs: { daFicha: dado(4) }, partialUpdate: true });
    expect(screen.getByText('Saiu 1? É erro crítico, mesmo com o d4 da ascensão.')).toBeTruthy();
    await tela.rerender({ inputs: { daFicha: { ascensao: null, anulaCom: null, sorte: 8 } }, partialUpdate: true });
    expect(screen.queryByText(/Saiu 1/)).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('número da sorte: marca a casa; acima das faces, nada; junto da ascensão', async () => {
    const tela = await montarCom(dado(4, { sorte: 8 }));
    expect(casa(8)).toBe('Dado 8, número da sorte, total 14');
    expect(screen.getAllByRole('listitem')[7].classList).toContain('sorte');
    expect(screen.getByText('8 é o número da sorte: um milagre.')).toBeTruthy();
    tocar('3');
    expect(casa(8)).toBe('Dado 8, número da sorte, mais 3 do d4, total 17');
    await tela.rerender({ inputs: { faces: 12, daFicha: dado(4, { sorte: 17 }) }, partialUpdate: true });
    expect(screen.queryByText(/número da sorte/)).toBeNull();
  });
});

/** Mexe no campo de verdade: o PrimeNG corrige o valor sem avisar pelo onInput */
describe('TabelaDoDadoComponent: campo e tabela sempre iguais (ascensão acima de d12)', () => {
  const abrir = async () => {
    const tela = await montarCom(dado(20));
    await tela.fixture.whenStable();
    const campo = screen.getByRole('spinbutton') as HTMLInputElement;
    const passo = async () => { tela.fixture.detectChanges(); await tela.fixture.whenStable(); tela.fixture.detectChanges(); };
    const digitar = async (texto: string) => {
      for (const c of texto) {
        campo.setSelectionRange(campo.value.length, campo.value.length);
        fireEvent.keyPress(campo, { key: c, code: 'Digit' + c, charCode: c.charCodeAt(0), keyCode: c.charCodeAt(0) });
        await passo();
      }
    };
    campo.focus();
    return { campo, passo, digitar };
  };
  const confere = (campo: HTMLInputElement) => {
    const n = Number(campo.value);
    expect(casa(1)).toBe(n ? `Dado 1, mais ${n} do d20, total ${7 + n}` : 'Dado 1, total 7');
  };

  it('digitar 15', async () => {
    const t = await abrir();
    await t.digitar('15');
    expect(t.campo.value).toBe('15');
    confere(t.campo);
    expect(aviso()).toBe('Já com os 15 do d20.');
  });

  it('digitar 25 e sair do campo', async () => {
    const t = await abrir();
    await t.digitar('25');
    fireEvent.blur(t.campo);
    await t.passo();
    confere(t.campo);
  });

  it('colar 25 e sair do campo', async () => {
    const t = await abrir();
    fireEvent.paste(t.campo, { clipboardData: { getData: () => '25' } });
    await t.passo();
    fireEvent.blur(t.campo);
    await t.passo();
    expect(t.campo.value).toBe('20');
    confere(t.campo);
  });

  it('tecla End', async () => {
    const t = await abrir();
    await t.digitar('5');
    fireEvent.keyDown(t.campo, { key: 'End', code: 'End' });
    await t.passo();
    expect(t.campo.value).toBe('20');
    confere(t.campo);
  });

  it('apagar volta ao total sem dado', async () => {
    const t = await abrir();
    await t.digitar('5');
    t.campo.setSelectionRange(1, 1);
    fireEvent.keyDown(t.campo, { key: 'Backspace', code: 'Backspace' });
    await t.passo();
    expect(t.campo.value).toBe('');
    confere(t.campo);
  });
});

describe('TabelaDoDadoComponent: aviso do 1', () => {
  it('no singular', async () => {
    await montarCom(dado(4));
    tocar('1');
    expect(aviso()).toBe('Já com o 1 do d4.');
  });
});
