/**
 * JogosDisponiveisComponent: renderiza o template de verdade.
 * O "?" é trocado por um stub porque input() obrigatório não liga em JIT.
 */
import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogosDisponiveisComponent } from './jogos-disponiveis.component';
import { JogoPublico, JogosPublicosService } from './jogos-publicos.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { AuthService } from '@services/auth.service';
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
  perdido?: number;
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
  const auth = { getUserInfo: vi.fn(() => of({})), currentUser: () => null, saiu: () => false };
  const opcao = { key: '7-JOGADOR', type: 'JOGADOR', jogoId: 7 };
  const contexto = { contextOptions: () => [opcao], selecionar: vi.fn() };
  const jogo = { currentGameId: signal(jogoAtual), selectGame: vi.fn(), jogoPerdido: signal<number | null>(opcoes.perdido ?? null) };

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
      { provide: AuthService, useValue: auth },
      { provide: ContextService, useValue: contexto },
    ],
  });
  const atualizar = () => resultado.fixture.detectChanges();
  const tocar = (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    atualizar();
  };
  return { ...resultado, api, publicos, participantes, toast, router, jogo, auth, contexto, opcao, atualizar, tocar };
}

describe('JogosDisponiveisComponent', () => {
  const rolar = vi.fn();
  let poucoMovimento = false;

  beforeEach(() => {
    poucoMovimento = false;
    rolar.mockClear();
    // O jsdom não tem rolagem nem consulta de mídia
    Element.prototype.scrollIntoView = rolar;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: poucoMovimento && query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  /** Como o back responde depois do pedido: o jogo sai dos abertos e entra nos meus */
  function pedidoGravado(tela: Awaited<ReturnType<typeof montar>>) {
    tela.api.listJogos.mockReturnValue(of([{ ...meuJogo, id: 7, nome: aberto.nome }]));
    tela.publicos.listar.mockReturnValue(of([]));
    tela.participantes.meuStatus.mockReturnValue(of({ status: 'PENDENTE' }));
  }

  it('"Pedir para entrar" vira "Aguardando o Mestre" sem recarregar', async () => {
    const tela = await montar({ abertos: [aberto] });
    expect(screen.getByText('Mestre Rita · 1 jogador')).toBeTruthy();
    pedidoGravado(tela);

    tela.tocar('Pedir para entrar');

    expect(tela.participantes.solicitarParticipacao).toHaveBeenCalledWith(7);
    expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pedir para entrar' })).toBeNull();
    expect(tela.toast.success).toHaveBeenCalledWith(
      'Pedido enviado ao Mestre Rita.', undefined, undefined, 'rodape',
    );
  });

  it('releitura antiga que chega depois do pedido não desfaz o PENDENTE', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'REJEITADO' });
    const antiga = new Subject<{ status: StatusParticipante }>();
    tela.participantes.meuStatus.mockReturnValueOnce(antiga);
    fireEvent.focus(window);
    tela.atualizar();
    tela.participantes.meuStatus.mockReturnValue(of({ status: 'PENDENTE' }));

    tela.tocar('Pedir de novo');
    antiga.next({ status: 'REJEITADO' });
    tela.atualizar();

    expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
    expect(screen.queryByText('Pedido recusado')).toBeNull();
  });

  it('uma nova consulta de status cancela a anterior do mesmo jogo', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'PENDENTE' });
    const antiga = new Subject<{ status: StatusParticipante }>();
    tela.participantes.meuStatus.mockReturnValueOnce(antiga);
    fireEvent.focus(window);
    tela.participantes.meuStatus.mockReturnValue(of({ status: 'APROVADO' }));
    fireEvent.focus(window);

    antiga.next({ status: 'PENDENTE' });
    tela.atualizar();

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('pedidos em dois jogos mantêm cada botão no seu estado', async () => {
    const tela = await montar({ abertos: [aberto, { ...aberto, id: 8, nome: 'Outra' }] });
    tela.participantes.solicitarParticipacao.mockReturnValue(new Subject());
    const [primeiro, segundo] = screen.getAllByRole('button', { name: 'Pedir para entrar' });

    fireEvent.click(primeiro);
    fireEvent.click(segundo);
    tela.atualizar();

    expect(primeiro.hasAttribute('disabled')).toBe(true);
    expect(segundo.hasAttribute('disabled')).toBe(true);
  });

  it('erro ao pedir entrada relê a tela, sem repetir o aviso do interceptor', async () => {
    const tela = await montar({ abertos: [aberto] });
    tela.participantes.solicitarParticipacao.mockReturnValue(throwError(() => ({ status: 409 })));
    pedidoGravado(tela);

    tela.tocar('Pedir para entrar');

    expect(tela.toast.error).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Pedir para entrar' })).toBeNull();
    expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
  });

  it('jogo aprovado entra com um toque: seleciona e abre as fichas', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'APROVADO' });

    tela.tocar('Entrar');

    expect(tela.jogo.selectGame).toHaveBeenCalledWith(1);
    expect(tela.toast.success).toHaveBeenCalledWith('Jogo "Klayrah" selecionado!');
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
  });

  it('os títulos das listas não vão em maiúsculas', async () => {
    await montar();

    for (const nome of ['Meus jogos', 'Jogos abertos']) {
      expect(screen.getByRole('heading', { name: nome }).classList).not.toContain('uppercase');
    }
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
    tela.participantes.meuStatus.mockReturnValue(of({ status: 'PENDENTE' }));

    tela.tocar('Pedir de novo');

    expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
  });

  it('banido lê o motivo e não tem botão', async () => {
    await montar({ meus: [meuJogo], status: 'BANIDO' });

    expect(screen.getByText('O Mestre não permite mais sua entrada.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pedir|Entrar|Cancelar/ })).toBeNull();
  });

  it.each([
    ['BANIDO' as const, `Você não participa mais de ${meuJogo.nome}. O Mestre não permite mais sua entrada.`],
    ['PENDENTE' as const, `Sua entrada em ${meuJogo.nome} está aguardando o Mestre.`],
  ])('(FE-57) recarregou %s no jogo escolhido: explica por que caiu aqui', async (status, texto) => {
    await montar({ meus: [meuJogo], status, perdido: meuJogo.id });

    expect(screen.getByText(texto)).toBeTruthy();
  });

  it.each([
    ['aberto', true, `Você ainda não entrou em ${meuJogo.nome}. Toque em "Entrar no jogo".`],
    ['desativado', false, `Sua entrada em ${meuJogo.nome} está aguardando o Mestre.`],
  ])('(FE-172) entrada direta e pedido antigo, jogo %s: diz o mesmo que o cartão', async (_caso, ativo, texto) => {
    await montar({
      meus: [{ ...meuJogo, ativo, entradaComAprovacao: false }], status: 'PENDENTE', perdido: meuJogo.id,
    });

    expect(screen.getByText(texto)).toBeTruthy();
  });

  it('(FE-57) removido do jogo escolhido: explica; jogo só desativado não', async () => {
    await montar({ perdido: 999 });
    expect(screen.getByText('Você não participa mais do jogo que estava aberto.')).toBeTruthy();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    await montar({ meus: [meuJogo], status: 'APROVADO', perdido: meuJogo.id });
    expect(screen.queryByText(/Você não participa mais/)).toBeNull();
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

  it('(FE-73) "Atualizar" sem resposta: a lista fica e a tela oferece tentar de novo', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'APROVADO' });
    tela.api.listJogos.mockReturnValueOnce(throwError(() => ({ status: 504 })));
    tela.tocar('Atualizar');

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
    expect(screen.getByText('Não foi possível atualizar os jogos.')).toBeTruthy();
    tela.tocar('Tentar novamente');
    expect(screen.queryByText('Não foi possível atualizar os jogos.')).toBeNull();
  });

  async function cancelar(tela: Awaited<ReturnType<typeof montar>>) {
    tela.tocar('Cancelar pedido');
    await tela.fixture.whenStable();
    tela.tocar('Sim, cancelar');
  }

  it('cancelar o pedido pede confirmação', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'PENDENTE' });

    tela.tocar('Cancelar pedido');
    await tela.fixture.whenStable();

    expect(tela.participantes.cancelarSolicitacao).not.toHaveBeenCalled();
  });

  it('pedido cancelado: avisa e volta a poder pedir', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'PENDENTE' });
    tela.api.listJogos.mockReturnValue(of([]));
    tela.publicos.listar.mockReturnValue(of([{ ...aberto, id: 1, nome: 'Klayrah' }]));

    await cancelar(tela);

    expect(tela.participantes.cancelarSolicitacao).toHaveBeenCalledWith(1);
    expect(tela.toast.success).toHaveBeenCalledWith('Pedido cancelado.');
    expect(screen.getByRole('button', { name: 'Pedir para entrar' })).toBeTruthy();
  });

  it('falha ao cancelar relê a tela e não avisa sucesso', async () => {
    const tela = await montar({ meus: [meuJogo], status: 'PENDENTE' });
    tela.participantes.cancelarSolicitacao.mockReturnValue(throwError(() => ({ status: 409 })));
    tela.participantes.meuStatus.mockReturnValue(of({ status: 'APROVADO' }));

    await cancelar(tela);

    expect(tela.toast.success).not.toHaveBeenCalled();
    expect(tela.toast.error).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('pendente e recusado dizem o próximo passo', async () => {
    await montar({ meus: [meuJogo], status: 'PENDENTE' });
    expect(screen.getByText('Quando o Mestre aprovar, o botão Entrar aparece aqui.')).toBeTruthy();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    await montar({ meus: [meuJogo], status: 'REJEITADO' });
    expect(screen.getByText('Fale com o Mestre e peça de novo.')).toBeTruthy();
  });

  it('com a busca preenchida o campo continua, mesmo com poucos jogos', async () => {
    const muitos = Array.from({ length: 9 }, (_, i) => ({ ...aberto, id: i + 1, nome: `Mesa ${i + 1}` }));
    const tela = await montar({ abertos: muitos });
    fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar jogo' }), { target: { value: 'mesa 9' } });
    tela.publicos.listar.mockReturnValue(of(muitos.slice(0, 2)));

    fireEvent.focus(window);
    tela.atualizar();

    expect(screen.getByRole('searchbox', { name: 'Buscar jogo' })).toBeTruthy();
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

  it('depois do pedido leva a tela e o foco ao cartão em Meus jogos', async () => {
    const tela = await montar({ abertos: [aberto] });
    pedidoGravado(tela);

    tela.tocar('Pedir para entrar');
    await tela.fixture.whenStable();

    const cartao = screen.getByText('Aguardando o Mestre').closest('li');
    expect(document.activeElement).toBe(cartao);
    expect(cartao?.closest('section')?.getAttribute('aria-labelledby')).toBe('meus-jogos');
    expect(rolar).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
  });

  it('sem animação para quem pede menos movimento', async () => {
    poucoMovimento = true;
    const tela = await montar({ abertos: [aberto] });
    pedidoGravado(tela);

    tela.tocar('Pedir para entrar');
    await tela.fixture.whenStable();

    expect(rolar).toHaveBeenCalledWith({ behavior: 'auto', block: 'center' });
  });

  it('com pedido pendente e nada sobrando não diz para pedir ao Mestre criar um', async () => {
    const tela = await montar({ abertos: [aberto] });
    pedidoGravado(tela);

    tela.tocar('Pedir para entrar');

    expect(screen.getByText('Não há outros jogos abertos.')).toBeTruthy();
    expect(screen.queryByText('Nenhum jogo aberto. Peça ao Mestre para criar um.')).toBeNull();
  });

  it('pedido aceito limpa a busca', async () => {
    const muitos = Array.from({ length: 9 }, (_, i) => ({ ...aberto, id: i + 1, nome: `Mesa ${i + 1}` }));
    const tela = await montar({ abertos: muitos });
    const campo = () => screen.getByRole('searchbox', { name: 'Buscar jogo' }) as HTMLInputElement;
    fireEvent.input(campo(), { target: { value: 'mesa 9' } });
    tela.atualizar();

    tela.tocar('Pedir para entrar');

    expect(screen.getByText('Mesa 1')).toBeTruthy();
    expect(campo().value).toBe('');
  });

  describe('jogo de entrada direta (FE-160)', () => {
    const direto: JogoPublico = { ...aberto, entradaComAprovacao: false };
    const meuDireto: JogoResumo = { ...meuJogo, id: 7, nome: aberto.nome, entradaComAprovacao: false };

    it('"Entrar no jogo" entra, atualiza a pessoa e o seletor, e só então abre', async () => {
      const tela = await montar({ abertos: [direto] });
      tela.participantes.solicitarParticipacao.mockReturnValue(of({ status: 'APROVADO' }));

      tela.tocar(/Entrar no jogo/);

      expect(tela.participantes.solicitarParticipacao).toHaveBeenCalledWith(7);
      expect(tela.auth.getUserInfo).toHaveBeenCalled();
      expect(tela.contexto.selecionar).toHaveBeenCalledWith(tela.opcao);
      expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
      expect(tela.auth.getUserInfo.mock.invocationCallOrder[0])
        .toBeLessThan(tela.router.navigate.mock.invocationCallOrder[0]);
    });

    it('se o servidor responder PENDENTE, mostra o pedido enviado e não navega', async () => {
      const tela = await montar({ abertos: [direto] });
      pedidoGravado(tela);

      tela.tocar(/Entrar no jogo/);

      expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
      expect(tela.router.navigate).not.toHaveBeenCalled();
    });

    it.each([['com a chave ligada', true], ['em servidor antigo, sem o campo', undefined]])(
      '%s, continua "Pedir para entrar"', async (_caso, entradaComAprovacao) => {
        await montar({ abertos: [{ ...aberto, entradaComAprovacao }] });

        expect(screen.getByRole('button', { name: /Pedir para entrar/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Entrar no jogo/ })).toBeNull();
      });

    it('toque duplo envia uma vez', async () => {
      const tela = await montar({ abertos: [direto] });
      tela.participantes.solicitarParticipacao.mockReturnValue(new Subject());

      const botao = screen.getByRole('button', { name: /Entrar no jogo/ });
      fireEvent.click(botao);
      fireEvent.click(botao);

      expect(tela.participantes.solicitarParticipacao).toHaveBeenCalledTimes(1);
    });

    it('recusa do servidor (banido): não navega e relê a situação', async () => {
      const tela = await montar({ abertos: [direto] });
      tela.participantes.solicitarParticipacao.mockReturnValue(throwError(() => ({ status: 403 })));

      tela.tocar(/Entrar no jogo/);

      expect(tela.router.navigate).not.toHaveBeenCalled();
      expect(tela.api.listJogos.mock.calls.length).toBeGreaterThan(1);
    });

    it.each(['PENDENTE', 'REJEITADO'] as const)('pedido %s em Meus jogos mostra "Entrar no jogo"', async (status) => {
      const tela = await montar({ meus: [meuDireto], status });
      tela.participantes.solicitarParticipacao.mockReturnValue(of({ status: 'APROVADO' }));

      tela.tocar(/Entrar no jogo/);

      expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
    });

    it('pedido pendente sem o campo continua aguardando o Mestre', async () => {
      await montar({ meus: [{ ...meuDireto, entradaComAprovacao: undefined }], status: 'PENDENTE' });

      expect(screen.getByText('Aguardando o Mestre')).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Entrar no jogo/ })).toBeNull();
    });

    it('banido não ganha o botão', async () => {
      await montar({ meus: [meuDireto], status: 'BANIDO' });

      expect(screen.queryByRole('button', { name: /Entrar no jogo/ })).toBeNull();
    });
  });
});
