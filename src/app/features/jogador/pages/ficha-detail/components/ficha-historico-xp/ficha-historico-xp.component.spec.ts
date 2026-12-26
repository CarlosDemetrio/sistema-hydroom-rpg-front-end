/**
 * Histórico de XP e correção. Os inputs são atribuídos direto no sinal porque o Vitest (JIT)
 * não liga input() pelo template; pelo mesmo motivo a ajuda vira um dublê.
 */
import { digitarPorCima } from '@shared/digitar-numero.testing';

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { ConfirmationService } from 'primeng/api';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HistoricoXp, XpLancamento } from '@core/models/ficha.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ToastService } from '@services/toast.service';
import { FichaHistoricoXpComponent } from './ficha-historico-xp.component';

const URL_XP = '/api/v1/fichas/7/xp';
const URL_CORRECAO = '/api/v1/fichas/7/xp/correcoes';

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaDubleComponent {
  @Input() chave = '';
}

const lancamento = (dados: Partial<XpLancamento>): XpLancamento => ({
  id: 1, tipo: 'CONCESSAO', xp: 500, totalDepois: 1500, nivelAntes: 2, nivelDepois: 3, motivo: 'Matou o chefe',
  autorNome: 'Fulano', criadoEm: '2026-12-24T19:30:00', corrigeId: null, corrigido: false, ...dados,
});

const HISTORICO: HistoricoXp = {
  xp: 1500,
  nivel: 3,
  xpSemRegistro: 0,
  lancamentos: [
    lancamento({ id: 3, tipo: 'CORRECAO', xp: -100, totalDepois: 1500, nivelAntes: 3, nivelDepois: 3, motivo: 'engano', corrigeId: 2 }),
    lancamento({ id: 2, xp: 600, totalDepois: 1600, nivelAntes: 3, nivelDepois: 3, motivo: null, corrigido: true }),
    lancamento({ id: 1 }),
  ],
};

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

