/**
 * JogosDisponiveisComponent: renderiza o template de verdade.
 * O "?" é trocado por um stub porque input() obrigatório não liga em JIT.
 */
import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogosDisponiveisComponent } from './jogos-disponiveis.component';
import { JogoPublico, JogosPublicosService } from './jogos-publicos.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { ToastService } from '@services/toast.service';
import { JogoResumo } from '@core/models/jogo.model';
import { StatusParticipante } from '@core/models/participante.model';
import { AjudaComponent } from '../../../../shared/ajuda';

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaStub {
  @Input() chave = '';
}

const meuJogo: JogoResumo = {
  id: 1,
  nome: 'Klayrah',
  descricao: null,
  totalParticipantes: 3,
  ativo: true,
  meuRole: 'JOGADOR',
};

const aberto: JogoPublico = {
  id: 7,
  nome: 'Campanha do Norte',
  descricao: 'Frio e lobos',
  nomeMestre: 'Rita',
  totalJogadores: 1,
};

interface Opcoes {
  meus?: JogoResumo[];
  abertos?: JogoPublico[];
  status?: StatusParticipante | null;
  jogoAtual?: number | null;
  falhaInicial?: boolean;
}

async function montar(opcoes: Opcoes = {}) {
  const { meus = [], abertos = [], status = null, jogoAtual = null } = opcoes;
  const api = { listJogos: vi.fn(() => of(meus)) };
  if (opcoes.falhaInicial) {
    api.listJogos.mockReturnValueOnce(throwError(() => ({ status: 500 })));
  }
  const publicos = { listar: vi.fn(() => of(abertos)) };
  const participantes = {
    meuStatus: vi.fn(() => of(status ? { status } : null)),
    solicitarParticipacao: vi.fn(() => of({ status: 'PENDENTE' })),
    cancelarSolicitacao: vi.fn(() => of(undefined)),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const router = { navigate: vi.fn() };
  const jogo = { currentGameId: signal(jogoAtual), selectGame: vi.fn() };

  const resultado = await render(JogosDisponiveisComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(JogosDisponiveisComponent, {
        remove: { imports: [AjudaComponent] },
        add: { imports: [AjudaStub] },
      });
    },
    providers: [
      { provide: JogosApiService, useValue: api },
      { provide: JogosPublicosService, useValue: publicos },
      { provide: ParticipanteBusinessService, useValue: participantes },
      { provide: CurrentGameService, useValue: jogo },
      { provide: ToastService, useValue: toast },
      { provide: Router, useValue: router },
    ],
  });
  const atualizar = () => resultado.fixture.detectChanges();
  const tocar = (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    atualizar();
  };
  return { ...resultado, api, publicos, participantes, toast, router, jogo, atualizar, tocar };
}

