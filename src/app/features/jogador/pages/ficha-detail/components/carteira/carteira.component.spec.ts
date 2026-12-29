import { fireEvent, render, screen } from '@testing-library/angular';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { Carteira } from '@core/models/carteira.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { CarteiraComponent } from './carteira.component';
import { ligarCarteira } from './carteira.testing';

ligarCarteira();

const carteira = (ouro = 3, prata = 0, podeEditar = true): Carteira => ({
  podeEditar,
  moedas: [
    { moedaId: 1, nome: 'Bronze', cor: '#a50', valorBase: 1, quantidade: 250 },
    { moedaId: 2, nome: 'Prata', cor: '#ccc', valorBase: 100, quantidade: prata },
    { moedaId: 3, nome: 'Ouro', cor: '#fc0', valorBase: 1000, quantidade: ouro },
  ],
});

async function montar(inicial: Carteira = carteira()) {
  prepararAjuda();
  const api = {
    obter: vi.fn(() => of(inicial)),
    movimentar: vi.fn(() => of(carteira(4))),
    trocar: vi.fn(() => of(carteira(2, 10))),
    extrato: vi.fn(() => of({ content: [], totalElements: 0 })),
  };
  const tela = await render(CarteiraComponent, {
    providers: [{ provide: CarteiraApiService, useValue: api }],
    componentInputs: { fichaId: 7 },
  });
  const ver = async () => {
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 15));
    tela.fixture.detectChanges();
  };
  const tocar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await ver();
  };
  const digitar = async (valor: string) => {
    fireEvent.input(document.querySelector('#carteira-quantidade')!, { target: { value: valor } });
    await ver();
  };
  return { api, tela, ver, tocar, digitar };
}

const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

