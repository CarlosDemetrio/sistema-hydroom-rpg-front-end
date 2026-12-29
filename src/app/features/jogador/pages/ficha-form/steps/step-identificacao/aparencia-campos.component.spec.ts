import { render } from '@testing-library/angular';
import { vi } from 'vitest';

import { APARENCIA_VAZIA } from '@core/calculo/aparencia';
import { Aparencia } from '@core/models/aparencia.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  registrarInputs,
  registrarOutputs,
  setInput,
} from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { AparenciaCamposComponent } from './aparencia-campos.component';
import { digitar } from '@shared/altura/digitar.testing';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(AparenciaCamposComponent, ['valor', 'raca', 'isMestre', 'mostrarErros', 'isNpc', 'errosServidor', 'voltarPara']);
registrarOutputs(AparenciaCamposComponent, ['mudou']);

const raca = (id: number, nome: string, extra: Record<string, unknown> = {}) => ({ id, nome, ...extra });
const ikaruz = raca(1, 'Ikarúz', {
  alturaMin: 100,
  alturaMax: 140,
  coresOlhos: ['azul-celeste', 'violeta'],
});
const livre = raca(2, 'Humano');

async function montar(inputs: Record<string, unknown> = {}) {
  const r = await render(AparenciaCamposComponent, { detectChangesOnRender: false });
  const comp = r.fixture.componentInstance;
  const emitido = vi.fn<(a: Aparencia) => void>();
  comp.mudou.subscribe(emitido);
  const atualizar = async (novos: Record<string, unknown>) => {
    for (const [nome, valor] of Object.entries(novos)) setInput(comp, nome, valor);
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  await atualizar({ valor: APARENCIA_VAZIA, raca: ikaruz, ...inputs });
  const el = r.fixture.nativeElement as HTMLElement;
  const texto = () => el.textContent!.replace(/\s+/g, ' ');
  const ultimo = () => emitido.mock.calls.at(-1)![0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = comp as any;
  return { ...r, c, el, texto, ultimo, atualizar, emitido };
}

describe('AparenciaCamposComponent', () => {
  it('altura: digitada em metros sai em centímetros e volta em metros', async () => {
    const t = await montar();
    t.c.mudarAltura(1.72);
    expect(t.ultimo().altura).toBe(172);

    await t.atualizar({ valor: { ...APARENCIA_VAZIA, altura: 172 } });
    expect(t.el.querySelector<HTMLInputElement>('#aparencia-altura')!.value).toBe('1,72 m');
  });

  // FE-73: o Tab do teclado físico e o texto colado passavam direto, e viravam 20,00 m
  it('altura: "172" saindo com Tab vira 1,72 m', async () => {
    const t = await montar({ raca: livre });
    const campo = t.el.querySelector<HTMLInputElement>('#aparencia-altura')!;
    digitar(campo, '172', 'Tab');
    expect(campo.value).toBe('1,72 m');
    expect(t.ultimo().altura).toBe(172);
  });

  it.each(['1.72', '1,72', '172', ' 1.72 m '])('altura: "%s" colado vira 1,72 m', async (colado) => {
    const t = await montar({ raca: livre });
    const campo = t.el.querySelector<HTMLInputElement>('#aparencia-altura')!;
    campo.focus();
    const evento = new Event('paste', { bubbles: true, cancelable: true });
    Object.assign(evento, { clipboardData: { getData: () => colado } });
    campo.dispatchEvent(evento);
    campo.blur();

    expect(campo.value).toBe('1,72 m');
    expect(t.ultimo().altura).toBe(172);
  });

  // Texto que chega de uma vez sem evento de colar (teclado do celular, preenchimento)
  it('altura: "1.72" posto de uma vez no campo vira 1,72 m', async () => {
    const t = await montar({ raca: livre });
    const campo = t.el.querySelector<HTMLInputElement>('#aparencia-altura')!;
    campo.focus();
    campo.value = '1.72';
    campo.blur();

    expect(campo.value).toBe('1,72 m');
    expect(t.ultimo().altura).toBe(172);
  });

  // '2' e separadores continuam como sempre: 2 m, 1,72 m
  it.each([
    ['172', 'blur', 172, '1,72 m'],
    ['172', 'Enter', 172, '1,72 m'],
    ['105', 'blur', 105, '1,05 m'],
    ['1,72', 'blur', 172, '1,72 m'],
    ['1.72', 'blur', 172, '1,72 m'],
    ['2', 'blur', 200, '2,00 m'],
    ['17', 'blur', 1700, '17,00 m'],
  ] as const)('(FE-70) altura digitada "%s" e %s: %i cm, "%s"', async (teclas, sair, cm, escrito) => {
    const t = await montar();
    const campo = t.el.querySelector<HTMLInputElement>('#aparencia-altura')!;

    digitar(campo, teclas, sair);

    expect(t.ultimo().altura).toBe(cm);
    expect(campo.value).toBe(escrito);
  });

  it('a idade abre o teclado de números inteiros', async () => {
    const t = await montar();

    expect(t.el.querySelector('#aparencia-idade')!.getAttribute('inputmode')).toBe('numeric');
  });

  it('mostra a faixa da raça e avisa o que está fora dela', async () => {
    const t = await montar({ valor: { ...APARENCIA_VAZIA, altura: 190 } });

    expect(t.texto()).toContain('de 1,00 a 1,40 m');
    expect(t.texto()).toContain('Altura 1,90 m fora da faixa de Ikarúz');
    expect(t.texto()).toContain('Ajuste o valor ou peça uma exceção ao Mestre.');
    expect(t.el.querySelector('p-toggleswitch')).toBeNull();
  });

  it('Mestre com violação pode aceitar mesmo assim; jogador liberado vê que o Mestre liberou', async () => {
    const mestre = await montar({ isMestre: true, valor: { ...APARENCIA_VAZIA, altura: 190 } });
    expect(mestre.texto()).toContain('Aceitar mesmo assim (exceção do Mestre)');
    mestre.c.liberar(true);
    expect(mestre.ultimo().foraDaRacaLiberado).toBe(true);

    await mestre.atualizar({
      isMestre: false,
      valor: { ...APARENCIA_VAZIA, altura: 190, foraDaRacaLiberado: true },
    });
    expect(mestre.texto()).toContain('O Mestre liberou');
  });

  it('jogador que muda um valor perde a exceção; o Mestre não', async () => {
    const liberada = { ...APARENCIA_VAZIA, altura: 190, foraDaRacaLiberado: true };
    const jogador = await montar({ valor: liberada });
    jogador.c.mudarAltura(2);
    expect(jogador.ultimo().foraDaRacaLiberado).toBe(false);

    await jogador.atualizar({ isMestre: true, valor: { ...liberada } });
    jogador.c.mudarAltura(2.1);
    expect(jogador.ultimo().foraDaRacaLiberado).toBe(true);
  });

  it('raça com lista mostra só as cores dela, mais o valor já gravado', async () => {
    const t = await montar({ valor: { ...APARENCIA_VAZIA, olhos: 'verdes' } });

    expect(t.c.opcoes('olhos')).toEqual(['azul-celeste', 'violeta', 'verdes']);
    expect(t.el.querySelector('p-select #aparencia-olhos, p-select input#aparencia-olhos')).toBeTruthy();
    // sem lista: campo livre
    expect(t.el.querySelector('input#aparencia-cabelo[pinputtext]')).toBeTruthy();
  });

  it('cor gravada que só difere em caixa e acento fica selecionada sem duplicar', async () => {
    const t = await montar({ valor: { ...APARENCIA_VAZIA, olhos: 'Azul-Celeste' } });

    expect(t.c.opcoes('olhos')).toEqual(['Azul-Celeste', 'violeta']);
  });

  it('jogador não digita fora da lista, Mestre digita', async () => {
    const jogador = await montar();
    expect(jogador.el.querySelector('p-select input#aparencia-olhos')).toBeNull();

    await jogador.atualizar({ isMestre: true });
    expect(jogador.el.querySelector('p-select input#aparencia-olhos')).toBeTruthy();
  });

  it('trocar de raça mantém os valores e lista o que deixou de valer', async () => {
    const valor = { ...APARENCIA_VAZIA, altura: 180, olhos: 'verdes' };
    const t = await montar({ raca: livre, valor });
    expect(t.texto()).not.toContain('deixou de valer');

    await t.atualizar({ raca: ikaruz });

    expect(t.texto()).toContain('Com Ikarúz, deixou de valer: altura, olhos.');
    expect(t.emitido).not.toHaveBeenCalled();
  });

  it('o motivo do servidor aparece no próprio campo', async () => {
    const t = await montar({ errosServidor: { altura: 'Altura não pode ser apagada' } });

    expect(t.texto()).toContain('Altura não pode ser apagada');
  });

  it('duas mudanças antes de o pai devolver o valor não se apagam', async () => {
    const t = await montar();

    t.c.mudarTexto('olhos', 'violeta', 100);
    t.c.mudarTexto('origem', 'Norte', 200);

    expect(t.ultimo()).toMatchObject({ olhos: 'violeta', origem: 'Norte' });
  });

  it('obrigatórios levam asterisco, menos no NPC, e avisam quando pedido', async () => {
    const t = await montar({ mostrarErros: true });
    expect(t.texto()).toContain('Altura *');
    expect(t.texto()).toContain('Informe a altura.');

    await t.atualizar({ isNpc: true });
    expect(t.texto()).not.toContain('Altura *');
    expect(t.texto()).not.toContain('Informe a altura.');
  });

  it('valor liberado recusado: "Voltar para 30" devolve o valor e a liberação', async () => {
    const t = await montar({
      valor: { ...APARENCIA_VAZIA, idade: 31 },
      errosServidor: { idade: 'Só o Mestre pode mudar este valor liberado.' },
      voltarPara: { idade: 30 },
    });
    expect(t.texto()).toContain('Só o Mestre pode mudar este valor liberado.');

    const botao = [...t.el.querySelectorAll('button')].find((b) => b.textContent!.includes('Voltar para 30'))!;
    botao.click();

    expect(t.ultimo()).toEqual({ ...APARENCIA_VAZIA, idade: 30, foraDaRacaLiberado: true });
  });

  describe('bloco opcional (FE-122)', () => {
    const aberto = (el: HTMLElement) =>
      el.querySelector('.p-fieldset-toggle-button')!.getAttribute('aria-expanded') === 'true';

    it('vazio fica fechado, com altura, idade, olhos e cabelo de fora dele', async () => {
      const t = await montar();

      expect(aberto(t.el)).toBe(false);
      expect(t.el.querySelector('p-fieldset #aparencia-altura, p-fieldset #aparencia-olhos')).toBeNull();
      expect(t.el.querySelector('p-fieldset #aparencia-peso')).toBeTruthy();
      expect(t.el.querySelector('p-fieldset #aparencia-pele')).toBeTruthy();
      expect(t.el.querySelector('p-fieldset #aparencia-origem')).toBeTruthy();
    });

    it.each([
      ['peso preenchido', { valor: { ...APARENCIA_VAZIA, peso: 30 } }],
      ['peso fora da raça', { raca: raca(3, 'Leve', { pesoMax: 10 }), valor: { ...APARENCIA_VAZIA, peso: 30 } }],
      ['pele recusada pelo servidor', { errosServidor: { pele: 'Cor recusada' } }],
    ])('abre sozinho: %s', async (_, inputs) => {
      const t = await montar(inputs);

      expect(aberto(t.el)).toBe(true);
    });
  });

  describe('"Sortear pela raça" (FE-244)', () => {
    const botao = (el: HTMLElement, rotulo = 'Sortear') =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(rotulo));
    const completa = raca(4, 'Ferro', {
      alturaMin: 150,
      alturaMax: 150,
      idadeMin: 30,
      idadeMax: 30,
      coresOlhos: ['cinza'],
    });
    const faixa = raca(5, 'Cobre', {
      alturaMin: 150,
      alturaMax: 160,
      idadeMin: 30,
      idadeMax: 40,
      coresOlhos: ['cinza'],
    });
    const tocar = async (t: Awaited<ReturnType<typeof montar>>, rotulo: string) => {
      botao(t.el, rotulo)!.click();
      t.fixture.detectChanges();
      await t.atualizar({ valor: t.ultimo() });
    };

    it('um toque, uma emissão só, e diz o que sorteou', async () => {
      const t = await montar({ raca: completa, isNpc: true });

      botao(t.el, 'Sortear pela raça')!.click();
      t.fixture.detectChanges();

      expect(t.emitido).toHaveBeenCalledTimes(1);
      expect(t.ultimo()).toEqual({ ...APARENCIA_VAZIA, altura: 150, idade: 30, olhos: 'cinza' });
      expect(t.el.querySelector('[role=status]')!.textContent).toContain(
        'Sorteado: altura, idade e olhos. Você pode mudar.',
      );
      // Um valor só em cada campo: o botão continua, e o resultado é igual
      await t.atualizar({ valor: t.ultimo() });
      await tocar(t, 'Sortear de novo');
      expect(t.ultimo()).toEqual({ ...APARENCIA_VAZIA, altura: 150, idade: 30, olhos: 'cinza' });
    });

    it('sorteia de novo quantas vezes quiser e nunca muda o que foi digitado', async () => {
      const t = await montar({ raca: faixa, valor: { ...APARENCIA_VAZIA, olhos: 'verdes' } });
      const sorteio = vi.spyOn(Math, 'random').mockReturnValue(0);

      await tocar(t, 'Sortear pela raça');
      expect(t.ultimo()).toMatchObject({ altura: 150, idade: 30, olhos: 'verdes' });
      sorteio.mockReturnValue(0.999);
      await tocar(t, 'Sortear de novo');

      expect(t.ultimo()).toMatchObject({ altura: 160, idade: 40, olhos: 'verdes' });
      expect(t.emitido).toHaveBeenCalledTimes(2);
      sorteio.mockRestore();
    });

    it('o que a pessoa mudou à mão depois do sorteio fica', async () => {
      const t = await montar({ raca: faixa });
      const sorteio = vi.spyOn(Math, 'random').mockReturnValue(0);
      await tocar(t, 'Sortear pela raça');

      t.c.mudar('idade', 33);
      await t.atualizar({ valor: t.ultimo() });
      sorteio.mockReturnValue(0.999);
      await tocar(t, 'Sortear de novo');

      expect(t.ultimo()).toMatchObject({ altura: 160, idade: 33 });
      expect(t.el.querySelector('[role=status]')!.textContent).toContain('Sorteado: altura e olhos. Você pode mudar.');
      sorteio.mockRestore();
    });

    it('trocar de raça mantém o sorteado como valor da pessoa', async () => {
      const t = await montar({ raca: completa });
      await tocar(t, 'Sortear pela raça');

      await t.atualizar({ raca: faixa });

      expect(botao(t.el)).toBeUndefined();
    });

    it('some quando não há o que preencher e sem raça', async () => {
      const t = await montar({
        raca: completa,
        valor: { ...APARENCIA_VAZIA, altura: 1, idade: 1, olhos: 'verdes' },
      });
      expect(botao(t.el)).toBeUndefined();

      await t.atualizar({ raca: null, valor: APARENCIA_VAZIA });
      expect(botao(t.el)).toBeUndefined();

      await t.atualizar({ raca: livre });
      expect(botao(t.el)).toBeUndefined();
    });
  });

  it('jogador com cor em lista lê que outra se pede ao Mestre (FE-244)', async () => {
    const frase = 'Só aparecem as cores da raça. Quer outra? Peça ao Mestre.';
    const t = await montar();
    expect(t.texto()).toContain(frase);

    await t.atualizar({ isMestre: true });
    expect(t.texto()).not.toContain(frase);

    await t.atualizar({ isMestre: false, raca: livre });
    expect(t.texto()).not.toContain(frase);
  });
});
