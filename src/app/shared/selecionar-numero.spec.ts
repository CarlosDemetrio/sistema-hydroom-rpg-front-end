import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { selecionarNumeroAoFocar } from './selecionar-numero';

const proximo = () => new Promise((r) => setTimeout(r));

describe('selecionar o número ao focar o campo', () => {
  let desligar: () => void;

  beforeEach(() => (desligar = selecionarNumeroAoFocar(document)));
  afterEach(() => {
    desligar();
    document.body.innerHTML = '';
  });

  const montar = (html: string) => {
    document.body.innerHTML = html;
    return document.querySelector('input')!;
  };
  const focar = async (campo: HTMLInputElement) => {
    campo.setSelectionRange(campo.value.length, campo.value.length);
    campo.focus();
    await proximo();
  };
  const selecao = (campo: HTMLInputElement) => [campo.selectionStart, campo.selectionEnd];
  const tocar = (alvo: Element, pointerType = 'touch') =>
    alvo.dispatchEvent(Object.assign(new MouseEvent('pointerdown', { bubbles: true }), { pointerType }));

  it.each([
    ['p-inputnumber', '<p-inputnumber><input value="10"></p-inputnumber>'],
    ['p-input-number', '<p-input-number><input value="10"></p-input-number>'],
    ['teclado numérico (dinheiro)', '<input inputmode="numeric" value="10">'],
    ['teclado decimal', '<input inputmode="decimal" value="10">'],
  ])('%s: ganha o foco com tudo selecionado', async (_, html) => {
    const campo = montar(html);
    await focar(campo);
    expect(selecao(campo)).toEqual([0, 2]);
  });

  it('um segundo clique do mouse não volta a selecionar: o cursor fica onde o navegador pôs', async () => {
    const campo = montar('<input inputmode="numeric" value="10">');
    tocar(campo, 'mouse'); // o foco veio do próprio clique
    await focar(campo);
    tocar(campo, 'mouse');
    campo.setSelectionRange(1, 1);
    campo.click();
    await proximo();
    expect(selecao(campo)).toEqual([1, 1]);
  });

  it.each([
    ['texto comum', '<input value="10">'],
    ['só leitura', '<input inputmode="numeric" value="10" readonly>'],
    ['desligado', '<p-inputnumber><input value="10" disabled></p-inputnumber>'],
  ])('%s: fica de fora', async (_, html) => {
    const campo = montar(html);
    await focar(campo);
    expect(selecao(campo)).toEqual([2, 2]);
  });

  // No toque o Chrome mantém a seleção no segundo toque: o cursor precisa ser posto aqui
  it('segundo toque com o dedo põe o cursor no ponto tocado', async () => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    tocar(campo); // o foco veio do próprio toque
    await focar(campo);
    const ponto = vi.fn(() => ({ offsetNode: campo, offset: 3 }));
    Object.assign(document, { caretPositionFromPoint: ponto });
    tocar(campo);
    campo.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 50, clientY: 8 }));

    expect(ponto).toHaveBeenCalledWith(50, 8);
    expect(selecao(campo)).toEqual([3, 3]);
    Reflect.deleteProperty(document, 'caretPositionFromPoint');
  });

  it('o primeiro toque não desfaz a própria seleção', async () => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    tocar(campo);
    await focar(campo);
    campo.click();

    expect(selecao(campo)).toEqual([0, 4]);
  });

  const comBotao = () =>
    montar('<p-inputnumber><input value="10"><button class="p-inputnumber-button"><span>+</span></button></p-inputnumber>');

  it('mais e menos no toque: o campo não fica focado (sem teclado) nem selecionado', async () => {
    const campo = comBotao();
    tocar(document.querySelector('span')!);
    await focar(campo); // o PrimeNG foca o campo ao apertar o botão
    expect(document.activeElement).not.toBe(campo);
    expect(selecao(campo)).toEqual([2, 2]);
  });

  it('mais e menos no mouse: o foco continua como era, sem selecionar', async () => {
    const campo = comBotao();
    tocar(document.querySelector('button')!, 'mouse');
    await focar(campo);
    expect(document.activeElement).toBe(campo);
    expect(selecao(campo)).toEqual([2, 2]);
  });

  it('depois do botão, chegar pelo teclado volta a selecionar', async () => {
    const campo = comBotao();
    tocar(document.querySelector('button')!);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    await focar(campo);
    expect(selecao(campo)).toEqual([0, 2]);
  });

  describe('campo focado por código, ainda não tocado pela pessoa', () => {
    const tocarEClicar = (campo: HTMLInputElement, pointerType: string) => {
      tocar(campo, pointerType);
      // O navegador desfaz a seleção antes do clique
      campo.setSelectionRange(campo.value.length, campo.value.length);
      campo.click();
    };

    it.each(['touch', 'mouse'])('%s: o primeiro toque mantém tudo selecionado e digitar substitui', async (tipo) => {
      const campo = montar('<input inputmode="numeric" value="3000">');
      await focar(campo);

      tocarEClicar(campo, tipo);

      expect(selecao(campo)).toEqual([0, 4]);
      campo.setRangeText('5', campo.selectionStart!, campo.selectionEnd!, 'end');
      expect(campo.value).toBe('5');
    });

    it('o toque seguinte põe o cursor', async () => {
      const campo = montar('<input inputmode="numeric" value="1234">');
      await focar(campo);
      Object.assign(document, { caretPositionFromPoint: () => ({ offsetNode: campo, offset: 3 }) });

      tocarEClicar(campo, 'touch');
      tocarEClicar(campo, 'touch');

      expect(selecao(campo)).toEqual([3, 3]);
      Reflect.deleteProperty(document, 'caretPositionFromPoint');
    });

    it('o clique seguinte do mouse deixa o cursor onde o navegador pôs', async () => {
      const campo = montar('<input inputmode="numeric" value="1234">');
      await focar(campo);

      tocarEClicar(campo, 'mouse');
      tocarEClicar(campo, 'mouse');

      expect(selecao(campo)).toEqual([4, 4]);
    });

    it('depois de digitar pelo teclado, o clique não volta a selecionar', async () => {
      const campo = montar('<input inputmode="numeric" value="1234">');
      await focar(campo);
      campo.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true }));

      tocarEClicar(campo, 'mouse');

      expect(selecao(campo)).toEqual([4, 4]);
    });
  });
});
