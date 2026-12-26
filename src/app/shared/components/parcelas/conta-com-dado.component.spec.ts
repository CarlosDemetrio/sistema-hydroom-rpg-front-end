import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { Input, signal } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { RolagensService } from '@core/services/rolagens.service';
import { AuthService } from '@services/auth.service';
import { ThemeService } from '@services/theme.service';
import { ContaAberta, ContaComDadoComponent } from './conta-com-dado.component';
import { ParcelasComponent } from './parcelas.component';
import { TabelaDoDadoComponent } from './tabela-do-dado.component';

// O Vitest daqui não compila input() e output(): o registro é feito à mão
for (const nome of ['conta', 'dado', 'de', 'daFicha', 'jogoId']) Input({ isSignal: true, alias: nome } as Input)(ContaComDadoComponent.prototype, nome);
for (const nome of ['parcelas', 'total', 'numero', 'comLigacao']) Input({ isSignal: true, alias: nome } as Input)(ParcelasComponent.prototype, nome);
for (const nome of ['bonus', 'faces', 'daFicha', 'chave', 'semFrase', 'marcada']) Input({ isSignal: true, alias: nome } as Input)(TabelaDoDadoComponent.prototype, nome);

const falso = vi.hoisted(() => ({ semArquivo: false, mesas: 0, rolar: vi.fn(), pular: vi.fn(), fecha: vi.fn() }));
vi.mock('@shared/components/dado/desenho-dados', () => ({
  get TEM_3D() {
    if (falso.semArquivo) throw new Error('arquivo não baixou');
    return true;
  },
  MesaA: class {
    constructor() { falso.mesas++; }
    rolar = falso.rolar;
    pular = falso.pular;
    fecha = falso.fecha;
  },
}));

const bba = (total: number, nome = 'B.B.A'): ContaAberta => ({ nome, total, parcelas: [{ rotulo: 'Atributos', valor: total }] });
const FRASE = /Ache o número do d/;