describe('FichaHistoricoXpComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montar(opcoes: { isMestre?: boolean; encerrada?: boolean } = {}) {
    const toast = { success: vi.fn(), error: vi.fn() };
    const view = await render(FichaHistoricoXpComponent, {
      detectChangesOnRender: false,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false) } },
        { provide: ToastService, useValue: toast },
      ],
      configureTestBed: (tb) => {
        tb.overrideComponent(FichaHistoricoXpComponent, {
          remove: { imports: [AjudaComponent] },
          add: { imports: [AjudaDubleComponent] },
        });
      },
    });
    const c = view.fixture.componentInstance as any;
    setSignalInput(c, 'fichaId', 7);
    setSignalInput(c, 'isMestre', !!opcoes.isMestre);
    setSignalInput(c, 'encerrada', !!opcoes.encerrada);
    const corrigido = vi.fn();
    c.xpCorrigido.subscribe(corrigido);
    const atualizar = () => view.fixture.detectChanges();
    atualizar();
    const http = TestBed.inject(HttpTestingController);
    const confirmacao = view.fixture.debugElement.injector.get(ConfirmationService);
    const perguntar = vi.spyOn(confirmacao, 'confirm');
    const clicar = (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      atualizar();
    };
    const abrir = (dados: HistoricoXp = HISTORICO) => {
      clicar(/Histórico de XP/);
      http.expectOne(URL_XP).flush(dados);
      atualizar();
    };
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const preencher = (valor: number, motivo: string) => {
      c.valor.set(valor);
      c.mudouValor();
      c.motivo.set(motivo);
      c.mudouValor();
      atualizar();
    };
    return { c, http, atualizar, clicar, abrir, texto, preencher, corrigido, perguntar, toast };
  }

  const previa = { xp: 1000, nivelAntes: 3, nivelDepois: 2, avisos: ['Força passa do limite do nível 2.'], lancamento: null };

  it('XP tirado aparece com o sinal de menos, não com hífen', async () => {
    const t = await montar({ isMestre: true });
    t.abrir(HISTORICO);
    expect(document.body.textContent).toContain('−100 XP');
    expect(document.body.textContent).not.toContain('-100');
  });

  it('fechado não busca; aberto mostra quando, quanto e por quê', async () => {
    const t = await montar();
    t.http.expectNone(URL_XP);

    t.abrir();

    expect(t.texto()).toContain('+500 XP');
    expect(t.texto()).toContain('Matou o chefe');
    expect(t.texto()).toContain('por Fulano · 24/12 19:30');
    expect(t.texto()).toContain('total 1.500');
    expect(t.texto()).toContain('nível 2 → 3');
    expect(t.texto()).toContain('Correção');
    expect(t.texto()).toContain('Corrigido');
  });

  it('jogador não tem botão de corrigir', async () => {
    const t = await montar();
    t.abrir();
    expect(screen.queryByRole('button', { name: /Corrigir|Lançar correção/ })).toBeNull();
  });

  it('Mestre corrige só concessão ainda não corrigida', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    expect(screen.getAllByRole('button', { name: /^Corrigir/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Lançar correção' })).toBeTruthy();
  });

  it('ficha morta ou abandonada não oferece correção', async () => {
    const t = await montar({ isMestre: true, encerrada: true });
    t.abrir();
    expect(screen.queryByRole('button', { name: /Corrigir|Lançar correção/ })).toBeNull();
  });

  it('XP de antes do histórico é a última linha; sem nada, diz que não há', async () => {
    const t = await montar();
    t.abrir({ xp: 3000, nivel: 2, xpSemRegistro: 3000, lancamentos: [] });
    expect(t.texto()).toContain('3.000 XP de antes do histórico');
    expect(t.texto()).not.toContain('Nenhum XP registrado');

    t.clicar(/Histórico de XP/);
    t.clicar(/Histórico de XP/);
    t.http.expectOne(URL_XP).flush({ xp: 0, nivel: 1, xpSemRegistro: 0, lancamentos: [] });
    t.atualizar();
    expect(t.texto()).toContain('Nenhum XP registrado ainda.');
  });

  it('falha ao carregar permite tentar de novo', async () => {
    const t = await montar();
    t.clicar(/Histórico de XP/);
    t.http.expectOne(URL_XP).flush(null, { status: 500, statusText: 'x' });
    t.atualizar();

    t.clicar('Tentar novamente');
    t.http.expectOne(URL_XP).flush(HISTORICO);
    t.atualizar();
    expect(t.texto()).toContain('Matou o chefe');
  });

  it('corrigir um lançamento preenche o valor contrário; só confirma depois de simular', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar(/^Corrigir/);
    expect(t.c.valor()).toBe(-500);
    t.preencher(-500, 'engano');
    expect(screen.queryByRole('button', { name: 'Confirmar correção' })).toBeNull();

    t.clicar('Ver o que muda');
    const simulacao = t.http.expectOne(URL_CORRECAO);
    expect(simulacao.request.body).toEqual({ xp: -500, motivo: 'engano', corrigeId: 1, simular: true });
    simulacao.flush(previa);
    t.atualizar();
    expect(t.texto()).toContain('XP 1.500 → 1.000 · nível 3 → 2');
    expect(t.texto()).toContain('Força passa do limite do nível 2.');

    t.clicar('Confirmar correção');
    const gravacao = t.http.expectOne(URL_CORRECAO);
    expect(gravacao.request.body).toEqual({ xp: -500, motivo: 'engano', corrigeId: 1, simular: false });
    gravacao.flush({ ...previa, lancamento: lancamento({ id: 4, tipo: 'CORRECAO' }) });
    t.atualizar();

    expect(t.corrigido).toHaveBeenCalledOnce();
    t.http.expectOne(URL_XP).flush(HISTORICO);
  });

  it('mudar o valor ou o motivo volta ao primeiro passo', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-10, 'engano');
    t.clicar('Ver o que muda');
    t.http.expectOne(URL_CORRECAO).flush(previa);
    t.atualizar();
    expect(screen.getByRole('button', { name: 'Confirmar correção' })).toBeTruthy();

    t.preencher(-20, 'engano');
    expect(screen.queryByRole('button', { name: 'Confirmar correção' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver o que muda' })).toBeTruthy();
  });

  it('o aviso do servidor sobre o nível aparece antes de confirmar', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-10, 'engano');
    t.clicar('Ver o que muda');
    t.http.expectOne(URL_CORRECAO).flush({ ...previa, avisos: ['A ficha cai para o nível 2.'] });
    t.atualizar();

    expect(document.body.textContent).toContain('A ficha cai para o nível 2.');
    expect(screen.getByRole('button', { name: 'Confirmar correção' })).toBeTruthy();
  });

  it('nível que não muda não aparece na prévia', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-10, 'engano');
    t.clicar('Ver o que muda');
    t.http.expectOne(URL_CORRECAO).flush({ ...previa, xp: 1490, nivelDepois: 3, avisos: [] });
    t.atualizar();

    expect(t.texto()).toContain('XP 1.500 → 1.490');
    expect(t.texto()).not.toContain('nível 3 → 3');
  });

  it('XP mudado por fora derruba a prévia: é preciso simular de novo', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-10, 'engano');
    t.clicar('Ver o que muda');
    t.http.expectOne(URL_CORRECAO).flush(previa);
    t.atualizar();

    setSignalInput(t.c, 'recarregar', 1);
    t.atualizar();
    t.http.expectOne(URL_XP).flush({ ...HISTORICO, xp: 2000 });
    t.atualizar();

    expect(screen.queryByRole('button', { name: 'Confirmar correção' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver o que muda' })).toBeTruthy();
  });

  it('o erro do servidor fica no diálogo', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-9000, 'engano');
    t.clicar('Ver o que muda');
    t.http.expectOne(URL_CORRECAO)
      .flush({ message: 'O XP da ficha ficaria abaixo de zero' }, { status: 422, statusText: 'x' });
    t.atualizar();

    expect(t.texto()).toContain('O XP da ficha ficaria abaixo de zero');
    expect(t.c.corrigindo()).toBe(true);
  });

  it('sem valor ou sem motivo não simula', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(0, 'engano');
    t.c.simular();
    t.preencher(-10, '  ');
    t.c.simular();
    t.http.expectNone(URL_CORRECAO);
  });

  it('toque duplo não corrige duas vezes', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-10, 'engano');
    t.c.simular();
    t.c.simular();
    t.http.expectOne(URL_CORRECAO).flush(previa);
    t.c.confirmar();
    t.c.confirmar();
    t.http.expectOne(URL_CORRECAO);
  });

  it('fechar com o que foi escrito pergunta; gravando, não oferece descartar', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar('Lançar correção');
    t.preencher(-10, 'engano');
    t.c.fechar();
    expect(t.perguntar.mock.lastCall![0].acceptButtonProps.label).toBe('Descartar');

    t.c.simular();
    t.http.expectOne(URL_CORRECAO).flush(previa);
    t.c.confirmar();
    t.c.fechar();
    const pergunta = t.perguntar.mock.lastCall![0];
    expect(pergunta.header).toBe('Ainda salvando');
    expect(pergunta.acceptButtonProps.label).toBe('Sair');
    expect(pergunta.rejectButtonProps.label).toBe('Esperar');
  });

  it('fechar sem ter escrito nada não pergunta', async () => {
    const t = await montar({ isMestre: true });
    t.abrir();
    t.clicar(/^Corrigir/);
    t.c.fechar();
    expect(t.perguntar).not.toHaveBeenCalled();
    expect(t.c.corrigindo()).toBe(false);
  });

  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const t = await montar({ isMestre: true });
    const assentar = async () => { t.atualizar(); await new Promise((r) => setTimeout(r)); t.atualizar(); };
    t.abrir();
    t.clicar('Lançar correção');
    t.c.valor.set(-100);
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('#correcao-xp')!;
    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect(t.c.valor()).toBe(-50);
  });

  it('o ato de renascer tem título próprio, sem "Corrigir" nele nem no XP de antes', async () => {
    const { abrir, atualizar, http } = await montar({ isMestre: true });
    abrir({
      ...HISTORICO,
      lancamentos: [
        lancamento({ id: 9, tipo: 'RENASCIMENTO', xp: -1500, nivelAntes: 35, nivelDepois: 1, motivo: null }),
        lancamento({ id: 1 }),
      ],
    });
    http.expectOne('/api/v1/fichas/7/renascimentos').flush([{ id: 4, tipo: 'RENASCIMENTO', numero: 1, lancamentoXpId: 9, podeDesfazer: true }]);
    atualizar();

    expect(document.body.textContent).toContain('1º renascimento');
    expect(screen.queryByRole('button', { name: /^Corrigir/ })).toBeNull();
  });
});

