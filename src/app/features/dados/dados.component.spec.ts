import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { ConfirmationService } from 'primeng/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RolagensService } from '@core/services/rolagens.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { MesaDeDadosComponent } from '@shared/components/dado/mesa-de-dados.component';
import { DadosComponent } from './dados.component';

// Sem 3D: a mesa carrega o desenho por import() e responde sem animar
vi.mock('@shared/components/dado/desenho-dados', () => ({ TEM_3D: false }));

describe('DadosComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  const usuario = signal<{ id: number } | null>({ id: 1 });
  const jogo = signal<number | null>(10);

  async function abrir() {
    usuario.set({ id: 1 });
    jogo.set(10);
    const tela = await render(DadosComponent, {
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: usuario, saiu: signal(false) } },
        { provide: CurrentGameService, useValue: { currentGameId: jogo } },
      ],
    });
    const servico = TestBed.inject(RolagensService);
    const esperar = async () => { await tela.fixture.whenStable(); tela.fixture.detectChanges(); };
    const tocar = async (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      await esperar();
    };
    const total = () => screen.getByRole('status').textContent?.trim();
    return { ...tela, servico, tocar, total, esperar };
  }

  /** Todo dado cai no maior valor */
  const sempreMaximo = () => vi.spyOn(crypto, 'getRandomValues').mockImplementation((b) => {
    const v = b as Uint32Array;
    // múltiplo de todos os dados usados aqui, menos 1
    v[0] = 2 ** 4 * 3 * 5 * 7 * 1000 - 1;
    return b;
  });

  /** Animação que só termina quando alguém manda */
  function animacao() {
    let acabar: (() => void) | null = null;
    vi.spyOn(MesaDeDadosComponent.prototype, 'rolando', 'get').mockImplementation(() => !!acabar);
    const rolarMesa = vi.spyOn(MesaDeDadosComponent.prototype, 'rolar')
      .mockImplementation(() => new Promise<void>((fim) => { acabar = fim; }));
    const pular = vi.spyOn(MesaDeDadosComponent.prototype, 'pular')
      .mockImplementation(() => { acabar?.(); acabar = null; });
    return { rolarMesa, pular };
  }

  it('sem dados: diz o que fazer e o botão fica desabilitado com o motivo', async () => {
    await abrir();

    expect(screen.getByText('Toque nos dados para juntar e depois em Rolar.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rolar' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Escolha um dado')).toBeTruthy();
  });

  it('junta, soma ao total e mostra o resultado direto, com a conta e a última', async () => {
    sempreMaximo();
    const { tocar, total, servico, esperar } = await abrir();
    await tocar('Juntar um d8');
    await tocar('Juntar um d6');
    await tocar('Juntar um d6');
    await tocar('Mais 5');
    await tocar('Menos 1');
    await tocar('Rolar 2d6 + 1d8 + 4');

    await vi.waitFor(async () => { await esperar(); expect(total()).toBe('Total 24'); });
    expect(document.querySelector('.conta')?.textContent).toBe('d6: 6, 6 · d8: 8 · +4');
    expect(servico.ultimas().map((u) => u.texto)).toEqual(['2d6 + 1d8 + 4']);
  });

  it('"O que vale" só com dois dados ou mais', async () => {
    sempreMaximo();
    const { tocar, total, esperar } = await abrir();
    await tocar('Juntar um d6');
    expect(screen.queryByText('Só o maior')).toBeNull();

    await tocar('Juntar um d6');
    await tocar('Só o maior');
    await tocar('Rolar 2d6, só o maior');

    await vi.waitFor(async () => { await esperar(); expect(total()).toBe('Total 6'); });
    expect(document.querySelectorAll('.conta .line-through')).toHaveLength(1);
  });

  it('tirar um dado e limpar; mudar a combinação apaga o total e deixa as últimas', async () => {
    const { tocar, total, servico } = await abrir();
    await tocar('Juntar um d6');
    await tocar('Juntar um d6');
    await tocar('Rolar 2d6');
    await tocar('Tirar um d6, tem 2');

    expect(total()).toBe('');
    expect(servico.mao().grupos).toEqual([{ faces: 6, quantos: 1 }]);
    expect(screen.getByText('Últimas rolagens')).toBeTruthy();

    await tocar('Mais 5');
    await tocar('Limpar');
    expect(servico.mao()).toEqual({ grupos: [], soma: 0, vale: 'todos' });
  });

  it('a soma vai de −999 a +999', async () => {
    const { tocar, servico } = await abrir();
    servico.mao.set({ grupos: [], soma: 997, vale: 'todos' });
    await tocar('Mais 5');
    expect(servico.mao().soma).toBe(999);

    servico.mao.set({ grupos: [], soma: -999, vale: 'todos' });
    await tocar('Menos 1');
    expect(servico.mao().soma).toBe(-999);
  });

  it('até 30 dados', async () => {
    const { tocar, servico } = await abrir();
    servico.mao.set({ grupos: [{ faces: 6, quantos: 30 }], soma: 0, vale: 'todos' });
    await tocar('Juntar um d20');

    expect(screen.getByRole('alert').textContent).toContain('Até 30 dados por vez.');
    expect(servico.mao().grupos).toEqual([{ faces: 6, quantos: 30 }]);
  });

  it.each(['1', '1001', '2,5', ''])('"Outro" recusa "%s"', async (valor) => {
    const { tocar, servico } = await abrir();
    await tocar('Outro dado');
    fireEvent.input(screen.getByLabelText('Quantos lados'), { target: { value: valor } });
    await tocar('Juntar');

    expect(screen.getByRole('alert').textContent).toContain('Escolha de 2 a 1000 lados.');
    expect(servico.mao().grupos).toEqual([]);
  });

  it('"Outro" junta o dado pedido', async () => {
    const { tocar, servico } = await abrir();
    await tocar('Outro dado');
    fireEvent.input(screen.getByLabelText('Quantos lados'), { target: { value: '37' } });
    await tocar('Juntar');

    expect(servico.mao().grupos).toEqual([{ faces: 37, quantos: 1 }]);
    expect(screen.queryByLabelText('Quantos lados')).toBeNull();
  });

  it('a animação recebe os dados já sorteados e o total espera ela terminar', async () => {
    sempreMaximo();
    const { rolarMesa, pular } = animacao();
    const { tocar, total, servico } = await abrir();
    await tocar('Juntar um d20');
    await tocar('Rolar 1d20');

    expect(rolarMesa).toHaveBeenCalledWith([{ faces: 20, valor: 20, fora: false }]);
    expect(servico.ultimas()).toHaveLength(1);
    expect(total()).toBe('');

    await tocar('Rolar 1d20');
    expect(pular).toHaveBeenCalled();
    expect(rolarMesa).toHaveBeenCalledTimes(1);
    expect(servico.ultimas()).toHaveLength(1);
    expect(total()).toBe('Total 20');
  });

  it('sair da tela no meio deixa a rolagem em "Últimas"', async () => {
    animacao();
    const { tocar, servico, fixture } = await abrir();
    await tocar('Juntar um d20');
    await tocar('Rolar 1d20');
    fixture.destroy();

    expect(servico.ultimas()).toHaveLength(1);
  });

  it('"Cor dos dados" abre os modelos sem sortear; o total some com o dado de amostra e volta ao fechar', async () => {
    const previa = vi.spyOn(MesaDeDadosComponent.prototype, 'previa');
    const { tocar, total, servico, esperar } = await abrir();
    await tocar('Juntar um d6');
    await tocar('Rolar 1d6');
    await vi.waitFor(async () => { await esperar(); expect(total()).toContain('Total'); });
    const antes = total();
    const sorteio = vi.spyOn(crypto, 'getRandomValues');

    await tocar('Cor dos dados');
    await vi.waitFor(async () => { await esperar(); expect(screen.getByRole('radio', { name: 'Osso' })).toBeTruthy(); });

    expect(previa).toHaveBeenCalledWith(true);
    expect(sorteio).not.toHaveBeenCalled();
    expect(total()).not.toContain('Total');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await vi.waitFor(async () => { await esperar(); expect(total()).toBe(antes); });
    expect(servico.ultimas()).toHaveLength(1);
  });

  it.each([[347, '300 + 40 + 7 = 347'], [5, '0 + 0 + 5 = 5'], [1000, '000 vale 1000']])(
    'o d1000 mostra a conta das três casas: %i', async (valor, conta) => {
      vi.spyOn(crypto, 'getRandomValues').mockImplementation((b) => { (b as Uint32Array)[0] = valor - 1; return b; });
      const { tocar, esperar } = await abrir();
      await tocar('Outro dado');
      fireEvent.input(screen.getByLabelText('Quantos lados'), { target: { value: '1000' } });
      await esperar();
      await tocar('Juntar');
      await tocar('Rolar 1d1000');
      await vi.waitFor(async () => { await esperar(); expect(screen.getByText(conta)).toBeTruthy(); });
    });

  it('é só para brincar: diz isso e rolar não chama o servidor', async () => {
    const { tocar, total, esperar } = await abrir();
    expect(screen.getByText('Só para brincar: o resultado não muda nada na ficha.')).toBeTruthy();
    await tocar('Juntar um d6');
    await tocar('Rolar 1d6');
    await vi.waitFor(async () => { await esperar(); expect(total()).toContain('Total'); });
    expect(TestBed.inject(HttpTestingController).match(() => true)).toEqual([]);
  });

  describe('atalho do dado da ascensão', () => {
    const kael = (faces: number | null, sorte: number | null = null, dado = 20) => ({
      fichaId: 5, nome: 'Kael', dado,
      daFicha: { ascensao: faces ? { nome: `d${faces}`, faces } : null, anulaCom: null, sorte },
    });
    async function comAtalho(a: ReturnType<typeof kael>) {
      const t = await abrir();
      t.servico.guardarAtalho(a);
      await t.esperar();
      return t;
    }
    const emOrdem = (...valores: number[]) => {
      let i = 0;
      vi.spyOn(crypto, 'getRandomValues').mockImplementation((b) => {
        (b as Uint32Array)[0] = valores[i++ % valores.length] - 1;
        return b;
      });
    };
    const botao = () => screen.queryByRole('button', { name: /· Kael$/ });
    const frase = () => screen.queryByText('Número da sorte de Kael!');

    it('sem atalho a tela é a de sempre', async () => {
      await abrir();
      expect(botao()).toBeNull();
    });

    it('monta a mão e não rola sozinho', async () => {
      const t = await comAtalho(kael(4));
      await t.tocar('Juntar um d8');
      await t.tocar('Mais 5');
      await t.tocar('d20 + d4 · Kael');
      expect(screen.getByRole('button', { name: 'Rolar 1d4 + 1d20' })).toBeTruthy();
      expect(t.servico.ultimas()).toEqual([]);
    });

    it('com número da sorte e sem ascensão: só o d20', async () => {
      const t = await comAtalho(kael(null, 7));
      await t.tocar('d20 · Kael');
      expect(screen.getByRole('button', { name: 'Rolar 1d20' })).toBeTruthy();
    });

    it('rolou essa mão e o d20 deu o número da sorte', async () => {
      // d4 primeiro (3), d20 depois (7)
      emOrdem(3, 7);
      const t = await comAtalho(kael(4, 7));
      await t.tocar('d20 + d4 · Kael');
      await t.tocar('Rolar 1d4 + 1d20');
      await vi.waitFor(async () => { await t.esperar(); expect(frase()).toBeTruthy(); });
    });

    it('outra mão, mesmo com o número no d20: nada', async () => {
      emOrdem(7);
      const t = await comAtalho(kael(4, 7));
      await t.tocar('Juntar um d20');
      await t.tocar('Rolar 1d20');
      await vi.waitFor(async () => { await t.esperar(); expect(t.servico.ultimas()).toHaveLength(1); });
      expect(frase()).toBeNull();
    });

    it('ascensão d20: dois dados de 20, sem marcar sorte', async () => {
      emOrdem(7);
      const t = await comAtalho(kael(20, 7));
      await t.tocar('d20 + d20 · Kael');
      await t.tocar('Rolar 2d20');
      await vi.waitFor(async () => { await t.esperar(); expect(t.servico.ultimas()).toHaveLength(1); });
      expect(frase()).toBeNull();
    });

    it('trocar de jogo apaga; sair também', async () => {
      const t = await comAtalho(kael(4));
      jogo.set(11);
      await t.esperar();
      expect(botao()).toBeNull();

      t.servico.guardarAtalho(kael(4));
      await t.esperar();
      expect(botao()).toBeTruthy();
      usuario.set({ id: 2 });
      await t.esperar();
      expect(botao()).toBeNull();
    });
  });

  describe('(FE-245) mãos guardadas', () => {
    it('guarda com nome, limpa, e tocar no nome põe a mão sem rolar', async () => {
      const t = await abrir();
      await t.tocar('Juntar um d6');
      await t.tocar('Juntar um d6');
      await t.tocar('Guardar esta mão');
      const nome = screen.getByLabelText('Nome') as HTMLInputElement;
      expect(nome.value).toBe('2d6');
      fireEvent.input(nome, { target: { value: 'Espada' } });
      await t.esperar();
      await t.tocar('Guardar');

      expect(screen.getByText('Mãos guardadas')).toBeTruthy();
      expect(screen.getByText('Ficam neste aparelho.')).toBeTruthy();
      await t.tocar('Limpar');
      await t.tocar(/^Espada/);

      expect(t.servico.mao().grupos).toEqual([{ faces: 6, quantos: 2 }]);
      expect(t.servico.ultima()).toBeNull();
      expect(t.servico.ultimas()).toEqual([]);
    });

    it('excluir pergunta antes e tira da lista', async () => {
      const t = await abrir();
      t.servico.guardarComNome('Bola de fogo', { grupos: [{ faces: 6, quantos: 8 }], soma: 0, vale: 'todos' });
      await t.esperar();
      const confirmar = vi.spyOn(t.fixture.debugElement.injector.get(ConfirmationService), 'confirm')
        .mockImplementation(function (this: ConfirmationService, c) { c.accept?.(); return this; });
      await t.tocar('Excluir Bola de fogo');

      expect(confirmar).toHaveBeenCalled();
      expect(screen.queryByText('Mãos guardadas')).toBeNull();
    });

    it('na 13ª diz que precisa excluir uma antes', async () => {
      const t = await abrir();
      for (let i = 1; i <= 12; i++) t.servico.guardarComNome(`Mão ${i}`, { grupos: [{ faces: 4, quantos: 1 }], soma: 0, vale: 'todos' });
      await t.tocar('Juntar um d20');
      await t.tocar('Guardar esta mão');
      await t.tocar('Guardar');

      expect(screen.getByText('Você já tem 12 mãos guardadas. Exclua uma antes.')).toBeTruthy();
      expect(t.servico.comNome()).toHaveLength(12);
    });
  });
});