describe('JogosDisponiveisComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('"Pedir para entrar" vira "Aguardando o Mestre" sem recarregar', async () => {
    const tela = await montar({ abertos: [aberto] });
    expect(screen.getByText('Mestre Rita · 1 jogador')).toBeTruthy();

    tela.tocar('Pedir para entrar');

    expect(tela.participantes.solicitarParticipacao).toHaveBeenCalledWith(7);
    expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pedir para entrar' })).toBeNull();
    expect(tela.toast.success).toHaveBeenCalledWith('Pedido enviado ao Mestre Rita.');
    expect(tela.publicos.listar).toHaveBeenCalledTimes(1);
  });

  it('erro ao pedir entrada não repete o aviso do interceptor e libera o botão', async () => {
    const tela = await montar({ abertos: [aberto] });
    tela.participantes.solicitarParticipacao.mockReturnValue(throwError(() => ({ status: 409 })));

    tela.tocar('Pedir para entrar');

    expect(tela.toast.error).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pedir para entrar' })).toBeTruthy();
  });

  it('jogo aprovado entra com um toque: seleciona e abre as fichas', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'APROVADO' });

    tela.tocar('Entrar');

    expect(tela.jogo.selectGame).toHaveBeenCalledWith(1);
    expect(tela.toast.success).toHaveBeenCalledWith('Jogo "Klayrah" selecionado!');
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
  });

  it('marca o jogo em que se está jogando', async () => {
    await montar({ meus: [meuJogo], status: 'APROVADO', jogoAtual: 1 });

    expect(screen.getByText('Jogando aqui')).toBeTruthy();
  });

  it('não mostra "Mestre" nem "Gerenciar" para quem é jogador', async () => {
    await montar({ meus: [meuJogo], status: 'APROVADO' });

    expect(screen.queryByText('Mestre')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gerenciar' })).toBeNull();
  });

  it('o Mestre gerencia o próprio jogo, sem consulta de participação', async () => {
    const tela = await montar({ meus: [{ ...meuJogo, meuRole: 'MESTRE' }] });

    tela.tocar('Gerenciar');

    expect(tela.router.navigate).toHaveBeenCalledWith(['/mestre/jogos', 1]);
    expect(tela.participantes.meuStatus).not.toHaveBeenCalled();
  });

  it('recusado pode pedir de novo', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'REJEITADO' });
    expect(screen.getByText('Pedido recusado')).toBeTruthy();

    tela.tocar('Pedir de novo');

    expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
  });

  it('banido lê o motivo e não tem botão', async () => {
    await montar({ meus: [meuJogo], status: 'BANIDO' });

    expect(screen.getByText('O Mestre não permite mais sua entrada.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pedir|Entrar|Cancelar/ })).toBeNull();
  });

  it('sem participação diz "Sem participação" em vez de carregar para sempre', async () => {
    await montar({ meus: [meuJogo], status: null });

    expect(screen.getByText('Sem participação')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pedir para entrar' })).toBeTruthy();
  });

  it('falha ao consultar o status oferece tentar de novo, não pedir entrada', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'APROVADO' });
    tela.participantes.meuStatus.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    tela.tocar('Atualizar');

    expect(screen.queryByRole('button', { name: 'Pedir para entrar' })).toBeNull();
    tela.tocar('Tentar de novo');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('cancelar o pedido pede confirmação', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'PENDENTE' });

    tela.tocar('Cancelar pedido');
    await tela.fixture.whenStable();
    expect(tela.participantes.cancelarSolicitacao).not.toHaveBeenCalled();

    tela.tocar('Sim, cancelar');
    expect(tela.participantes.cancelarSolicitacao).toHaveBeenCalledWith(1);
  });

  it('relê ao voltar o foco: o pedido aprovado aparece sozinho', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'PENDENTE' });
    tela.participantes.meuStatus.mockReturnValue(of({ status: 'APROVADO' }));

    fireEvent.focus(window);
    tela.atualizar();

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('sem rede desabilita as ações e diz por quê', async () => {
    const tela = await montar({ abertos: [aberto] });

    fireEvent(window, new Event('offline'));
    tela.atualizar();

    expect(screen.getByText('Sem conexão')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pedir para entrar' }).hasAttribute('disabled')).toBe(true);
    fireEvent(window, new Event('online'));
  });

  it('busca só aparece com mais de 8 jogos abertos', async () => {
    const muitos = Array.from({ length: 9 }, (_, i) => ({ ...aberto, id: i + 1, nome: `Mesa ${i + 1}` }));
    const tela = await montar({ abertos: muitos });

    fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar jogo' }), { target: { value: 'mesa 9' } });
    tela.atualizar();

    expect(screen.getByText('Mesa 9')).toBeTruthy();
    expect(screen.queryByText('Mesa 1')).toBeNull();
  });

  it('vazio explica os dois blocos', async () => {
    await montar();

    expect(screen.getByText('Você ainda não participa de nenhum jogo.')).toBeTruthy();
    expect(screen.getByText('Nenhum jogo aberto. Peça ao Mestre para criar um.')).toBeTruthy();
  });

  it('erro na primeira carga não vira tela vazia e permite tentar de novo', async () => {
    const tela = await montar({ falhaInicial: true });
    expect(screen.queryByText('Você ainda não participa de nenhum jogo.')).toBeNull();

    tela.tocar('Tentar novamente');

    expect(screen.getByText('Você ainda não participa de nenhum jogo.')).toBeTruthy();
  });

  it('releitura que falha mantém o que já estava na tela', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'APROVADO' });
    tela.api.listJogos.mockReturnValueOnce(throwError(() => ({ status: 0 })));

    fireEvent.focus(window);
    tela.atualizar();

    expect(screen.getByText('Klayrah')).toBeTruthy();
  });
});