describe('rolar o dado na gaveta do bônus', () => {
  let ligada = true;
  let acabar: () => void;

  beforeEach(() => {
    ligada = true;
    Object.assign(falso, { semArquivo: false, mesas: 0 });
    for (const f of [falso.rolar, falso.pular, falso.fecha]) f.mockReset();
    falso.rolar.mockImplementation(() => new Promise<void>((fim) => { acabar = fim; }));
    falso.pular.mockImplementation(() => acabar?.());
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    sempre(14);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const sempre = (valor: number) => vi.spyOn(crypto, 'getRandomValues').mockImplementation((b) => {
    (b as Uint32Array)[0] = valor - 1;
    return b;
  });

  async function abrir(inputs: Record<string, unknown> = {}, deferBlockBehavior = DeferBlockBehavior.Playthrough) {
    const tela = await render(ContaComDadoComponent, {
      inputs: { conta: bba(6), dado: 20, jogoId: 3, ...inputs },
      deferBlockBehavior,
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 1 }), saiu: signal(false) } },
        { provide: ThemeService, useValue: { temaId: signal('escama'), isDarkMode: signal(true) } },
        { provide: PartesJogoService, useValue: { ligada: (_p: string, jogo: number) => ligada && jogo === 3 } },
      ],
    });
    const esperar = async () => { await tela.fixture.whenStable(); tela.fixture.detectChanges(); };
    const trocar = async (novos: Record<string, unknown>) => {
      await tela.rerender({ inputs: novos, partialUpdate: true });
      await esperar();
    };
    const rolar = async () => { fireEvent.click(screen.getByRole('button', { name: /^Rolar d/ })); await esperar(); };
    // o fim do dado passa por várias promessas até chegar à tela
    const parar = async () => { acabar(); await new Promise((r) => setTimeout(r)); await esperar(); };
    const terminar = async () => {
      await vi.waitFor(async () => { await esperar(); expect(falso.rolar).toHaveBeenCalled(); });
      await parar();
    };
    const linha = () => tela.container.querySelector('.linha')!.textContent!.replace(/\s+/g, ' ').trim();
    const total = () => tela.container.querySelector('[data-total]')!.textContent!.trim();
    const marcadas = () => [...tela.container.querySelectorAll('li.marcada .dado')].map((e) => e.textContent!.trim());
    return { ...tela, esperar, trocar, rolar, parar, terminar, linha, total, marcadas, rolagens: TestBed.inject(RolagensService) };
  }

  it('só ao terminar mostra a conta, diz o total e marca a casa', async () => {
    const t = await abrir();
    expect(screen.getByText(FRASE)).toBeTruthy();
    await t.rolar();
    expect(t.marcadas()).toEqual([]);
    expect(t.total()).toBe('');
    expect(t.linha()).not.toContain('= 20');

    await t.terminar();
    expect(t.linha()).toContain('14 + 6 = 20');
    expect(t.total()).toBe('Total 20');
    expect(t.marcadas()).toEqual(['14']);
    expect(falso.rolar.mock.calls[0][0]).toEqual([{ faces: 20, valor: 14, fora: false }]);
    expect(t.rolagens.ultimas()[0]).toEqual({
      texto: 'B.B.A: 1d20 + 6', rolagem: { dados: [{ faces: 20, valor: 14, fora: false }], soma: 6, total: 20 },
    });
  });

  it('tocar no meio pula e não sorteia de novo; tocar depois sorteia outro', async () => {
    const t = await abrir();
    await t.rolar();
    await vi.waitFor(async () => { await t.esperar(); expect(falso.rolar).toHaveBeenCalled(); });
    await t.rolar();
    expect(t.linha()).toContain('14 + 6 = 20');
    expect(t.rolagens.ultimas()).toHaveLength(1);

    sempre(3);
    await t.rolar();
    expect(t.marcadas()).toEqual([]);
    expect(t.rolagens.ultimas()).toHaveLength(2);
    await t.parar();
    expect(t.total()).toBe('Total 9');
  });

  it('fechar no meio deixa a rolagem em "Últimas" e a gaveta abre limpa', async () => {
    const t = await abrir();
    await t.rolar();
    t.fixture.destroy();
    expect(t.rolagens.ultimas()).toHaveLength(1);
    TestBed.resetTestingModule();
    const nova = await abrir();
    expect(nova.marcadas()).toEqual([]);
    expect(screen.getByText(FRASE)).toBeTruthy();
  });

  it('o bônus muda com a gaveta aberta: o dado fica e a conta se refaz', async () => {
    const t = await abrir();
    await t.rolar();
    await t.terminar();
    await t.trocar({ conta: bba(4) });
    expect(t.linha()).toContain('14 + 4 = 18');
    expect(t.marcadas()).toEqual(['14']);
    await t.trocar({ conta: bba(-3) });
    expect(t.linha()).toContain('14 − 3 = 11');
    await t.trocar({ conta: bba(0) });
    expect(t.linha()).toContain('14');
    expect(t.linha()).not.toContain('=');
  });

  it('outro número ou outro dado do jogo limpa tudo', async () => {
    const t = await abrir();
    await t.rolar();
    await t.terminar();
    await t.trocar({ conta: bba(2, 'Defesa') });
    expect(t.marcadas()).toEqual([]);
    expect(screen.getByText(FRASE)).toBeTruthy();

    await t.rolar();
    await t.terminar();
    sempre(5);
    await t.trocar({ dado: 12 });
    expect(t.marcadas()).toEqual([]);
    falso.rolar.mockClear(); // a mesa nova só lança depois de baixar
    await t.rolar();
    await t.terminar();
    expect(t.total()).toBe('Total 7');
    expect(falso.rolar.mock.calls.at(-1)![0]).toEqual([{ faces: 12, valor: 5, fora: false }]);
    expect(screen.getByRole('button', { name: 'Rolar d12' })).toBeTruthy();
  });

  it('número da ascensão escolhido à mão antes de rolar: o toque sorteia os dois', async () => {
    const t = await abrir({ daFicha: { ascensao: { nome: 'd4', faces: 4 }, anulaCom: null, sorte: null } });
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    await t.esperar();
    await t.rolar();
    await t.terminar();
    // o sorteio fixo em 14 dá 2 no d4
    expect(t.linha()).toContain('14 + 2 + 6 = 22');
    expect(t.total()).toBe('Total 22');
  });

  it.each([{ jogoId: null }, { jogoId: 9 }, { dado: null }])('parte desligada ou sem dado não tem botão: %o', async (inputs) => {
    await abrir(inputs);
    expect(screen.queryByRole('button', { name: /^Rolar/ })).toBeNull();
  });

  it('ninguém tocou: o desenho não é criado', async () => {
    const t = await abrir();
    expect(t.container.querySelector('app-mesa-de-dados')).toBeNull();
    expect(falso.mesas).toBe(0);
  });

  it('o desenho não baixou: o resultado aparece direto', async () => {
    falso.semArquivo = true;
    const t = await abrir();
    await t.rolar();
    await vi.waitFor(async () => { await t.esperar(); expect(t.total()).toBe('Total 20'); });
  });

  it('o bloco do desenho falhou: o segundo toque também mostra o resultado direto', async () => {
    const t = await abrir({}, DeferBlockBehavior.Manual);
    await t.rolar();
    const [bloco] = await t.fixture.getDeferBlocks();
    await bloco.render(DeferBlockState.Error);
    await t.esperar();
    expect(t.total()).toBe('Total 20');

    sempre(3);
    await t.rolar();
    expect(t.total()).toBe('Total 9');
    expect(t.marcadas()).toEqual(['3']);
  });

  it('movimento reduzido: linha e casa na hora', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') }));
    const t = await abrir();
    await t.rolar();
    expect(t.linha()).toContain('14 + 6 = 20');
    expect(t.marcadas()).toEqual(['14']);
  });

  it('rolar não chama o servidor nem mexe na ficha', async () => {
    const conta = bba(6);
    const antes = structuredClone(conta);
    const t = await abrir({ conta });
    await t.rolar();
    await t.terminar();
    expect(TestBed.inject(HttpTestingController).match(() => true)).toEqual([]);
    expect(conta).toEqual(antes);
  });

  describe('com o dado da ascensão', () => {
    const comAscensao = (mais: Partial<{ faces: number; sorte: number | null }> = {}) => ({
      daFicha: { ascensao: { nome: `d${mais.faces ?? 4}`, faces: mais.faces ?? 4 }, anulaCom: null, sorte: mais.sorte ?? null },
    });
    /** O primeiro sorteio é o do teste, o segundo o da ascensão */
    const emOrdem = (...valores: number[]) => {
      let i = 0;
      vi.spyOn(crypto, 'getRandomValues').mockImplementation((b) => {
        (b as Uint32Array)[0] = valores[i++ % valores.length] - 1;
        return b;
      });
    };
    const escolhido = (c: Element) => [...c.querySelectorAll('[aria-pressed="true"]')].map((e) => e.textContent!.trim());

    beforeEach(() => emOrdem(14, 3));

    it('um toque rola os dois: conta, casa marcada e d4 escolhido', async () => {
      const t = await abrir(comAscensao());
      await t.rolar();
      expect(t.total()).toBe('');
      expect(escolhido(t.container)).toEqual([]);
      await t.terminar();

      expect(t.linha()).toContain('14 + 3 + 6 = 23');
      expect(t.total()).toBe('Total 23');
      expect(t.marcadas()).toEqual(['14']);
      expect(t.container.querySelector('li.marcada .dado')!.nextElementSibling!.textContent!.trim()).toBe('23');
      expect(escolhido(t.container)).toEqual(['3']);
      // só o d20 vai à mesa: os dois não cabem na linha sem cobrir a conta
      expect(falso.rolar.mock.calls[0][0]).toEqual([{ faces: 20, valor: 14, fora: false }]);
      expect(t.rolagens.ultimas()[0]).toEqual({
        texto: 'B.B.A: 1d20 + 1d4 + 6',
        rolagem: { dados: [{ faces: 20, valor: 14, fora: false }, { faces: 4, valor: 3, fora: false }], soma: 6, total: 23 },
      });
    });

    it('tocar em outro número do d4 refaz a conta; o 14 fica', async () => {
      const t = await abrir(comAscensao());
      await t.rolar();
      await t.terminar();
      fireEvent.click(screen.getByRole('button', { name: '1' }));
      await t.esperar();
      expect(t.linha()).toContain('14 + 1 + 6 = 21');
      expect(t.marcadas()).toEqual(['14']);
    });

    it('pular no meio já mostra a conta com os dois', async () => {
      const t = await abrir(comAscensao());
      await t.rolar();
      await vi.waitFor(async () => { await t.esperar(); expect(falso.rolar).toHaveBeenCalled(); });
      await t.rolar();
      expect(t.linha()).toContain('14 + 3 + 6 = 23');
      expect(t.rolagens.ultimas()).toHaveLength(1);
    });

    it('movimento reduzido: os dois na hora', async () => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') }));
      const t = await abrir(comAscensao());
      await t.rolar();
      expect(t.linha()).toContain('14 + 3 + 6 = 23');
      expect(escolhido(t.container)).toEqual(['3']);
    });

    it('o d20 deu o número da sorte: diz junto do total', async () => {
      const t = await abrir(comAscensao({ sorte: 14 }));
      await t.rolar();
      expect(screen.queryByText('Número da sorte!')).toBeNull();
      await t.terminar();
      expect(screen.getByText('Número da sorte!')).toBeTruthy();
      expect(t.total()).toBe('Total 23. Número da sorte!');
    });

    it('número da sorte vale também para quem não ascendeu', async () => {
      const t = await abrir({ daFicha: { ascensao: null, anulaCom: null, sorte: 14 } });
      await t.rolar();
      await t.terminar();
      expect(t.total()).toBe('Total 20. Número da sorte!');
      expect(t.rolagens.ultimas()[0].texto).toBe('B.B.A: 1d20 + 6');
    });

    it('o número da ascensão igual ao da sorte não conta', async () => {
      const t = await abrir(comAscensao({ sorte: 3 }));
      await t.rolar();
      await t.terminar();
      expect(t.total()).toBe('Total 23');
    });

    it('ascensão d12 com dado dos testes d12', async () => {
      emOrdem(9, 12);
      const t = await abrir({ dado: 12, ...comAscensao({ faces: 12 }) });
      await t.rolar();
      await t.terminar();
      expect(t.linha()).toContain('9 + 12 + 6 = 27');
      expect(t.rolagens.ultimas()[0].texto).toBe('B.B.A: 1d12 + 1d12 + 6');
    });

    it('rolar não chama o servidor', async () => {
      const t = await abrir(comAscensao());
      await t.rolar();
      await t.terminar();
      expect(TestBed.inject(HttpTestingController).match(() => true)).toEqual([]);
    });
  });
});
