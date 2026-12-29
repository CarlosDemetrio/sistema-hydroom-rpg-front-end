/**
 * Dados de prospecção na aba Sessão. Os inputs são atribuídos direto no sinal porque o
 * Vitest (JIT) não liga input() pelo template.
 */
import { Component, Input, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProspeccaoUsoResponse } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { EscadaApiService } from '@core/services/api/escada-api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ProspeccaoApiService, ProspeccaoSaldo } from '@core/services/api/prospeccao.api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ToastService } from '@services/toast.service';
import { ProspeccaoComponent } from './prospeccao.component';

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaDubleComponent {
  @Input() chave = '';
  @Input() valores: unknown;
}

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

const d6 = (quantidade: number): ProspeccaoSaldo =>
  ({ dadoProspeccaoConfigId: 10, dadoNome: 'Dado de sorte', numeroFaces: 6, quantidade });
const d20 = (quantidade: number): ProspeccaoSaldo =>
  ({ dadoProspeccaoConfigId: 11, dadoNome: 'D20', numeroFaces: 20, quantidade });

const uso = (p: Partial<ProspeccaoUsoResponse> = {}): ProspeccaoUsoResponse => ({
  usoId: 1, dadoNome: 'Dado de sorte', dadoProspeccaoConfigId: 10, fichaId: 3, personagemNome: 'Aldric',
  status: 'PENDENTE', criadoEm: '2026-12-24T21:10:00', ...p,
});

interface Opcoes {
  isMestre?: boolean;
  saldo?: ProspeccaoSaldo[] | Observable<ProspeccaoSaldo[]>;
  usos?: ProspeccaoUsoResponse[];
  dadosDoJogo?: object[];
}

