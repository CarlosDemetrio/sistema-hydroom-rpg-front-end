import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { JogoBusinessService } from './jogo-business.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoResumo, Jogo } from '@core/models/jogo.model';
import { CreateJogoDto, UpdateJogoDto } from '@core/models/dtos/jogo.dto';

// ============================================================
// Stubs
// ============================================================

const jogoResumoStub: JogoResumo = {
  id: 1,
  nome: 'Campanha dos Heróis',
  descricao: 'Uma aventura épica',
  totalParticipantes: 5,
  ativo: true,
  meuRole: 'MESTRE',
};

const jogoResumo2Stub: JogoResumo = {
  id: 2,
  nome: 'Segunda Campanha',
  descricao: null,
  totalParticipantes: 2,
  ativo: true,
  meuRole: 'JOGADOR',
};

const jogoDetalheStub: Jogo = {
  id: 1,
  nome: 'Campanha dos Heróis',
  descricao: 'Uma aventura épica',
  dataInicio: '2024-01-01',
  dataFim: null,
  ativo: true,
  totalParticipantes: 5,
  meuRole: 'MESTRE',
};

// ============================================================
// Helpers
// ============================================================

function criarJogosStoreMock(jogosIniciais: JogoResumo[] = []) {
  const jogosSignal = signal<JogoResumo[]>(jogosIniciais);
  const loadingSignal = signal(false);
  const errorSignal = signal<string | null>(null);

  return {
    jogos: jogosSignal.asReadonly(),
    loading: loadingSignal.asReadonly(),
    error: errorSignal.asReadonly(),
    setJogos: vi.fn((jogos: JogoResumo[]) => jogosSignal.set(jogos)),
    addJogo: vi.fn(),
    updateJogoInState: vi.fn(),
    removeJogo: vi.fn((id: number) => jogosSignal.set(jogosSignal().filter(j => j.id !== id))),
    setLoading: vi.fn(),
    setError: vi.fn(),
    jogosAtivos: () => jogosSignal().filter(j => j.ativo),
    setParticipantes: vi.fn(),
    addParticipante: vi.fn(),
    updateParticipanteInState: vi.fn(),
    removeParticipante: vi.fn(),
    getParticipantes: vi.fn(() => []),
    participantes: signal(new Map()),
  };
}

// ============================================================
// Testes
// ============================================================

