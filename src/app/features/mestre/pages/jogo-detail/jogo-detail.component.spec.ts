import { Input, Output } from '@angular/core';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { Dialog } from 'primeng/dialog';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { LoadingSpinnerComponent } from '@shared/components/loading-spinner.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { vi, beforeEach } from 'vitest';

import { JogoDetailComponent } from './jogo-detail.component';
import { BonusNaLinhaService } from '../../bonus-na-linha/bonus-na-linha.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { JogosStore } from '@core/stores/jogos.store';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ToastService } from '@services/toast.service';
import { Participante } from '@core/models/participante.model';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

// JIT: sem isto o pai não passa valores aos input() das peças
registrarInputs(FotoUsuarioComponent, ['nome', 'foto', 'tamanho']);
// Pelo decorator: o TestBed recompila a gaveta, e o registro direto nos inputs se perde
for (const nome of ['conta', 'dado', 'de', 'daFicha', 'jogoId', 'comLigacao']) Input({ isSignal: true, alias: nome } as Input)(GavetaDaContaComponent.prototype, nome);
Output()(GavetaDaContaComponent.prototype, 'fechar');


// ============================================================
// Stubs
// ============================================================

const participanteAprovado: Participante = {
  id: 10,
  jogoId: 1,
  usuarioId: 42,
  nomeUsuario: 'Jogador Alpha',
  role: 'JOGADOR',
  status: 'APROVADO',
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const participantePendente: Participante = {
  id: 11,
  jogoId: 1,
  usuarioId: 55,
  nomeUsuario: 'Jogador Beta',
  role: 'JOGADOR',
  status: 'PENDENTE',
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const participanteBanido: Participante = {
  id: 12,
  jogoId: 1,
  usuarioId: 66,
  nomeUsuario: 'Jogador Gamma',
  role: 'JOGADOR',
  status: 'BANIDO',
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const participanteRejeitado: Participante = {
  id: 13,
  jogoId: 1,
  usuarioId: 77,
  nomeUsuario: 'Jogador Delta',
  role: 'JOGADOR',
  status: 'REJEITADO',
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const todosParticipantes = [
  participanteAprovado,
  participantePendente,
  participanteBanido,
  participanteRejeitado,
];

// ============================================================
// Mock factories
// ============================================================

function criarParticipanteServiceMock(participantes: Participante[] = []) {
  return {
    loadParticipantes: vi.fn().mockReturnValue(of(participantes)),
    aprovarParticipante: vi.fn().mockReturnValue(of({ ...participantePendente, status: 'APROVADO' })),
    rejeitarParticipante: vi.fn().mockReturnValue(of({ ...participantePendente, status: 'REJEITADO' })),
    banirParticipante: vi.fn().mockReturnValue(of({ ...participanteAprovado, status: 'BANIDO' })),
    desbanirParticipante: vi.fn().mockReturnValue(of({ ...participanteBanido, status: 'APROVADO' })),
    removerParticipante: vi.fn().mockReturnValue(of(undefined)),
  };
}

function criarJogosStoreMock(participantes: Participante[] = []) {
  return {
    getParticipantes: vi.fn().mockReturnValue(participantes),
  };
}

function criarJogoFacadeMock(meuRole: 'MESTRE' | 'JOGADOR' = 'MESTRE') {
  return {
    loading: signal(false).asReadonly(),
    error: signal<string | null>(null).asReadonly(),
    jogos: signal([{ id: 1, nome: 'Campanha Épica', ativo: true, totalParticipantes: 4, meuRole }]).asReadonly(),
    loadJogos: vi.fn().mockReturnValue(of([])),
    deleteJogo: vi.fn().mockReturnValue(of(undefined)),
    duplicarJogo: vi.fn().mockReturnValue(of({ jogoId: 2, nome: 'Campanha Épica (cópia)' })),
    recarregar: vi.fn().mockReturnValue(of(undefined)),
  };
}

function criarFichaServiceMock() {
  return {
    fichas: signal([]).asReadonly(),
    loadFichas: vi.fn().mockReturnValue(of([])),
  };
}

function criarCurrentGameServiceMock() {
  return {
    currentGameId: signal<number | null>(null).asReadonly(),
    selectGame: vi.fn(),
  };
}

// ============================================================
// Helpers de configuração do TestBed
// ============================================================

function configurarTestBed(participantes: Participante[] = todosParticipantes, aba: string | null = null, meuRole: 'MESTRE' | 'JOGADOR' = 'MESTRE', comTela = false) {
  const participanteServiceMock = criarParticipanteServiceMock(participantes);
  const jogosStoreMock = criarJogosStoreMock(participantes);
  const jogoFacadeMock = criarJogoFacadeMock(meuRole);
  const fichaServiceMock = criarFichaServiceMock();
  const currentGameServiceMock = criarCurrentGameServiceMock();
  const confirmationServiceMock = { confirm: vi.fn() };
  const toastServiceMock = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const routerMock = { navigate: vi.fn() };
  const parametros = new BehaviorSubject(convertToParamMap({ id: '1' }));

  const partesMock = { ler: vi.fn().mockReturnValue(of({})) };
  const jogosApiMock = { exportarConfig: vi.fn(), importarConfig: vi.fn() };

  TestBed.configureTestingModule({
    imports: [JogoDetailComponent],
    providers: [
      { provide: PartesJogoService, useValue: partesMock },
      { provide: JogosApiService, useValue: jogosApiMock },
      { provide: ParticipanteBusinessService, useValue: participanteServiceMock },
      { provide: JogosStore, useValue: jogosStoreMock },
        { provide: JogoManagementFacadeService, useValue: jogoFacadeMock },
        { provide: FichaBusinessService, useValue: fichaServiceMock },
        { provide: CurrentGameService, useValue: currentGameServiceMock },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: parametros, snapshot: { paramMap: { get: () => '1' }, queryParamMap: { get: () => aba } } },
      },
      { provide: Router, useValue: routerMock },
      { provide: ToastService, useValue: toastServiceMock },
      // MessageService ainda é necessário como dep transitiva do ToastService global
      { provide: MessageService, useValue: { add: vi.fn(), clear: vi.fn() } },
    ],
  });

  // ConfirmationService é provider do componente — sobrescrever via overrideComponent
  TestBed.overrideComponent(JogoDetailComponent, {
    set: {
      providers: [
        comTela ? ConfirmationService : { provide: ConfirmationService, useValue: confirmationServiceMock },
        BonusNaLinhaService,
      ],
    },
  });

  if (!comTela) TestBed.overrideTemplate(JogoDetailComponent, '<div></div>');
  else {
    // Os filhos próprios têm input obrigatório, que o JIT não liga; a janela é do PrimeNG
    TestBed.overrideComponent(JogoDetailComponent, {
      remove: { imports: [AjudaComponent, EmptyStateComponent, LoadingSpinnerComponent, PageHeaderComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
  }

  const fixture = TestBed.createComponent(JogoDetailComponent);
  const component = fixture.componentInstance;

  // Inicializa como se tivesse lido a rota
  component.jogoId.set(1);

  return {
    partesMock,
    component,
    fixture,
    participanteServiceMock,
      confirmationServiceMock,
      jogoFacadeMock,
      currentGameServiceMock,
      toastServiceMock,
      routerMock,
      parametros,
    };
}

// ============================================================
// Testes
// ============================================================

describe('JogoDetailComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('a ficha que sai da lista relida fecha a linha dela', () => {
    const { component, fixture } = configurarTestBed();
    const manter = vi.spyOn(fixture.debugElement.injector.get(BonusNaLinhaService), 'manter');
    component.carregar(true);
    expect(manter).toHaveBeenCalledWith(new Set());
  });

  describe('ao vivo', () => {
    it('relê a lista quando uma ficha do jogo muda (título dado na ficha)', () => {
      vi.useFakeTimers();
      try {
        const aviso = new Subject<void>();
        const fichasDoJogo = vi.fn().mockReturnValue(aviso);
        TestBed.overrideProvider(TempoRealService, {
          useValue: { doJogo: () => new Subject<void>(), fichasDoJogo },
        });
        const { fixture, jogoFacadeMock } = configurarTestBed();
        fixture.detectChanges();
        jogoFacadeMock.loadJogos.mockClear();

        aviso.next();
        vi.advanceTimersByTime(150);

        expect(fichasDoJogo).toHaveBeenCalledWith(1);
        expect(jogoFacadeMock.loadJogos).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  // ----------------------------------------------------------
  // removerParticipante — deve chamar removerParticipante() (não banir)
  // ----------------------------------------------------------

  describe('removerParticipante()', () => {
    const mensagem = (mock: { confirm: ReturnType<typeof vi.fn> }) => mock.confirm.mock.calls[0][0].message as string;

    it('com a entrada direta, avisa que a pessoa pode voltar e aponta o Banir', () => {
      const { component, partesMock, confirmationServiceMock } = configurarTestBed();
      partesMock.ler.mockReturnValue(of({ entradaComAprovacao: false }));

      component.removerParticipante(10);

      expect(mensagem(confirmationServiceMock)).toContain('Esta pessoa pode entrar de novo. Para impedir, use Banir.');
    });

    it.each([['com aprovação', of({ entradaComAprovacao: true })], ['sem conseguir ler as regras', throwError(() => new Error('rede'))]])(
      '%s, a pergunta é a de sempre', (_caso, leitura) => {
        const { component, partesMock, confirmationServiceMock } = configurarTestBed();
        partesMock.ler.mockReturnValue(leitura);

        component.removerParticipante(10);

        expect(mensagem(confirmationServiceMock)).toContain('Pode pedir para entrar de novo.');
        expect(mensagem(confirmationServiceMock)).not.toContain('use Banir');
      });

    it('deve chamar participanteService.removerParticipante() (não banirParticipante)', () => {
      const { component, participanteServiceMock, confirmationServiceMock } = configurarTestBed();

      // Simula o usuário confirmando o dialog
      confirmationServiceMock.confirm.mockImplementation(({ accept }: { accept: () => void }) => accept());

      component.removerParticipante(10);

      expect(participanteServiceMock.removerParticipante).toHaveBeenCalledWith(1, 10);
      expect(participanteServiceMock.banirParticipante).not.toHaveBeenCalled();
    });

    it('não chama removerParticipante() quando o usuário cancela o dialog', () => {
      const { component, participanteServiceMock, confirmationServiceMock } = configurarTestBed();

      // Não invoca accept
      confirmationServiceMock.confirm.mockImplementation(() => {});

      component.removerParticipante(10);

      expect(participanteServiceMock.removerParticipante).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // banirParticipante — deve chamar banirParticipante()
  // ----------------------------------------------------------

  describe('banirParticipante()', () => {
    it('deve chamar participanteService.banirParticipante() após confirmação', () => {
      const { component, participanteServiceMock, confirmationServiceMock } = configurarTestBed();

      confirmationServiceMock.confirm.mockImplementation(({ accept }: { accept: () => void }) => accept());

      component.banirParticipante(10);

      expect(participanteServiceMock.banirParticipante).toHaveBeenCalledWith(1, 10);
    });

    it('não chama banirParticipante() quando o usuário cancela', () => {
      const { component, participanteServiceMock, confirmationServiceMock } = configurarTestBed();

      confirmationServiceMock.confirm.mockImplementation(() => {});

      component.banirParticipante(10);

      expect(participanteServiceMock.banirParticipante).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // desbanirParticipante — deve chamar desbanirParticipante() sem dialog
  // ----------------------------------------------------------

  describe('desbanirParticipante()', () => {
    it('deve chamar participanteService.desbanirParticipante() diretamente (sem dialog)', () => {
      const { component, participanteServiceMock, confirmationServiceMock } = configurarTestBed();

      component.desbanirParticipante(12);

      expect(participanteServiceMock.desbanirParticipante).toHaveBeenCalledWith(1, 12);
      expect(confirmationServiceMock.confirm).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // participantesFiltrados — filtro por status
  // ----------------------------------------------------------

  describe('participantesFiltrados()', () => {
    it('retorna todos os participantes quando filtro é TODOS', () => {
      const { component } = configurarTestBed(todosParticipantes);

      component.filtroStatus.set('TODOS');

      expect(component.participantesFiltrados().length).toBe(4);
    });

    it('filtra por APROVADO corretamente', () => {
      const { component } = configurarTestBed(todosParticipantes);

      component.filtroStatus.set('APROVADO');

      const filtrados = component.participantesFiltrados();
      expect(filtrados.length).toBe(1);
      expect(filtrados[0].status).toBe('APROVADO');
    });

    it('filtra por PENDENTE corretamente', () => {
      const { component } = configurarTestBed(todosParticipantes);

      component.filtroStatus.set('PENDENTE');

      const filtrados = component.participantesFiltrados();
      expect(filtrados.length).toBe(1);
      expect(filtrados[0].status).toBe('PENDENTE');
    });

    it('filtra por BANIDO corretamente', () => {
      const { component } = configurarTestBed(todosParticipantes);

      component.filtroStatus.set('BANIDO');

      const filtrados = component.participantesFiltrados();
      expect(filtrados.length).toBe(1);
      expect(filtrados[0].status).toBe('BANIDO');
    });

    it('retorna lista vazia quando nenhum participante corresponde ao filtro', () => {
      const { component } = configurarTestBed([participanteAprovado]);

      component.filtroStatus.set('BANIDO');

      expect(component.participantesFiltrados().length).toBe(0);
    });

    it('filtroStatus inicia com TODOS por padrão', () => {
      const { component } = configurarTestBed();

      expect(component.filtroStatus()).toBe('TODOS');
    });
  });

  // ----------------------------------------------------------
  // verFicha() — Mestre deve navegar para /mestre/fichas/:id
  // ----------------------------------------------------------

  describe('verFicha()', () => {
    it('navega para /mestre/fichas/:id (não /jogador/fichas/:id)', () => {
      const { component, routerMock } = configurarTestBed();

      component.verFicha(42);

      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/fichas', 42]);
    });

    it('não navega para /jogador/fichas quando o Mestre aciona verFicha()', () => {
      const { component, routerMock } = configurarTestBed();

      component.verFicha(7);

      const chamadas = routerMock.navigate.mock.calls;
      const navegouParaJogador = chamadas.some(
        (chamada: unknown[]) => Array.isArray(chamada[0]) && chamada[0][0] === '/jogador/fichas'
      );
      expect(navegouParaJogador).toBe(false);
    });
  });

  describe('definirJogoAtual()', () => {
    it('seleciona o jogo da tela como jogo atual e mostra feedback', () => {
      const { component, currentGameServiceMock, toastServiceMock } = configurarTestBed();

      component.definirJogoAtual();

      expect(currentGameServiceMock.selectGame).toHaveBeenCalledWith(1);
      expect(toastServiceMock.success).toHaveBeenCalledWith('Agora você está gerenciando este jogo');
    });
  });

  describe('abrirConfiguracoesDoJogo()', () => {
    it('define o jogo atual antes de navegar para configuracoes', () => {
      const { component, currentGameServiceMock, routerMock } = configurarTestBed();

      component.abrirConfiguracoesDoJogo();

      expect(currentGameServiceMock.selectGame).toHaveBeenCalledWith(1);
      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/config']);
    });
  });

  describe('contagem de participantes', () => {
    it('não conta o Mestre e usa o singular', () => {
      const mestre: Participante = { ...participanteAprovado, id: 1, role: 'MESTRE' };
      const { component } = configurarTestBed([mestre, participanteAprovado, participantePendente]);

      expect(component.resumoParticipantes()).toBe('1 jogador · 1 pedido');
      expect(component.participantesFiltrados().map(p => p.id)).not.toContain(1);
    });
  });

  describe('rejeitarParticipante()', () => {
    it('só chama a API depois de confirmar', () => {
      const { component, participanteServiceMock, confirmationServiceMock } = configurarTestBed();

      component.rejeitarParticipante(11);

      expect(participanteServiceMock.rejeitarParticipante).not.toHaveBeenCalled();
      const pedido = confirmationServiceMock.confirm.mock.calls[0][0];
      expect(pedido.message).toBe('Recusar o pedido de Jogador Beta?');

      pedido.accept();

      expect(participanteServiceMock.rejeitarParticipante).toHaveBeenCalledWith(1, 11);
    });
  });

  describe('carregando', () => {
    it('fica carregando enquanto a resposta não chega', () => {
      const { component, participanteServiceMock } = configurarTestBed([]);
      const resposta = new Subject<Participante[]>();
      participanteServiceMock.loadParticipantes.mockReturnValue(resposta);

      component.carregar();
      expect(component.carregando()).toBe(true);

      resposta.next([]);
      resposta.complete();
      expect(component.carregando()).toBe(false);
    });
  });

  describe('jogo em que sou só jogador', () => {
    it('não pede participantes nem fichas, que são do Mestre', () => {
      const { component, participanteServiceMock, jogoFacadeMock } = configurarTestBed([], null, 'JOGADOR');

      component.carregar();

      expect(jogoFacadeMock.loadJogos).toHaveBeenCalled();
      expect(participanteServiceMock.loadParticipantes).not.toHaveBeenCalled();
      expect(component.souSoJogador()).toBe(true);
      expect(component.carregando()).toBe(false);
    });

    it('leva para a visão de jogador', () => {
      const { component, routerMock } = configurarTestBed([], null, 'JOGADOR');

      component.abrirVisaoDeJogador();

      expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/jogos']);
    });
  });

  describe('envio em andamento', () => {
    it('toque duplo em Aprovar chama a API uma vez', () => {
      const { component, participanteServiceMock } = configurarTestBed();
      participanteServiceMock.aprovarParticipante.mockReturnValue(new Subject());

      component.aprovarParticipante(11);
      component.aprovarParticipante(11);

      expect(participanteServiceMock.aprovarParticipante).toHaveBeenCalledTimes(1);
      expect(component.enviando().has(11)).toBe(true);
    });

    it('toque duplo em Desbanir chama a API uma vez e o item fica desabilitado', () => {
      const { component, participanteServiceMock } = configurarTestBed();
      participanteServiceMock.desbanirParticipante.mockReturnValue(new Subject());

      component.desbanirParticipante(12);
      component.desbanirParticipante(12);

      expect(participanteServiceMock.desbanirParticipante).toHaveBeenCalledTimes(1);
      expect(component.acoesDe(participanteBanido)[0].disabled).toBe(true);
    });
  });

  describe('excluir jogo', () => {
    it('diz o que se perde', () => {
      const { component, confirmationServiceMock } = configurarTestBed();

      component.confirmarExclusao();

      const mensagem = confirmationServiceMock.confirm.mock.calls[0][0].message;
      expect(mensagem).toContain('Os jogadores perdem o acesso');
      expect(mensagem).toContain('fichas, NPCs e configurações');
      expect(mensagem).toContain('Não dá para desfazer');
    });
  });

  describe('atalho para os NPCs', () => {
    it('usa este jogo e abre a tela de NPCs', () => {
      const { component, currentGameServiceMock, routerMock } = configurarTestBed();

      component.abrirNpcs();

      expect(currentGameServiceMock.selectGame).toHaveBeenCalledWith(1);
      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/npcs']);
    });
  });

  describe('aba na URL', () => {
    it('?aba=fichas abre a aba Fichas', () => {
      const { component, fixture } = configurarTestBed(todosParticipantes, 'fichas');

      fixture.detectChanges();

      expect(component.aba()).toBe('fichas');
    });

    it('sem parâmetro abre em Participantes', () => {
      const { component, fixture } = configurarTestBed();

      fixture.detectChanges();

      expect(component.aba()).toBe('participantes');
    });
  });

  describe('duplicar jogo', () => {
    const falha = (status: number, message?: string) =>
      throwError(() => new HttpErrorResponse({ status, error: message ? { message } : null }));

    function abrir() {
      const ctx = configurarTestBed();
      const item = ctx.component.acoesDoJogo().find(a => a.label === 'Duplicar jogo')!;
      item.command!({});
      return ctx;
    }

    it('sugere o nome e envia o que foi escrito', () => {
      const { component, jogoFacadeMock } = abrir();
      expect(component.copiaAberta()).toBe(true);
      expect(component.nomeDaCopia()).toBe('Campanha Épica (cópia)');

      component.nomeDaCopia.set('  Mesa de sábado  ');
      component.duplicar();

      expect(jogoFacadeMock.duplicarJogo).toHaveBeenCalledWith(1, { novoNome: 'Mesa de sábado' });
    });

    describe('Esc na janela', () => {
      // As abas medem a si mesmas; o jsdom não tem o observador
      beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
      afterEach(() => vi.unstubAllGlobals());

      async function abrirNaTela() {
        const ctx = configurarTestBed(todosParticipantes, null, 'MESTRE', true);
        ctx.component.acoesDoJogo().find(a => a.label === 'Duplicar jogo')!.command!({});
        ctx.fixture.detectChanges();
        await ctx.fixture.whenStable();
        // O p-confirmDialog tem um p-dialog por dentro: escolhe pelo título
        const janela = ctx.fixture.debugElement.queryAll(By.directive(Dialog))
          .map(d => d.componentInstance as Dialog).find(d => d.header === 'Duplicar jogo')!;
        const esc = () => {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
          ctx.fixture.detectChanges();
        };
        return { ...ctx, janela, esc };
      }

      it('parada, fecha', async () => {
        const { component, esc } = await abrirNaTela();

        esc();

        expect(component.copiaAberta()).toBe(false);
      });

      it('com a cópia a caminho, continua aberta', async () => {
        const { component, fixture, jogoFacadeMock, janela, esc } = await abrirNaTela();
        jogoFacadeMock.duplicarJogo.mockReturnValue(new Subject());
        component.duplicar();
        fixture.detectChanges();

        esc();

        expect(component.copiaAberta()).toBe(true);
        expect(janela.visible).toBe(true);
      });
    });

    it('um POST só com toque duplo', () => {
      const { component, jogoFacadeMock } = abrir();
      jogoFacadeMock.duplicarJogo.mockReturnValue(new Subject());

      component.duplicar();
      component.duplicar();

      expect(jogoFacadeMock.duplicarJogo).toHaveBeenCalledTimes(1);
      expect(component.copiando()).toBe(true);
    });

    it('fecha o diálogo e só depois abre o jogo novo', () => {
      const { component, routerMock } = abrir();
      component.duplicar();

      expect(component.copiaAberta()).toBe(false);
      // navegar com o diálogo ainda fechando: o "voltar" dele cancela a ida
      expect(routerMock.navigate).not.toHaveBeenCalled();
      component.aoFecharCopia();
      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/jogos', 2]);
    });

    it('mostra no diálogo a mensagem do servidor e deixa o nome', () => {
      const { component, jogoFacadeMock, routerMock } = abrir();
      jogoFacadeMock.duplicarJogo.mockReturnValue(falha(409, 'Já existe um jogo com esse nome.'));
      component.duplicar();

      expect(component.erroDaCopia()).toBe('Já existe um jogo com esse nome.');
      expect(component.copiaAberta()).toBe(true);
      expect(component.copiaIncerta()).toBe(false);
      expect(component.copiando()).toBe(false);
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it.each([0, 502, 504])('sem resposta (%i), avisa que o jogo pode ter sido criado e não repete', (status) => {
      const { component, jogoFacadeMock, routerMock } = abrir();
      jogoFacadeMock.duplicarJogo.mockReturnValue(falha(status));
      component.duplicar();
      component.duplicar();

      expect(jogoFacadeMock.duplicarJogo).toHaveBeenCalledTimes(1);
      expect(component.copiaIncerta()).toBe(true);
      expect(component.erroDaCopia()).toContain('pode ter sido criado');

      component.irParaMeusJogos();
      component.aoFecharCopia();
      expect(jogoFacadeMock.recarregar).toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/jogos']);
    });

    it('participante aparece com a foto', () => {
      vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
      const { fixture } = configurarTestBed(
        [{ ...participanteAprovado, fotoUrl: '/api/v1/usuarios/42/foto/arquivo?v=1' }], null, 'MESTRE', true,
      );
      fixture.detectChanges();

      const img = (fixture.nativeElement as HTMLElement).querySelector('app-foto-usuario img');
      expect(img?.getAttribute('src')).toBe('/api/v1/usuarios/42/foto/arquivo?v=1');
      vi.unstubAllGlobals();
    });

    it('troca de jogo no endereço recarrega a tela', () => {
      const { component, fixture, parametros, participanteServiceMock } = configurarTestBed();
      fixture.detectChanges();

      parametros.next(convertToParamMap({ id: '2' }));

      expect(component.jogoId()).toBe(2);
      expect(participanteServiceMock.loadParticipantes).toHaveBeenLastCalledWith(2);
    });
  });
});

describe('JogoDetailComponent: no monitor largo', () => {
  // As abas do PrimeNG medem a própria largura, e o jsdom não tem o observador
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  async function montar(largo: ReturnType<typeof signal<boolean>>, aba: string | null = null) {
    TestBed.overrideProvider(TelaCelular, {
      useValue: { celular: signal(false), deitado: signal(false), larga: signal(true), duasListas: largo },
    });
    const ctx = configurarTestBed(todosParticipantes, aba, 'MESTRE', true);
    const atualizar = async () => {
      ctx.fixture.detectChanges();
      await ctx.fixture.whenStable();
    };
    await atualizar();
    const raiz = ctx.fixture.nativeElement as HTMLElement;
    const titulos = () => [...raiz.querySelectorAll('h2')].map((h) => h.textContent!.trim());
    return { ...ctx, atualizar, raiz, titulos };
  }

  it.each([null, 'fichas'])('com ?aba=%s mostra as duas listas e nenhuma aba', async (aba) => {
    const t = await montar(signal(true), aba);
    expect(t.titulos()).toEqual(['Pedidos', 'Participantes', 'Fichas']);
    expect(t.raiz.querySelector('p-tabs')).toBeNull();
    const listas = [...t.raiz.querySelectorAll<HTMLElement>('section.col-6')];
    expect(listas.map((l) => l.style.maxWidth)).toEqual(['40rem', '40rem']);
    // Em 1920 o conjunto começa onde o título começa (FE-97)
    expect(t.raiz.querySelector('.mx-auto:has(section.col-6), .justify-content-center:has(> section.col-6)')).toBeNull();
    expect(t.raiz.textContent).toContain('Jogador Alpha');
    expect(t.raiz.textContent).toContain('Ver NPCs deste jogo');
  });

  it('mudar a largura troca o desenho sem refazer as buscas', async () => {
    const largo = signal(false);
    const t = await montar(largo);
    expect(t.raiz.querySelector('p-tabs')).not.toBeNull();
    t.jogoFacadeMock.loadJogos.mockClear();
    t.participanteServiceMock.loadParticipantes.mockClear();

    largo.set(true);
    await t.atualizar();

    expect(t.raiz.querySelector('p-tabs')).toBeNull();
    expect(t.jogoFacadeMock.loadJogos).not.toHaveBeenCalled();
    expect(t.participanteServiceMock.loadParticipantes).not.toHaveBeenCalled();
  });
});

describe('JogoDetailComponent — gaveta do bônus (FE-171)', () => {
  // As abas medem a própria largura; o jsdom não tem o observador
  beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => TestBed.resetTestingModule());

  it.each([true, false])('recebe se é Mestre do jogo: %s', (mestre) => {
    const ligaNaConfiguracao = vi.fn(() => mestre);
    const ctx = configurarTestBed(todosParticipantes, null, 'MESTRE', true);
    Object.assign(TestBed.inject(FichaBusinessService), { ligaNaConfiguracao });
    Object.assign(ctx.partesMock, { dadoDosTestes: () => 20, ligada: () => true });
    // A primeira detecção lê o jogo e limpa os bônus: a gaveta abre depois dela
    ctx.fixture.detectChanges();
    ctx.component['bonus'].abrirConta(1, { id: 1, nome: 'Aria' }, { tipo: 'BONUS', nome: 'Bloqueio', total: 5, origens: [] });
    ctx.fixture.detectChanges();

    const gaveta = ctx.fixture.debugElement.query(By.directive(GavetaDaContaComponent)).componentInstance as GavetaDaContaComponent;
    expect(gaveta.comLigacao()).toBe(mestre);
    expect(ligaNaConfiguracao).toHaveBeenCalledWith(1);
  });
});

describe('JogoDetailComponent — convite e menu do jogo (FE-226)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => TestBed.resetTestingModule());

  function montar(entradaComAprovacao: boolean | undefined) {
    const ctx = configurarTestBed([], null, 'MESTRE', true);
    ctx.partesMock.ler.mockReturnValue(of({ entradaComAprovacao }));
    Object.assign(ctx.partesMock, { dadoDosTestes: () => 20, ligada: () => true });
    ctx.fixture.detectChanges();
    return (ctx.fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
  }

  it('com aprovação manda pedir para entrar e aprovar', () => {
    const texto = montar(true);
    expect(texto).toContain('tocarem em "Pedir para entrar"');
    expect(texto).toContain('Aprove os pedidos aqui.');
  });

  it('sem aprovação cita o botão que o jogador vê', () => {
    const texto = montar(false);
    expect(texto).toContain('tocarem em "Entrar no jogo"');
    expect(texto).not.toContain('Pedir para entrar');
    expect(texto).not.toContain('Aprove os pedidos');
  });

  it('o menu "Mais" tem as mesmas ações de Meus jogos, na mesma ordem', () => {
    const { component } = configurarTestBed();
    expect(component.acoesDoJogo().filter((a) => a.label && a.label !== 'Usar como atual').map((a) => a.label))
      .toEqual(['Editar', 'Duplicar jogo', 'Exportar configurações', 'Importar configurações', 'Excluir']);
  });

  it('vindo de Meus jogos com ?duplicar=1 já abre a cópia', async () => {
    const { component } = configurarTestBed(todosParticipantes, '1');
    component.ngOnInit();
    await Promise.resolve();
    await Promise.resolve();
    expect(component.copiaAberta()).toBe(true);
    expect(component.nomeDaCopia()).toBe('Campanha Épica (cópia)');
  });
});