describe('FichaHistoricoXpComponent: informados', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('mostra o informado, mesmo sem linha de XP, e nada para desfazer', async () => {
    const view = await render(FichaHistoricoXpComponent, {
      detectChangesOnRender: false,
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false) } },
        { provide: ToastService, useValue: {} },
      ],
      configureTestBed: (tb) => {
        tb.overrideComponent(FichaHistoricoXpComponent, {
          remove: { imports: [AjudaComponent] }, add: { imports: [AjudaDubleComponent] },
        });
      },
    });
    setSignalInput(view.fixture.componentInstance, 'fichaId', 7);
    setSignalInput(view.fixture.componentInstance, 'temEtapas', true);
    view.fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    fireEvent.click(screen.getByRole('button', { name: /Histórico de XP/ }));
    http.expectOne(URL_XP).flush({ xp: 0, nivel: 1, xpSemRegistro: 0, lancamentos: [] });
    http.expectOne('/api/v1/fichas/7/renascimentos').flush([
      { id: 3, tipo: 'ASCENSAO', numero: 4, informado: true, renascimentos: 5, ascensoes: 4 },
      { id: 2, tipo: 'RENASCIMENTO', numero: 3, informado: true, renascimentos: null, ascensoes: null },
      { id: 1, tipo: 'RENASCIMENTO', numero: 2, informado: true, desfeitoEm: '2026-12-26T10:00:00' },
    ]);
    view.fixture.detectChanges();

    expect(document.body.textContent).toContain('5 renascimentos e 4 ascensões informados');
    expect(document.body.textContent).toContain('3 renascimentos informados');
    expect(document.body.textContent).not.toContain('2 renascimentos informados');
    expect(screen.queryByRole('button', { name: /Desfazer/ })).toBeNull();
  });
});
