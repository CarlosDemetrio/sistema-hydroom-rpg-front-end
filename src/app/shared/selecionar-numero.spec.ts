import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
  /** Foco dado pela tela ou pelo teclado */
  const focar = async (campo: HTMLInputElement) => {
    campo.setSelectionRange(campo.value.length, campo.value.length);
    campo.focus();
    await proximo();
  };
  const selecao = (campo: HTMLInputElement) => [campo.selectionStart, campo.selectionEnd];
  const evento = (alvo: Element, tipo: string, extra: { pointerType?: string; key?: string } & MouseEventInit = {}) => {
    const { pointerType, key, ...mouse } = extra;
    alvo.dispatchEvent(Object.assign(new MouseEvent(tipo, { bubbles: true, ...mouse }), { pointerType, key }));
  };

  /**
   * Um toque ou clique na ordem medida no WebKit e no Chromium. Se o campo estava selecionado ao
   * apertar, o navegador só solta a seleção DEPOIS do clique; senão, o cursor já está posto antes.
   */
  const tocar = (campo: HTMLInputElement, ponto: number, pointerType = 'touch', arrastarAte = ponto) => {
    evento(campo, 'pointerdown', { pointerType });
    evento(campo, 'mousedown');
    const estavaSelecionado = campo === document.activeElement && campo.selectionStart !== campo.selectionEnd;
    if (campo !== document.activeElement) campo.focus();
    const soltar = () => campo.setSelectionRange(Math.min(ponto, arrastarAte), Math.max(ponto, arrastarAte));
    if (!estavaSelecionado) soltar();
    evento(campo, 'mouseup');
    evento(campo, 'click');
    if (estavaSelecionado) soltar();
  };
  const digitar = (campo: HTMLInputElement, texto: string) => {
    for (const key of texto) {
      evento(campo, 'keydown', { key });
      campo.setRangeText(key, campo.selectionStart!, campo.selectionEnd!, 'end');
    }
  };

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

  it.each([
    ['texto comum', '<input value="10">'],
    ['só leitura', '<input inputmode="numeric" value="10" readonly>'],
    ['desligado', '<p-inputnumber><input value="10" disabled></p-inputnumber>'],
  ])('%s: fica de fora', async (_, html) => {
    const campo = montar(html);
    await focar(campo);
    expect(selecao(campo)).toEqual([2, 2]);
  });

  describe.each(['touch', 'mouse'])('%s', (tipo) => {
    describe.each([
      ['campo sem foco', false],
      ['campo que a tela já focou', true],
    ])('%s', (_, focado) => {
      const abrir = async () => {
        const campo = montar('<p-inputnumber><input value="-100"></p-inputnumber>');
        if (focado) await focar(campo);
        return campo;
      };

      it('digitar logo após o primeiro toque substitui', async () => {
        const campo = await abrir();
        tocar(campo, 4, tipo);
        digitar(campo, '-50'); // sem esperar nada
        await proximo();
        digitar(campo, '7');
        expect(campo.value).toBe('-507');
      });

      it('digitar com calma após o primeiro toque substitui', async () => {
        const campo = await abrir();
        tocar(campo, 2, tipo);
        await proximo();
        expect(selecao(campo)).toEqual([0, 4]);
        digitar(campo, '-50');
        expect(campo.value).toBe('-50');
      });

      it('o segundo toque deixa pôr o cursor no meio', async () => {
        const campo = await abrir();
        tocar(campo, 4, tipo);
        await proximo();
        tocar(campo, 2, tipo);
        await proximo();
        expect(selecao(campo)).toEqual([2, 2]);
      });

      it('arrastar escolhe só o trecho arrastado', async () => {
        const campo = await abrir();
        tocar(campo, 1, tipo, 3);
        await proximo();
        expect(selecao(campo)).toEqual([1, 3]);
      });

      it('sair do campo e voltar é um primeiro toque de novo', async () => {
        const campo = await abrir();
        tocar(campo, 4, tipo);
        await proximo();
        campo.blur();
        tocar(campo, 4, tipo);
        await proximo();
        expect(selecao(campo)).toEqual([0, 4]);
      });
    });
  });

  it('depois de digitar pelo teclado, o toque põe o cursor', async () => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    await focar(campo);
    digitar(campo, '567');
    tocar(campo, 1);
    await proximo();
    expect(selecao(campo)).toEqual([1, 1]);
  });

  it('o navegador que mexe no cursor depois do clique não ganha da seleção', async () => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    tocar(campo, 4);
    campo.setSelectionRange(4, 4);
    await proximo();
    expect(selecao(campo)).toEqual([0, 4]);
  });

  it('digitar logo após o foco dado pela tela substitui', () => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    campo.focus();
    campo.setSelectionRange(4, 4);
    digitar(campo, '50');
    expect(campo.value).toBe('50');
  });

  it('rolar a tela a partir do campo não estraga o foco seguinte', async () => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    evento(campo, 'pointerdown', { pointerType: 'touch' });
    evento(campo, 'pointercancel', { pointerType: 'touch' });
    await focar(campo);
    expect(selecao(campo)).toEqual([0, 4]);
  });

  // No iPhone, tocar em cima do texto selecionado abre o menu e não gera mousedown nem clique
  describe('toque em cima do número selecionado no iPhone', () => {
    const encostar = (campo: HTMLInputElement) => evento(campo, 'pointerdown', { pointerType: 'touch' });

    it('campo que a tela focou: o primeiro toque mantém tudo selecionado, o segundo solta', async () => {
      const campo = montar('<input inputmode="numeric" value="1234">');
      await focar(campo);
      encostar(campo);
      expect(selecao(campo)).toEqual([0, 4]);
      encostar(campo);
      expect(selecao(campo)).toEqual([4, 4]);
    });

    it('se o segundo toque virar rolagem, a seleção volta', async () => {
      const campo = montar('<input inputmode="numeric" value="1234">');
      tocar(campo, 4);
      await proximo();
      encostar(campo);
      evento(campo, 'pointercancel', { pointerType: 'touch' });
      expect(selecao(campo)).toEqual([0, 4]);
    });

    it('se o segundo toque for longo, vale o trecho que o iPhone escolheu', async () => {
      const campo = montar('<input inputmode="numeric" value="1234">');
      tocar(campo, 4);
      await proximo();
      encostar(campo);
      campo.setSelectionRange(1, 3);
      evento(campo, 'pointercancel', { pointerType: 'touch' });
      expect(selecao(campo)).toEqual([1, 3]);
    });
  });

  it.each([
    ['botão direito', { button: 2 }],
    ['clique com Shift', { shiftKey: true }],
  ])('%s não solta a seleção', async (_, extra) => {
    const campo = montar('<input inputmode="numeric" value="1234">');
    await focar(campo);
    evento(campo, 'mousedown', extra);
    expect(selecao(campo)).toEqual([0, 4]);
  });

  describe('mais e menos', () => {
    const comBotao = () =>
      montar('<p-inputnumber><input value="10"><button class="p-inputnumber-button"><span>+</span></button></p-inputnumber>');
    const apertar = (alvo: Element, pointerType: string) => evento(alvo, 'pointerdown', { pointerType });

    it('no toque: o campo não fica focado (sem teclado) nem selecionado', async () => {
      const campo = comBotao();
      apertar(document.querySelector('span')!, 'touch');
      await focar(campo); // o PrimeNG foca o campo ao apertar o botão
      expect(document.activeElement).not.toBe(campo);
      expect(selecao(campo)).toEqual([2, 2]);
    });

    it('no toque, com o campo já em uso: o foco (e o teclado) fica', async () => {
      const campo = comBotao();
      tocar(campo, 2);
      await proximo();
      apertar(document.querySelector('span')!, 'touch');
      campo.focus();
      await proximo();
      expect(document.activeElement).toBe(campo);
    });

    it('no mouse: o foco continua como era, sem selecionar', async () => {
      const campo = comBotao();
      apertar(document.querySelector('button')!, 'mouse');
      await focar(campo);
      expect(document.activeElement).toBe(campo);
      expect(selecao(campo)).toEqual([2, 2]);
    });

    it('depois do botão, tocar no campo seleciona', async () => {
      const campo = comBotao();
      apertar(document.querySelector('button')!, 'mouse');
      await focar(campo);
      tocar(campo, 2, 'mouse');
      await proximo();
      expect(selecao(campo)).toEqual([0, 2]);
    });

    it.each(['touch', 'mouse'])('%s: depois do botão, a tela que foca o campo volta a selecionar', async (tipo) => {
      const campo = comBotao();
      const mais = document.querySelector('button')!;
      apertar(mais, tipo);
      await focar(campo);
      evento(mais, 'click');
      campo.blur();
      await focar(campo);
      expect(document.activeElement).toBe(campo);
      expect(selecao(campo)).toEqual([0, 2]);
    });

    it('depois do botão, chegar pelo teclado volta a selecionar', async () => {
      const campo = comBotao();
      apertar(document.querySelector('button')!, 'touch');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
      await focar(campo);
      expect(selecao(campo)).toEqual([0, 2]);
    });
  });
});