describe('CarteiraComponent', () => {
  it('jogo sem moeda não mostra carteira', async () => {
    const t = await montar({ moedas: [], podeEditar: true });
    expect(t.tela.container.textContent?.trim()).toBe('');
  });

  it('ficha encerrada: só leitura, com extrato', async () => {
    await montar(carteira(3, 0, false));
    expect(screen.queryByRole('button', { name: 'Gastar Ouro' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Trocar' })).toBeNull();
    expect(botao('Extrato')).toBeTruthy();
  });

  it('jogo em que só o Mestre põe dinheiro: sem "+", e gastar segue', async () => {
    await montar({ ...carteira(), podeSomar: false });
    expect(screen.queryByRole('button', { name: 'Ganhar Ouro' })).toBeNull();
    expect(botao('Gastar Ouro')).toBeTruthy();
  });

  it('duplo toque manda uma chamada só', async () => {
    const t = await montar();
    const resposta = new Subject<Carteira>();
    t.api.movimentar.mockReturnValue(resposta);
    await t.tocar('Ganhar Ouro');
    const confirmar = botao(/Ganhar 1 Ouro/);
    fireEvent.click(confirmar);
    fireEvent.click(confirmar);
    await t.ver();
    expect(t.api.movimentar).toHaveBeenCalledTimes(1);
    resposta.next(carteira(4));
    resposta.complete();
  });

  it('repetir depois de ficar sem resposta manda o mesmo pedido, com o mesmo id', async () => {
    const t = await montar();
    t.api.movimentar.mockReturnValueOnce(throwError(() => ({ status: 0 })));
    await t.tocar('Gastar Ouro');
    await t.digitar('3');
    await t.tocar(/Gastar 3 Ouro/);
    expect(document.body.textContent).toContain('não conta duas vezes');
    expect((document.querySelector('#carteira-quantidade') as HTMLInputElement).readOnly).toBe(true);
    await t.tocar('Tentar novamente');

    const [primeira, segunda] = t.api.movimentar.mock.calls as unknown as [number, { id: string }][];
    expect(segunda[1]).toEqual(primeira[1]);
    expect(primeira[1].id.length).toBeGreaterThanOrEqual(8);
    expect(document.querySelector('[data-saldo="3"]')?.textContent).toBe('4');
  });

  it('cada ação nova tem um id novo', async () => {
    const t = await montar();
    for (let i = 0; i < 2; i++) {
      await t.tocar('Ganhar Ouro');
      await t.tocar(/Ganhar 1 Ouro/);
    }
    const [a, b] = t.api.movimentar.mock.calls as unknown as [number, { id: string }][];
    expect(a[1].id).not.toBe(b[1].id);
  });

  it('gasto acima do saldo não envia e diz o motivo', async () => {
    const t = await montar();
    await t.tocar('Gastar Ouro');
    await t.digitar('4');
    expect(botao(/Gastar 4 Ouro/).disabled).toBe(true);
    expect(document.body.textContent).toContain('Você tem 3 de Ouro.');
    expect(t.api.movimentar).not.toHaveBeenCalled();
  });

  it('recusa do servidor mostra o texto dele e libera os campos', async () => {
    const t = await montar();
    t.api.movimentar.mockReturnValue(
      throwError(() => ({ status: 422, error: { message: 'Você tem 1 de Ouro e precisa de 2.' } })),
    );
    await t.tocar('Gastar Ouro');
    await t.digitar('2');
    await t.tocar(/Gastar 2 Ouro/);
    expect(document.body.textContent).toContain('precisa de 2.');
    expect((document.querySelector('#carteira-quantidade') as HTMLInputElement).readOnly).toBe(false);
  });

  it('troca com resto não envia e diz o múltiplo', async () => {
    const t = await montar(carteira(3, 25));
    await t.tocar('Trocar');
    // abre de Ouro (1000) para Prata (100): 1 Ouro entra inteiro
    expect(document.body.textContent).toContain('Entra: 10 Prata');
    const c = t.tela.fixture.componentInstance as unknown as {
      trocarDe(id: number): void;
      para: { set(id: number): void };
    };
    c.trocarDe(1);
    c.para.set(2);
    await t.digitar('215');
    expect(document.body.textContent).toContain('Informe um múltiplo de 100 Bronze.');
    expect(botao(/Trocar 215 Bronze/).disabled).toBe(true);
    expect(t.api.trocar).not.toHaveBeenCalled();

    await t.digitar('200');
    await t.tocar(/Trocar 200 Bronze/);
    expect(t.api.trocar).toHaveBeenCalledWith(7, expect.objectContaining({ deMoedaId: 1, paraMoedaId: 2, quantidade: 200 }));
  });

  it('tocar em + ou − durante o envio não troca o pedido nem o id', async () => {
    const t = await montar();
    const resposta = new Subject<Carteira>();
    t.api.movimentar.mockReturnValueOnce(resposta);
    await t.tocar('Ganhar Ouro');
    await t.tocar(/Ganhar 1 Ouro/);
    // o fundo pode ter sumido: os botões de trás recebem o toque
    fireEvent.click(document.querySelector('[aria-label="Ganhar Ouro"] button, button[aria-label="Ganhar Ouro"]')!);
    fireEvent.click(document.querySelector('button[aria-label="Gastar Ouro"]')!);
    await t.ver();
    resposta.error({ status: 0 });
    await t.ver();
    await t.tocar('Tentar novamente');

    const [primeira, segunda] = t.api.movimentar.mock.calls as unknown as [number, unknown][];
    expect(segunda[1]).toEqual(primeira[1]);
  });

  it('"2,5" não vira 25: não envia e diz o motivo', async () => {
    const t = await montar();
    await t.tocar('Ganhar Ouro');
    await t.digitar('2,5');
    const confirmar = document.body.textContent!;
    expect(confirmar).toContain('Diga um número inteiro, a partir de 1.');
    expect(confirmar).not.toContain('Ganhar 25');
    fireEvent.submit(document.querySelector('form')!);
    expect(t.api.movimentar).not.toHaveBeenCalled();

    await t.digitar('1.000');
    expect(botao(/Ganhar 1\.000 Ouro/).disabled).toBe(false);
  });

  it('abrir "Trocar" relê os valores das moedas', async () => {
    const t = await montar();
    await t.tocar('Trocar');
    expect(t.api.obter).toHaveBeenCalledTimes(2);
  });

  it('moeda excluída com o diálogo aberto: diz isso, mantém o nome e não envia mais', async () => {
    const t = await montar();
    await t.tocar('Ganhar Ouro');
    t.api.movimentar.mockReturnValue(
      throwError(() => ({ status: 404, error: { message: 'Moeda com ID 3 não encontrado' } })),
    );
    t.api.obter.mockReturnValue(of({ podeEditar: true, moedas: carteira().moedas.slice(0, 2) }));
    await t.tocar(/Ganhar 1 Ouro/);

    expect(document.body.textContent).toContain('Essa moeda não existe mais.');
    expect(document.body.textContent).not.toContain('ID 3');
    expect(document.body.textContent).toContain('Ganhar Ouro');
    expect(botao(/Ganhar 1 Ouro/).disabled).toBe(true);
  });

  it('extrato: sem botões de primeira e última, e falha de página antiga não cobre a atual', async () => {
    const t = await montar();
    const linha = {
      movimentoId: 'a', tipo: 'GANHO' as const, moedaNome: 'Ouro', delta: 1, saldoDepois: 1,
      motivo: 'pagina-dois', autor: 'x', criadoEm: '2026-12-25T01:00:00',
    };
    const primeira = new Subject<never>();
    const pagina = { content: [linha], totalElements: 27 };
    t.api.extrato.mockReturnValue(of(pagina) as never);
    await t.tocar('Extrato');
    const nomes = [...document.querySelectorAll('.p-paginator button')].map((b) => b.className);
    expect(nomes.some((c) => c.includes('p-paginator-first') || c.includes('p-paginator-last'))).toBe(false);

    const c = t.tela.fixture.componentInstance as unknown as { lerExtrato(): void; pagina: { set(p: number): void } };
    t.api.extrato.mockReturnValueOnce(primeira as never);
    c.lerExtrato();
    c.pagina.set(1);
    c.lerExtrato();
    primeira.error({ status: 0 });
    await t.ver();
    expect(document.body.textContent).toContain('pagina-dois');
    expect(document.body.textContent).not.toContain('Não foi possível carregar o extrato.');
  });
});