describe('JogoBusinessService', () => {
  let service: JogoBusinessService;
  let jogosStoreMock: ReturnType<typeof criarJogosStoreMock>;
  let jogosApiMock: { [key: string]: ReturnType<typeof vi.fn> };

  let authMock: { currentUser: () => UserInfo | null; setCurrentUser: ReturnType<typeof vi.fn>; getUserInfo: ReturnType<typeof vi.fn> };
  let jogoAtualMock: { currentGameId: ReturnType<typeof vi.fn>; selectGame: ReturnType<typeof vi.fn>; clearGame: ReturnType<typeof vi.fn>; reconcileSelection: ReturnType<typeof vi.fn> };

  function configurarTestBed(jogosIniciais: JogoResumo[] = [], usuario: UserInfo | null = null) {
    authMock = {
      currentUser: () => usuario,
      setCurrentUser: vi.fn((u: UserInfo) => (usuario = u)),
      getUserInfo: vi.fn().mockReturnValue(of(usuario)),
    };
    jogoAtualMock = {
      currentGameId: vi.fn().mockReturnValue(null),
      selectGame: vi.fn(),
      clearGame: vi.fn(),
      reconcileSelection: vi.fn(),
    };
    jogosStoreMock = criarJogosStoreMock(jogosIniciais);
    jogosApiMock = {
      listJogos: vi.fn().mockReturnValue(of(jogosIniciais)),
      listMeusJogos: vi.fn(),
      getJogo: vi.fn(),
      createJogo: vi.fn(),
      updateJogo: vi.fn(),
      deleteJogo: vi.fn(),
      ativarJogo: vi.fn(),
      duplicarJogo: vi.fn(),
      exportarConfig: vi.fn(),
      importarConfig: vi.fn(),
      getDashboard: vi.fn(),
      listParticipantes: vi.fn(),
      solicitarParticipacao: vi.fn(),
      aprovarParticipante: vi.fn(),
      rejeitarParticipante: vi.fn(),
      banirParticipante: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        JogoBusinessService,
        { provide: JogosStore, useValue: jogosStoreMock },
        { provide: JogosApiService, useValue: jogosApiMock },
        { provide: AuthService, useValue: authMock },
        { provide: CurrentGameService, useValue: jogoAtualMock },
      ],
    });

    service = TestBed.inject(JogoBusinessService);
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ============================================================
  // Estado exposto
  // ============================================================

  describe('estado exposto', () => {
    it('deve expor o signal de jogos do store', () => {
      configurarTestBed([jogoResumoStub]);

      expect(service.jogos()).toHaveLength(1);
    });

    it('deve expor o signal de loading do store', () => {
      configurarTestBed();

      expect(service.loading()).toBe(false);
    });

    it('deve expor o signal de error do store', () => {
      configurarTestBed();

      expect(service.error()).toBeNull();
    });
  });

  // ============================================================
  // loadJogos
  // ============================================================

  describe('loadJogos', () => {
    it('deve chamar a API e atualizar o store com os jogos retornados', () => {
      configurarTestBed();
      jogosApiMock['listJogos'].mockReturnValue(of([jogoResumoStub, jogoResumo2Stub]));

      service.loadJogos().subscribe();

      expect(jogosApiMock['listJogos']).toHaveBeenCalledTimes(1);
      expect(jogosStoreMock.setJogos).toHaveBeenCalledWith([jogoResumoStub, jogoResumo2Stub]);
    });

    it('deve retornar a lista de jogos via Observable', () => {
      configurarTestBed();
      jogosApiMock['listJogos'].mockReturnValue(of([jogoResumoStub]));

      let resultado: JogoResumo[] = [];
      service.loadJogos().subscribe(jogos => (resultado = jogos));

      expect(resultado).toHaveLength(1);
      expect(resultado[0].nome).toBe('Campanha dos Heróis');
    });
  });

  // ============================================================
  // loadMeusJogos
  // ============================================================

  describe('loadMeusJogos', () => {
    it('deve chamar listMeusJogos na API', () => {
      configurarTestBed();
      jogosApiMock['listMeusJogos'].mockReturnValue(of([]));

      service.loadMeusJogos().subscribe();

      expect(jogosApiMock['listMeusJogos']).toHaveBeenCalledTimes(1);
    });

    it('NÃO deve atualizar o store (apenas delega à API)', () => {
      configurarTestBed();
      jogosApiMock['listMeusJogos'].mockReturnValue(of([]));

      service.loadMeusJogos().subscribe();

      expect(jogosStoreMock.setJogos).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // getJogo
  // ============================================================

  describe('getJogo', () => {
    it('deve chamar a API com o ID correto', () => {
      configurarTestBed();
      jogosApiMock['getJogo'].mockReturnValue(of(jogoDetalheStub));

      service.getJogo(1).subscribe();

      expect(jogosApiMock['getJogo']).toHaveBeenCalledWith(1);
    });

    it('deve retornar o detalhe do jogo', () => {
      configurarTestBed();
      jogosApiMock['getJogo'].mockReturnValue(of(jogoDetalheStub));

      let resultado: Jogo | undefined;
      service.getJogo(1).subscribe(j => (resultado = j));

      expect(resultado?.id).toBe(1);
      expect(resultado?.nome).toBe('Campanha dos Heróis');
    });
  });

  describe('duplicarJogo', () => {
    it('relê os jogos e o usuário, e deixa a escolha do atual para a rota', () => {
      configurarTestBed();
      jogosApiMock['duplicarJogo'].mockReturnValue(of({ jogoId: 9, nome: 'Cópia' }));

      let novo: number | undefined;
      service.duplicarJogo(1, { novoNome: 'Cópia' }).subscribe(r => (novo = r.jogoId));

      expect(novo).toBe(9);
      expect(jogosApiMock['listJogos']).toHaveBeenCalled();
      expect(authMock.getUserInfo).toHaveBeenCalled();
      expect(jogoAtualMock.selectGame).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // createJogo
  // ============================================================

  describe('createJogo', () => {
    it('deve chamar a API com o DTO correto', () => {
      configurarTestBed();
      const dto: CreateJogoDto = { nome: 'Nova Campanha' };
      jogosApiMock['createJogo'].mockReturnValue(of(jogoDetalheStub));

      service.createJogo(dto).subscribe();

      expect(jogosApiMock['createJogo']).toHaveBeenCalledWith(dto);
    });

    it('deve retornar o jogo criado', () => {
      configurarTestBed();
      jogosApiMock['createJogo'].mockReturnValue(of(jogoDetalheStub));

      let resultado: Jogo | undefined;
      service.createJogo({ nome: 'Nova Campanha' }).subscribe(j => (resultado = j));

      expect(resultado?.id).toBe(1);
    });
  });

  // ============================================================
  // updateJogo
  // ============================================================

  describe('updateJogo', () => {
    it('deve chamar a API com o ID e DTO corretos', () => {
      configurarTestBed();
      const dto: UpdateJogoDto = { nome: 'Nome Atualizado' };
      jogosApiMock['updateJogo'].mockReturnValue(of({ ...jogoDetalheStub, nome: 'Nome Atualizado' }));

      service.updateJogo(1, dto).subscribe();

      expect(jogosApiMock['updateJogo']).toHaveBeenCalledWith(1, dto);
    });
  });

  // ============================================================
  // deleteJogo
  // ============================================================

  describe('deleteJogo', () => {
    it('deve chamar a API com o ID correto', () => {
      configurarTestBed([jogoResumoStub]);
      jogosApiMock['deleteJogo'].mockReturnValue(of(undefined));

      service.deleteJogo(1).subscribe();

      expect(jogosApiMock['deleteJogo']).toHaveBeenCalledWith(1);
    });

    it('deve remover o jogo do store após deletar', () => {
      configurarTestBed([jogoResumoStub]);
      jogosApiMock['deleteJogo'].mockReturnValue(of(undefined));

      service.deleteJogo(1).subscribe();

      expect(jogosStoreMock.removeJogo).toHaveBeenCalledWith(1);
    });
  });

  // ============================================================
  // Sincronia com o usuário e o jogo atual
  // ============================================================

  describe('depois de criar, editar ou excluir', () => {
    const mestre: UserInfo = {
      nome: 'Mestre', email: 'm@test.com', role: 'MESTRE',
      jogos: [{ jogoId: 1, jogoNome: 'Campanha dos Heróis', roles: ['MESTRE'], statusParticipacao: 'APROVADO' }],
    };

    it('criar recarrega a lista e o usuário, e o jogo criado vira o atual', () => {
      configurarTestBed();
      jogosApiMock['createJogo'].mockReturnValue(of(jogoDetalheStub));

      service.createJogo({ nome: 'Nova' }).subscribe();

      expect(jogosApiMock['listJogos']).toHaveBeenCalledTimes(1);
      expect(authMock.getUserInfo).toHaveBeenCalledTimes(1);
      expect(jogoAtualMock.selectGame).toHaveBeenCalledExactlyOnceWith(1);
    });

    it('editar recarrega a lista e o usuário, sem trocar o jogo atual', () => {
      configurarTestBed();
      jogosApiMock['updateJogo'].mockReturnValue(of(jogoDetalheStub));

      service.updateJogo(1, { nome: 'Outro' }).subscribe();

      expect(jogosApiMock['listJogos']).toHaveBeenCalledTimes(1);
      expect(authMock.getUserInfo).toHaveBeenCalledTimes(1);
      expect(jogoAtualMock.selectGame).not.toHaveBeenCalled();
    });

    it('falha ao recarregar não transforma a gravação em erro', () => {
      configurarTestBed();
      jogosApiMock['createJogo'].mockReturnValue(of(jogoDetalheStub));
      jogosApiMock['listJogos'].mockReturnValue(throwError(() => new Error('rede')));
      authMock.getUserInfo.mockReturnValue(throwError(() => new Error('rede')));
      const emitidos: Jogo[] = [];

      service.createJogo({ nome: 'Nova' }).subscribe(j => emitidos.push(j));

      expect(emitidos).toEqual([jogoDetalheStub]);
      expect(jogoAtualMock.selectGame).toHaveBeenCalledWith(1);
    });

    it('excluir o jogo atual limpa a seleção', () => {
      configurarTestBed([jogoResumoStub], mestre);
      jogoAtualMock.currentGameId.mockReturnValue(1);
      jogosApiMock['deleteJogo'].mockReturnValue(of(undefined));

      service.deleteJogo(1).subscribe();

      expect(jogoAtualMock.clearGame).toHaveBeenCalledTimes(1);
      expect(jogoAtualMock.reconcileSelection).toHaveBeenCalled();
    });

    it('excluir outro jogo mantém a seleção', () => {
      configurarTestBed([jogoResumoStub], mestre);
      jogoAtualMock.currentGameId.mockReturnValue(2);
      jogosApiMock['deleteJogo'].mockReturnValue(of(undefined));

      service.deleteJogo(1).subscribe();

      expect(jogoAtualMock.clearGame).not.toHaveBeenCalled();
    });

    it('o jogo excluído sai do contexto mesmo se o back falhar ou ainda o listar', () => {
      configurarTestBed([jogoResumoStub], mestre);
      jogosApiMock['deleteJogo'].mockReturnValue(of(undefined));
      authMock.getUserInfo.mockReturnValue(throwError(() => new Error('500')));

      service.deleteJogo(1).subscribe();

      expect(authMock.currentUser()?.jogos).toEqual([]);
    });
  });
});

describe('JogoBusinessService: um GET /jogos por navegação', () => {
  function montar() {
    const navegacao = { id: 1 };
    const api = { listJogos: vi.fn(() => of([jogoResumoStub])) };
    TestBed.configureTestingModule({
      providers: [
        JogoBusinessService,
        { provide: JogosStore, useValue: criarJogosStoreMock() },
        { provide: JogosApiService, useValue: api },
        { provide: AuthService, useValue: {} },
        { provide: CurrentGameService, useValue: {} },
        { provide: Router, useValue: { currentNavigation: () => navegacao, lastSuccessfulNavigation: () => null } },
      ],
    });
    const service = TestBed.inject(JogoBusinessService);
    const pedir = (opcoes?: { reaproveitar?: boolean; daAnterior?: boolean }) => service.loadJogos(opcoes).subscribe();
    return { service, api, navegacao, pedir };
  }

  it('quem pede para reaproveitar usa o pedido da mesma navegação', () => {
    const t = montar();
    t.pedir();
    t.pedir({ reaproveitar: true });
    expect(t.api.listJogos).toHaveBeenCalledTimes(1);
  });

  it('nova navegação e quem não pede para reaproveitar buscam de novo', () => {
    const t = montar();
    t.pedir();
    t.pedir();
    t.navegacao.id = 2;
    t.pedir({ reaproveitar: true });
    expect(t.api.listJogos).toHaveBeenCalledTimes(3);
  });

  it('o redirecionamento da home aproveita o pedido da navegação anterior', () => {
    const t = montar();
    t.pedir({ reaproveitar: true });
    t.navegacao.id = 2;
    t.pedir({ reaproveitar: true, daAnterior: true });
    t.pedir({ reaproveitar: true });
    expect(t.api.listJogos).toHaveBeenCalledTimes(1);
  });

  it('pedido em voo que falha não derruba quem pegou carona', () => {
    const t = montar();
    const emVoo = new Subject<JogoResumo[]>();
    t.api.listJogos.mockReturnValueOnce(emVoo);
    let recebidos: JogoResumo[] | undefined;
    t.service.loadJogos().subscribe({ error: () => {} });
    t.service.loadJogos({ reaproveitar: true }).subscribe((j) => (recebidos = j));
    emVoo.error({ status: 500 });
    expect(recebidos).toEqual([jogoResumoStub]);
    expect(t.api.listJogos).toHaveBeenCalledTimes(2);
  });
});