describe('ProspeccaoComponent', () => {
  const toast = { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  const api = {
    listarSaldo: vi.fn(), listarUsos: vi.fn(), conceder: vi.fn(), usar: vi.fn(),
    confirmar: vi.fn(), reverter: vi.fn(),
  };
  const config = { listDadosProspeccao: vi.fn() };
  const escada = { buscar: vi.fn() };

  function rede(online: boolean): void {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  }

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    rede(true);
  });

  async function montar(opcoes: Opcoes = {}) {
    const { isMestre = false, saldo = [d6(2)], usos = [], dadosDoJogo = [{ id: 10, nome: 'Dado de sorte' }] } = opcoes;
    api.listarSaldo.mockReturnValue(Array.isArray(saldo) ? of(saldo) : saldo);
    api.listarUsos.mockReturnValue(of(usos));
    config.listDadosProspeccao.mockReturnValue(of(dadosDoJogo));

    const view = await render(ProspeccaoComponent, {
      detectChangesOnRender: false,
      providers: [
        provideRouter([]),
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: () => {} } },
        { provide: ProspeccaoApiService, useValue: api },
        { provide: ConfigApiService, useValue: config },
        { provide: EscadaApiService, useValue: escada },
        { provide: ToastService, useValue: toast },
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
      configureTestBed: (tb) => {
        tb.overrideComponent(ProspeccaoComponent, {
          remove: { imports: [AjudaComponent] },
          add: { imports: [AjudaDubleComponent] },
        });
      },
    });
    const component = view.fixture.componentInstance;
    setSignalInput(component, 'fichaId', 3);
    setSignalInput(component, 'jogoId', 5);
    setSignalInput(component, 'isMestre', isMestre);
    const atualizar = () => view.fixture.detectChanges();
    atualizar();

    const pergunta: { atual?: Confirmation } = {};
    const confirmacao = view.fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => { pergunta.atual = c; return confirmacao; });

    const texto = () => (view.container.textContent ?? '').replace(/\s+/g, ' ');
    const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;
    const clicar = (nome: string | RegExp) => { fireEvent.click(botao(nome)); atualizar(); };
    return { ...view, component, atualizar, texto, botao, clicar, pergunta };
  }

  it('mostra quanto há de cada dado; o jogador não vê o zerado', async () => {
    const t = await montar({ saldo: [d6(2), d20(0)] });
    expect(api.listarSaldo).toHaveBeenCalledWith(3);
    expect(t.texto()).toContain('Dado de sorte');
    expect(t.texto()).toContain('d6');
    expect(t.texto()).toContain('2 disponíveis');
    expect(t.texto()).not.toContain('D20');
  });

  it('o Mestre vê também o zerado, sem "Usar" nele', async () => {
    const t = await montar({ isMestre: true, saldo: [d6(1), d20(0)] });
    expect(t.texto()).toContain('1 disponível');
    expect(t.texto()).toContain('D20');
    expect(screen.getAllByRole('button', { name: /^Usar/ })).toHaveLength(1);
  });

  it('jogador sem nenhum dado: explica quem concede', async () => {
    const t = await montar({ saldo: [d6(0)] });
    expect(t.texto()).toContain('Você não tem dados. O Mestre concede durante a sessão.');
    expect(screen.queryByRole('button', { name: /Conceder/ })).toBeNull();
  });

  it('conceder 2 mostra "2 disponíveis" sem reabrir', async () => {
    const t = await montar({ isMestre: true, saldo: [] });
    api.conceder.mockReturnValue(of({}));
    t.clicar('Conceder');
    api.listarSaldo.mockReturnValue(of([d6(2)]));
    t.component['dadoEscolhido'].set(10);
    t.component['quantidade'].set(2);
    t.atualizar();
    t.clicar('Conceder 2');
    expect(api.conceder).toHaveBeenCalledWith(3, { dadoProspeccaoConfigId: 10, quantidade: 2 });
    expect(t.texto()).toContain('2 disponíveis');
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('jogo sem dados de prospecção: diz e leva a cadastrar', async () => {
    const t = await montar({ isMestre: true, saldo: [], dadosDoJogo: [] });
    t.clicar('Conceder');
    expect(document.body.textContent).toContain('Este jogo não tem dados de prospecção.');
    expect(document.body.querySelector('a[href="/mestre/config/prospeccao"]')).not.toBeNull();
  });

  it('usar pede confirmação e cai para 1', async () => {
    const t = await montar();
    api.usar.mockReturnValue(of(uso()));
    t.clicar('Usar Dado de sorte');
    expect(document.body.textContent).toContain('Usar 1 Dado de sorte? Só o Mestre pode devolver.');
    expect(api.usar).not.toHaveBeenCalled();

    api.listarSaldo.mockReturnValue(of([d6(1)]));
    api.listarUsos.mockReturnValue(of([uso()]));
    t.clicar('Usar');
    expect(api.usar).toHaveBeenCalledWith(3, { dadoProspeccaoConfigId: 10 });
    expect(t.texto()).toContain('1 disponível');
    expect(toast.info).toHaveBeenCalledWith('Dado de sorte usado. Aguardando o Mestre.');
  });

  const campo = () => document.querySelector<HTMLInputElement>('#prospeccao-motivo');
  const escrever = (t: { atualizar: () => void }, texto: string) => {
    fireEvent.input(campo()!, { target: { value: texto } });
    t.atualizar();
  };

  it('"Para quê?" vai junto, sem espaços sobrando; o campo aceita 100 letras e não abre o teclado', async () => {
    const t = await montar();
    api.usar.mockReturnValue(of(uso()));
    t.clicar('Usar Dado de sorte');
    expect(campo()!.maxLength).toBe(100);
    expect(document.activeElement).not.toBe(campo());

    escrever(t, '  arrombar a porta ');
    t.clicar('Usar');

    expect(api.usar).toHaveBeenCalledWith(3, { dadoProspeccaoConfigId: 10, motivo: 'arrombar a porta' });
    expect(campo()).toBeNull();
  });

  it('Enter confirma uma vez', async () => {
    const t = await montar();
    api.usar.mockReturnValue(new Subject());
    t.clicar('Usar Dado de sorte');
    fireEvent.keyDown(campo()!, { key: 'Enter' });
    fireEvent.keyDown(campo()!, { key: 'Enter' });

    expect(api.usar).toHaveBeenCalledTimes(1);
  });

  it('cancelar não envia, e o próximo pedido nasce em branco', async () => {
    const t = await montar();
    t.clicar('Usar Dado de sorte');
    escrever(t, 'fugir');
    t.clicar('Cancelar');
    expect(api.usar).not.toHaveBeenCalled();
    expect(campo()).toBeNull();

    t.clicar('Usar Dado de sorte');
    expect(campo()!.value).toBe('');
  });

  it('a falha mantém o diálogo e o que foi escrito', async () => {
    const t = await montar();
    api.usar.mockReturnValue(throwError(() => new Error('recusado')));
    t.clicar('Usar Dado de sorte');
    escrever(t, 'fugir');
    t.clicar('Usar');

    expect(campo()!.value).toBe('fugir');
  });

  it('o histórico mostra para que foi', async () => {
    const t = await montar({ usos: [uso({ motivo: 'arrombar a porta' })] });
    expect(t.texto()).toContain('arrombar a porta');
  });

  it.each(['MORTA', 'ABANDONADA'])('ficha %s: o jogador não usa nem desfaz', async (status) => {
    const comGanho = { ...d6(2), ganhasNaSessao: 1, maximoNaSessao: 6 };
    Object.assign(api, { ganhos: vi.fn(() => of([{ id: 7, dadoNome: 'd6', criadoEm: '2026-12-25T21:10:00', desfeito: false }])) });
    const t = await montar({ saldo: [comGanho] });
    expect(t.botao('Usar Dado de sorte')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Desfazer/, hidden: true })).not.toBeNull();

    setSignalInput(t.component, 'status', status);
    t.atualizar();
    expect(screen.queryByRole('button', { name: 'Usar Dado de sorte' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Desfazer/, hidden: true })).toBeNull();

    setSignalInput(t.component, 'isMestre', true);
    t.atualizar();
    expect(t.botao('Usar Dado de sorte')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Desfazer/, hidden: true })).not.toBeNull();
    delete (api as Record<string, unknown>)['ganhos'];
  });

  it('o botão "Usar" trava durante a chamada e a falha não repete o aviso', async () => {
    const t = await montar();
    const resposta = new Subject<ProspeccaoUsoResponse>();
    api.usar.mockReturnValue(resposta);
    t.clicar('Usar Dado de sorte');
    t.clicar('Usar');
    expect(t.botao('Usar Dado de sorte').disabled).toBe(true);
    resposta.error(new Error('recusado'));
    t.atualizar();
    expect(t.botao('Usar Dado de sorte').disabled).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
    expect(api.listarSaldo).toHaveBeenCalledTimes(2);
  });

  it('sem rede, "Usar" fica desabilitado com o motivo, e volta com a rede', async () => {
    const t = await montar();
    rede(false);
    t.atualizar();
    expect(t.botao('Usar Dado de sorte').disabled).toBe(true);
    expect(t.texto()).toContain('Sem conexão');
    rede(true);
    t.atualizar();
    expect(t.botao('Usar Dado de sorte').disabled).toBe(false);
    expect(api.listarSaldo).toHaveBeenCalledTimes(2);
  });

  it('o histórico escreve o estado; só o Mestre confirma ou reverte', async () => {
    const usos = [uso(), uso({ usoId: 2, status: 'CONFIRMADO' }), uso({ usoId: 3, status: 'REVERTIDO' })];
    const t = await montar({ usos });
    expect(t.texto()).toContain('Histórico (3)');
    for (const rotulo of ['Aguardando o Mestre', 'Confirmado', 'Devolvido', '24/12 21:10']) {
      expect(t.texto()).toContain(rotulo);
    }
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reverter' })).toBeNull();
  });

  it('Mestre com pendente: histórico aberto; reverter devolve o dado na tela', async () => {
    const t = await montar({ isMestre: true, saldo: [d6(0)], usos: [uso()] });
    api.reverter.mockReturnValue(of(uso({ status: 'REVERTIDO' })));
    api.listarSaldo.mockReturnValue(of([d6(1)]));
    api.listarUsos.mockReturnValue(of([uso({ status: 'REVERTIDO' })]));
    t.clicar('Reverter');
    expect(api.reverter).toHaveBeenCalledWith(3, 1);
    expect(t.texto()).toContain('1 disponível');
    expect(t.texto()).toContain('Devolvido');
  });

  it('confirmar muda o estado do uso', async () => {
    const t = await montar({ isMestre: true, usos: [uso()] });
    api.confirmar.mockReturnValue(of(uso({ status: 'CONFIRMADO' })));
    api.listarUsos.mockReturnValue(of([uso({ status: 'CONFIRMADO' })]));
    t.clicar('Confirmar');
    expect(api.confirmar).toHaveBeenCalledWith(3, 1);
    expect(t.texto()).toContain('Confirmado');
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  });

  it('"recarregar" novo relê em silêncio, sem esqueleto', async () => {
    const t = await montar();
    const lenta = new Subject<ProspeccaoSaldo[]>();
    api.listarSaldo.mockReturnValue(lenta);
    setSignalInput(t.component, 'recarregar', 1);
    t.atualizar();
    expect(api.listarSaldo).toHaveBeenCalledTimes(2);
    expect(t.texto()).toContain('2 disponíveis');
    expect(t.container.querySelector('p-skeleton')).toBeNull();
    lenta.next([d6(5)]);
    lenta.complete();
    t.atualizar();
    expect(t.texto()).toContain('5 disponíveis');
  });

  it('relê quando o app volta à tela', async () => {
    await montar();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(api.listarSaldo).toHaveBeenCalledTimes(2);
  });

  it('primeira leitura que falha: não diz que não há dados e oferece tentar', async () => {
    const t = await montar({ saldo: throwError(() => new Error('rede')) });
    expect(t.texto()).toContain('Não foi possível carregar os dados de prospecção.');
    expect(t.texto()).not.toContain('Você não tem dados');
    api.listarSaldo.mockReturnValue(of([d6(2)]));
    t.clicar('Tentar novamente');
    expect(t.texto()).toContain('2 disponíveis');
  });

  it('releitura que falha mantém o que estava na tela', async () => {
    const t = await montar();
    api.listarSaldo.mockReturnValue(throwError(() => new Error('rede')));
    setSignalInput(t.component, 'recarregar', 1);
    t.atualizar();
    expect(t.texto()).toContain('2 disponíveis');
  });

  it('resposta atrasada da ficha anterior não aparece na atual', async () => {
    const antiga = new Subject<ProspeccaoSaldo[]>();
    const t = await montar({ saldo: antiga });
    api.listarSaldo.mockReturnValue(of([d20(4)]));
    setSignalInput(t.component, 'fichaId', 8);
    t.atualizar();
    antiga.next([d6(9)]);
    antiga.complete();
    t.atualizar();
    expect(t.texto()).toContain('4 disponíveis');
    expect(t.texto()).not.toContain('9 disponíveis');
  });

  it('resposta atrasada de "Conceder" não fecha o diálogo aberto depois', async () => {
    const t = await montar({ isMestre: true });
    const lenta = new Subject<unknown>();
    api.conceder.mockReturnValue(lenta);
    t.clicar('Conceder');
    t.component['dadoEscolhido'].set(10);
    t.atualizar();
    t.clicar('Conceder 1');
    t.clicar('Cancelar');
    t.clicar('Conceder');
    lenta.next({});
    t.atualizar();
    expect(t.component['concedendo']()).toBe(true);
  });

  it('"Cadastrar" troca para o jogo da ficha antes de ir à configuração', async () => {
    const t = await montar({ isMestre: true, saldo: [], dadosDoJogo: [] });
    const irPara = vi.spyOn(TestBed.inject(FichaBusinessService), 'irParaConfiguracaoDoJogo');
    t.clicar(/Conceder/);
    // sem navegar de verdade: a rota terminaria depois do teste
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fireEvent.click(screen.getByRole('link', { name: 'Cadastrar', hidden: true }));
    expect(irPara).toHaveBeenCalledWith(5);
  });

  it('releitura que falha com saldo na tela avisa que os números podem estar velhos', async () => {
    const t = await montar();
    api.listarSaldo.mockReturnValue(throwError(() => ({ status: 500 })));
    t.component['carregar']();
    t.atualizar();
    expect(t.texto()).toContain('Não foi possível atualizar');
    expect(t.texto()).toContain('Dado de sorte');
  });

  describe('o 20 e o erro crítico', () => {
    const vinte = (ganhas: number, p: Partial<ProspeccaoSaldo> = {}): ProspeccaoSaldo =>
      ({ ...d6(ganhas), dadoNome: 'd6', daSessao: ganhas, ganhasNaSessao: ganhas, maximoNaSessao: 6, ...p });
    const ganho = (id: number, desfeito = false) => ({ id, dadoNome: 'd6', criadoEm: '2026-12-25T21:10:00', desfeito });
    const d12 = { id: 12, nome: 'd12', faces: 12 };
    const etapa = (ascensoes: number) => ({
      renascimentos: 5, ascensoes, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: d12,
    });
    const extras = { vinte: vi.fn(), ganhos: vi.fn(), desfazerGanho: vi.fn() };

    beforeEach(() => {
      Object.assign(api, extras);
      extras.ganhos.mockReturnValue(of([]));
      escada.buscar.mockReturnValue(of({ perdeNoFim: true }));
    });
    afterEach(() => {
      for (const chave of Object.keys(extras)) delete (api as Record<string, unknown>)[chave];
    });

    function comVinte(): void {
      extras.vinte.mockReturnValue(of([vinte(1)]));
      extras.ganhos.mockImplementation(() => of(extras.vinte.mock.calls.length ? [ganho(7)] : []));
    }

    it('0 de 6: "Tirei 20" envia uma chave e mostra 1 de 6 e "Desfazer"', async () => {
      comVinte();
      const t = await montar({ saldo: [vinte(0)] });
      expect(t.texto()).toContain('0 de 6 ganhas nesta sessão');
      t.clicar('Tirei 20');

      expect(extras.vinte).toHaveBeenCalledTimes(1);
      expect(extras.vinte.mock.calls[0][0]).toBe(3);
      expect(extras.vinte.mock.calls[0][1]).toBeTruthy();
      expect(t.texto()).toContain('1 de 6 ganhas nesta sessão');
      expect(screen.getByRole('status').textContent).toContain('Ganhou 1 d6.');
      expect(t.botao('Desfazer')).toBeTruthy();
    });

    it('a leitura dos ganhos falha depois do 20: sem "Desfazer", para não tirar um antigo', async () => {
      extras.vinte.mockReturnValue(of([vinte(2)]));
      extras.ganhos.mockReturnValueOnce(of([ganho(3)])).mockReturnValue(throwError(() => ({ status: 500 })));
      const t = await montar({ saldo: [vinte(1)] });
      t.clicar('Tirei 20');

      expect(screen.getByRole('status').textContent).toContain('Ganhou 1 d6.');
      expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    });

    it('rascunho, morta e abandonada não mostram "Tirei 20"', async () => {
      const t = await montar({ saldo: [vinte(0)] });
      for (const status of ['RASCUNHO', 'MORTA', 'ABANDONADA']) {
        setSignalInput(t.component, 'status', status);
        t.atualizar();
        expect(screen.queryByRole('button', { name: 'Tirei 20' })).toBeNull();
      }
      setSignalInput(t.component, 'status', 'ATIVA');
      t.atualizar();
      expect(t.botao('Tirei 20')).toBeTruthy();
    });

    it('companheiro não mostra "Tirei 20" (FE-169)', async () => {
      const t = await montar({ saldo: [vinte(0)] });
      setSignalInput(t.component, 'companheiro', true);
      t.atualizar();
      expect(screen.queryByRole('button', { name: 'Tirei 20' })).toBeNull();
    });

    it('sem resposta: tentar de novo usa a mesma chave', async () => {
      extras.vinte.mockReturnValueOnce(throwError(() => ({ status: 0 }))).mockReturnValue(of([vinte(1)]));
      const t = await montar({ saldo: [vinte(0)] });
      t.clicar('Tirei 20');
      expect(t.texto()).toContain('Não deu para confirmar.');
      t.clicar('Tentar de novo');
      expect(extras.vinte.mock.calls[1][1]).toBe(extras.vinte.mock.calls[0][1]);
      expect(t.texto()).toContain('1 de 6 ganhas nesta sessão');
    });

    it('toque duplo envia uma vez, e o botão espera a resposta', async () => {
      extras.vinte.mockReturnValue(new Subject());
      const t = await montar({ saldo: [vinte(0)] });
      t.component['tirouVinte']();
      t.component['tirouVinte']();
      t.atualizar();
      expect(extras.vinte).toHaveBeenCalledTimes(1);
      expect(t.botao('Tirei 20').disabled).toBe(true);
    });

    it('no máximo: desligado e diz por quê; o Mestre tem o nome no botão', async () => {
      const t = await montar({ isMestre: true, saldo: [vinte(6)] });
      setSignalInput(t.component, 'nome', 'Kael');
      t.atualizar();
      expect(t.botao('Registrar um 20 de Kael').disabled).toBe(true);
      expect(t.texto()).toContain('Você já ganhou as 6 desta sessão.');
    });

    it('sem conexão: desligado', async () => {
      const t = await montar({ saldo: [vinte(0)] });
      rede(false);
      api.listarSaldo.mockReturnValue(of([vinte(0)]));
      t.atualizar();
      expect(t.botao('Tirei 20').disabled).toBe(true);
      expect(t.texto()).toContain('Sem conexão');
    });

    it('recusa ao desfazer aparece na tela', async () => {
      extras.ganhos.mockReturnValue(of([ganho(7)]));
      extras.desfazerGanho.mockReturnValue(
        throwError(() => ({ status: 422, error: { message: 'Essa sessão já acabou.' } })));
      const t = await montar({ saldo: [vinte(1)] });
      // O histórico abre recolhido
      fireEvent.click(document.querySelector('[aria-label^="Desfazer o 20"]')!);
      t.atualizar();
      expect(extras.desfazerGanho).toHaveBeenCalledWith(3, 7);
      expect(t.texto()).toContain('Essa sessão já acabou.');
    });

    it('dado do Mestre junto; outro dado da sessão avisa que some', async () => {
      const t = await montar({
        saldo: [{ ...d20(1), daSessao: 1 }, vinte(2, { quantidade: 3 })],
      });
      expect(t.texto()).toContain('3 disponíveis, 1 do Mestre');
      expect(t.texto()).toContain('somem no fim da sessão');
      expect(t.texto().indexOf('d6')).toBeLessThan(t.texto().indexOf('D20'));
    });

    it('com ascensão: anular gasta o dado da etapa com anulaErro', async () => {
      api.usar.mockReturnValue(of({}));
      const t = await montar({ saldo: [{ ...vinte(1), dadoProspeccaoConfigId: 12, dadoNome: 'd12', numeroFaces: 12 }] });
      setSignalInput(t.component, 'renascimento', etapa(1));
      t.atualizar();
      t.clicar('Anular erro crítico');
      expect(t.pergunta.atual!.message).toBe('Gastar 1 d12 para anular o erro crítico? Só o Mestre pode devolver.');
      t.pergunta.atual!.accept!();
      expect(api.usar).toHaveBeenCalledWith(3, { dadoProspeccaoConfigId: 12, anulaErro: true });
      expect(toast.info).toHaveBeenCalledWith('Erro crítico anulado. Aguardando o Mestre.');
    });

    it('sem saldo o botão fica desligado; sem ascensão não aparece', async () => {
      const t = await montar({ saldo: [] });
      setSignalInput(t.component, 'renascimento', etapa(1));
      t.atualizar();
      expect(t.botao('Anular erro crítico').disabled).toBe(true);
      expect(t.texto()).toContain('Sem d12 disponível: o erro crítico vale.');

      setSignalInput(t.component, 'status', 'MORTA');
      t.atualizar();
      expect(screen.queryByRole('button', { name: 'Anular erro crítico' })).toBeNull();
      setSignalInput(t.component, 'status', 'ATIVA');

      setSignalInput(t.component, 'renascimento', etapa(0));
      t.atualizar();
      expect(screen.queryByRole('button', { name: 'Anular erro crítico' })).toBeNull();
    });

    it('histórico diz o erro anulado; reverter com devolve falso avisa antes e não diz "devolvido"', async () => {
      api.reverter.mockReturnValue(of({}));
      const t = await montar({ isMestre: true, usos: [uso({ anulaErro: true, devolve: false })] });
      expect(t.texto()).toContain('anulou um erro crítico');
      expect(t.texto()).toContain('A sessão desse dado já acabou: ele não volta.');
      t.clicar('Reverter');
      expect(toast.success).toHaveBeenCalledWith('Uso revertido.');
    });

    it('servidor antigo não pede os ganhos nem a escada', async () => {
      const t = await montar({ saldo: [d6(2)] });
      expect(extras.ganhos).not.toHaveBeenCalled();
      expect(escada.buscar).not.toHaveBeenCalled();
      expect(t.texto()).not.toContain('Tirei 20');
    });
  });
});
