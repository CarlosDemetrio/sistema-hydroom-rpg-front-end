/**
 * HeaderComponent (layout) — um seletor de contexto só, em todos os tamanhos de tela.
 */

import { ComponentFixture, DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { Router, Routes, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { HeaderComponent } from './header.component';
import { AdminApiService } from '@core/services/api/admin-api.service';
import { IaApiService } from '@core/services/api/ia-api.service';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { ContextService, ContextOption } from '@core/services/context.service';
import { GuiaService } from '@shared/ajuda/guia.service';
import { JogoResumo } from '@core/models/jogo.model';

// ================================================================
// Helpers
// ================================================================

function createMockAuthService(userOverride: UserInfo | null = null) {
  const currentUserSignal = signal<UserInfo | null>(userOverride);
  return {
    currentUser: currentUserSignal.asReadonly(),
    isAuthenticated: signal(userOverride !== null).asReadonly(),
    isMestre: signal(userOverride?.role === 'MESTRE' || userOverride?.tipoUsuario === 'ADMIN').asReadonly(),
    isJogador: signal(userOverride?.role === 'JOGADOR' && userOverride?.tipoUsuario !== 'ADMIN').asReadonly(),
    login: vi.fn(),
    logout: vi.fn().mockReturnValue({ subscribe: vi.fn() }),
  };
}

function createMockContextService(
  options: ContextOption[] = [],
  activeKey: string | null = null
) {
  const opts = options;
  const active = activeKey ? opts.find(o => o.key === activeKey) ?? opts[0] ?? null : opts[0] ?? null;
  return {
    contextOptions: signal(opts).asReadonly(),
    activeContext: signal<ContextOption | null>(active).asReadonly(),
    activeRole: signal(active?.type ?? null).asReadonly(),
    ehMestreAtivo: signal(active?.type === 'MESTRE' || active?.type === 'ADMIN').asReadonly(),
    hasMultipleContexts: signal(opts.length > 1).asReadonly(),
    isAdminMode: signal(active?.type === 'ADMIN').asReadonly(),
    isAdminInAlternateContext: signal(
      !!active && active.type !== 'ADMIN' && opts.some(o => o.type === 'ADMIN')
    ).asReadonly(),
    isSimulatingJogador: signal(false).asReadonly(),
    switchContext: vi.fn(),
    selecionar: vi.fn(),
  };
}

const mestreMock: UserInfo = {
  nome: 'Carlos Mestre',
  email: 'mestre@example.com',
  role: 'MESTRE',
};

const jogadorMock: UserInfo = {
  nome: 'Ana Jogadora',
  email: 'jogadora@example.com',
  role: 'JOGADOR',
};

const adminMock: UserInfo = {
  nome: 'Admin User',
  email: 'admin@example.com',
  tipoUsuario: 'ADMIN',
};

const ctxMestreOpt: ContextOption = {
  key: '1-MESTRE',
  type: 'MESTRE',
  jogoId: 1,
  label: 'Campanha dos Heróis',
  tagLabel: 'Mestre',
  tagSeverity: 'secondary',
  tagIcon: 'pi pi-crown',
};

function createMockCurrentGameService(
  currentGame: JogoResumo | null = null,
  availableGames: JogoResumo[] = []
) {
  return {
    currentGame: signal(currentGame).asReadonly(),
    currentGameId: signal(currentGame?.id ?? null).asReadonly(),
    availableGames: signal(availableGames).asReadonly(),
    hasCurrentGame: signal(currentGame !== null).asReadonly(),
    selectGame: vi.fn(),
    clearGame: vi.fn(),
    reconcileSelection: vi.fn(),
  };
}

function createMockJogoBusinessService() {
  return {
    loadJogos: vi.fn().mockReturnValue(of([])),
    jogos: signal<JogoResumo[]>([]).asReadonly(),
  };
}

const ctxJogadorOpt: ContextOption = {
  key: '2-JOGADOR',
  type: 'JOGADOR',
  jogoId: 2,
  label: 'Outra Mesa',
  tagLabel: 'Jogador',
  tagSeverity: 'secondary',
  tagIcon: 'pi pi-user',
};

describe('HeaderComponent', () => {
  // O jsdom não tem matchMedia, que o PrimeNG consulta ao abrir a lista.
  beforeAll(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterAll(() => vi.unstubAllGlobals());

  async function abrir(user: UserInfo | null, opcoes: ContextOption[] = [], ativo: string | null = null, rotas: Routes = [], aguardando = 0, deferBlockBehavior = DeferBlockBehavior.Playthrough, iaLigada = false) {
    const admin = { totalPendentes: signal(aguardando), atualizarPendentes: vi.fn() };
    const ia = { ligada: signal(iaLigada), atualizarEstado: vi.fn() };
    const contexto = createMockContextService(opcoes, ativo);
    if (!ativo) contexto.activeContext = signal<ContextOption | null>(null).asReadonly();
    const jogos = createMockJogoBusinessService();
    const jogoAtual = createMockCurrentGameService();
    const resultado = await render(HeaderComponent, {
      deferBlockBehavior,
      providers: [
        provideRouter(rotas),
        { provide: AuthService, useValue: createMockAuthService(user) },
        { provide: CurrentGameService, useValue: jogoAtual },
        { provide: JogoBusinessService, useValue: jogos },
        { provide: ContextService, useValue: contexto },
        { provide: AdminApiService, useValue: admin },
        { provide: IaApiService, useValue: ia },
        MessageService,
      ],
    });
    await resultado.fixture.whenStable();
    resultado.fixture.detectChanges();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { ...resultado, contexto, jogos, jogoAtual, navegar, admin, ia };
  }

  const seletor = () => document.querySelector<HTMLElement>('p-select')!;
  const abrirSeletor = async (fixture: ComponentFixture<unknown>) => {
    fireEvent.click(seletor());
    fixture.detectChanges();
    await fixture.whenStable();
  };

  it.each([
    ['ligado e Mestre de um jogo', true, [ctxMestreOpt], true],
    ['desligado', false, [ctxMestreOpt], false],
    ['ligado e só Jogador', true, [ctxJogadorOpt], false],
  ])('"IAs conectadas" no menu da conta: %s', async (_, ligada, opcoes, aparece) => {
    const { fixture, ia, navegar } = await abrir(mestreMock, opcoes, null, [], 0, DeferBlockBehavior.Playthrough, ligada);

    fireEvent.click(screen.getByRole('button', { name: 'Menu do usuário' }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(ia.atualizarEstado).toHaveBeenCalledTimes(opcoes[0].type === 'MESTRE' ? 1 : 0);
    expect(!!screen.queryByText('IAs conectadas')).toBe(aparece);
    if (aparece) {
      fireEvent.click(screen.getByText('IAs conectadas'));
      expect(navegar).toHaveBeenCalledWith(['/ia/conectadas']);
    }
  });

  it('carrega os jogos de qualquer pessoa conectada, inclusive o Jogador', async () => {
    const { jogos, jogoAtual } = await abrir(jogadorMock);

    expect(jogos.loadJogos).toHaveBeenCalledOnce();
    expect(jogoAtual.reconcileSelection).toHaveBeenCalled();
  });

  it.each([[2, 'Painel Admin (2 aguardando)'], [0, 'Painel Admin']])(
    'administrador com %s contas pendentes vê "%s" no menu', async (total, rotulo) => {
      const { fixture, admin } = await abrir(adminMock, [], null, [], total);

      fireEvent.click(screen.getByRole('button', { name: total ? `Menu do usuário (${total} aguardando)` : 'Menu do usuário' }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.querySelector('.p-badge-warn')?.textContent?.trim()).toBe(total ? String(total) : undefined);
      expect(admin.atualizarPendentes).toHaveBeenCalled();
      expect(screen.getByText(rotulo)).toBeTruthy();
    });

  it('não carrega jogos sem sessão', async () => {
    const { jogos } = await abrir(null);

    expect(jogos.loadJogos).not.toHaveBeenCalled();
    expect(seletor()).toBeNull();
  });

  async function pedirAparencia(fixture: ComponentFixture<unknown>) {
    fireEvent.click(screen.getByRole('button', { name: 'Menu do usuário' }));
    fixture.detectChanges();
    await fixture.whenStable();
    fireEvent.click(screen.getByText('Aparência'));
    fixture.detectChanges();
  }

  it('"Aparência" abre a gaveta, que vem num pedaço à parte', async () => {
    const { fixture } = await abrir(mestreMock);
    expect(await fixture.getDeferBlocks()).toHaveLength(1);

    await pedirAparencia(fixture);

    await vi.waitFor(() => expect(screen.getByText('Escama')).toBeTruthy());
  });

  it.each([
    [DeferBlockState.Loading, 'Abrindo Aparência'],
    [DeferBlockState.Error, 'Não deu para abrir Aparência. Recarregue a página.'],
  ])('enquanto a gaveta não vem (%s), o toque tem resposta', async (estado, texto) => {
    const { fixture } = await abrir(mestreMock, [], null, [], 0, DeferBlockBehavior.Manual);
    await pedirAparencia(fixture);

    await (await fixture.getDeferBlocks())[0].render(estado);

    expect(screen.getByRole('status').textContent).toContain(texto);
  });

  it('mostra o nome do jogo e o papel uma vez só', async () => {
    await abrir(mestreMock, [ctxMestreOpt], '1-MESTRE');

    expect(screen.getAllByText('Campanha dos Heróis')).toHaveLength(1);
    expect(screen.getAllByText('Mestre')).toHaveLength(1);
    expect(screen.queryByText(/Jogo atual/i)).toBeNull();
  });

  it('o seletor não some em nenhuma largura', async () => {
    await abrir(jogadorMock, [ctxJogadorOpt], '2-JOGADOR');

    for (let e: HTMLElement | null = seletor(); e; e = e.parentElement) {
      expect(e.classList.contains('hidden')).toBe(false);
    }
  });

  it('trocar o contexto usa o ContextService', async () => {
    const { contexto, fixture } = await abrir(mestreMock, [ctxMestreOpt, ctxJogadorOpt], '1-MESTRE');

    await abrirSeletor(fixture);
    fireEvent.click(screen.getByText('Outra Mesa'));

    expect(contexto.switchContext).toHaveBeenCalledExactlyOnceWith('2-JOGADOR');
  });

  describe('(FE-95) trocar de jogo mantém a tela', () => {
    @Component({ template: '' })
    class Tela {}

    /** Abre em `url` com o jogo 1 como Mestre e escolhe "Outra Mesa" (jogo 2) no seletor. */
    async function trocarEm(url: string, papel: 'MESTRE' | 'JOGADOR' = 'MESTRE', nome = 'Outra Mesa') {
      const outro = { ...ctxJogadorOpt, key: `2-${papel}`, type: papel };
      const { contexto, fixture, navegar } = await abrir(
        mestreMock, [ctxMestreOpt, outro], '1-MESTRE', [{ path: '**', component: Tela }]);
      navegar.mockRestore();
      const router = TestBed.inject(Router);
      await router.navigateByUrl(url);
      const ir = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const irPara = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      await abrirSeletor(fixture);
      fireEvent.click(screen.getAllByText(nome).at(-1)!);

      return {
        outro,
        trocou: vi.mocked(contexto.switchContext).mock.calls,
        selecionou: vi.mocked(contexto.selecionar).mock.calls,
        ir: ir.mock.calls,
        irPara: irPara.mock.calls,
      };
    }

    const comEsemAba = (urls: string[]) => urls.flatMap(u => [u, `${u}?aba=fichas`]);

    it.each(comEsemAba(['/mestre/config/niveis']))('em %s, só seleciona o jogo', async (url) => {
      const r = await trocarEm(url);

      expect(r.selecionou).toEqual([[r.outro]]);
      expect([r.trocou, r.ir, r.irPara]).toEqual([[], [], []]);
    });

    it.each([...comEsemAba(['/mestre/jogos/1', '/mestre/jogos/1/edit']), '/mestre/jogos/1#topo'])(
      'em %s, vai para o mesmo detalhe no outro jogo', async (url) => {
        const r = await trocarEm(url);

        expect(r.ir).toEqual([[['/mestre/jogos', 2]]]);
        expect([r.trocou, r.selecionou, r.irPara]).toEqual([[], [], []]);
      });

    it.each(comEsemAba(['/mestre/dashboard', '/mestre/npcs', '/mestre/prospeccao-pendentes']))(
      'em %s, seleciona o jogo e fica na tela', async (url) => {
        const r = await trocarEm(url);

        expect(r.selecionou).toEqual([[r.outro]]);
        expect(r.irPara.map(c => String(c[0]))).toEqual([url]);
        expect([r.trocou, r.ir]).toEqual([[], []]);
      });

    it.each(comEsemAba([
      '/mestre/mural', '/mestre/fichas/7', '/mestre/fichas/7/edit', '/mestre/fichas/criar',
      '/mestre/jogos', '/mestre/jogos/novo', '/jogador/fichas',
    ]))('em %s, segue indo para o painel', async (url) => {
      const r = await trocarEm(url);

      expect(r.trocou).toEqual([['2-MESTRE']]);
      expect([r.selecionou, r.ir, r.irPara]).toEqual([[], [], []]);
    });

    it.each(['/mestre/config/niveis', '/mestre/jogos/1', '/mestre/npcs'])(
      'em %s, o papel de Jogador vai para a tela dele', async (url) => {
        const r = await trocarEm(url, 'JOGADOR');

        expect(r.trocou).toEqual([['2-JOGADOR']]);
        expect([r.selecionou, r.ir, r.irPara]).toEqual([[], [], []]);
      });

    it('escolher o mesmo jogo não navega', async () => {
      const r = await trocarEm('/mestre/jogos/1/edit', 'MESTRE', 'Campanha dos Heróis');

      expect([r.trocou, r.selecionou, r.ir, r.irPara]).toEqual([[], [], [], []]);
    });
  });

  it.each([
    ['Mestre', mestreMock, true],
    ['Admin', adminMock, true],
    ['Jogador', jogadorMock, false],
  ] as const)('%s: rodapé do seletor com "Encontrar jogo" e, se puder, "Criar jogo"', async (_p, user, cria) => {
    const { navegar, fixture } = await abrir(user);

    await abrirSeletor(fixture);
    expect(screen.queryByRole('button', { name: 'Criar jogo', hidden: true }) !== null).toBe(cria);
    fireEvent.click(screen.getByRole('button', { name: 'Encontrar jogo', hidden: true }));

    expect(navegar).toHaveBeenCalledWith(['/jogador/jogos']);
  });

  it('sem jogo escolhido, convida a escolher', async () => {
    await abrir(mestreMock, [ctxMestreOpt, ctxJogadorOpt]);

    expect(screen.getByText('Escolha o jogo')).toBeTruthy();
  });

  describe('selo ADM: a foto fica limpa', () => {
    const ctxAdminOpt: ContextOption = { ...ctxMestreOpt, key: 'ADMIN', type: 'ADMIN', jogoId: undefined, label: 'Administração', tagLabel: 'Admin' };
    const botao = () => screen.getByRole('button', { name: /^Menu do usuário/ });
    const abrirMenu = async (fixture: ComponentFixture<unknown>) => {
      fireEvent.click(botao());
      fixture.detectChanges();
      await fixture.whenStable();
    };

    it('admin dentro de um jogo: "ADM" ao lado do nome no computador e, no celular, só no menu', async () => {
      const { fixture } = await abrir(adminMock, [ctxMestreOpt, ctxAdminOpt], ctxMestreOpt.key, [], 3);

      expect(botao().querySelector('app-foto-usuario')!.parentElement!.textContent).not.toContain('ADM');
      const aoLado = [...botao().querySelectorAll('span')].find(e => e.textContent?.trim() === 'ADM')!;
      expect([...aoLado.classList]).toEqual(expect.arrayContaining(['hidden', 'lg:inline']));
      // O selo de contas pendentes continua junto da foto
      expect(botao().querySelector('.p-badge-warn')?.textContent?.trim()).toBe('3');

      await abrirMenu(fixture);
      const noMenu = document.querySelector('.menu-usuario .selo-adm')!;
      expect(noMenu.textContent?.trim()).toBe('ADM');
      expect([...noMenu.classList]).toContain('lg:hidden');
    });

    it('fora de um jogo, nenhum "ADM"', async () => {
      const { fixture } = await abrir(adminMock, [ctxAdminOpt], ctxAdminOpt.key);

      await abrirMenu(fixture);

      expect(botao().textContent).not.toContain('ADM');
      expect(document.querySelector('.menu-usuario .selo-adm')).toBeNull();
    });
  });

  describe('"Primeiros passos"', () => {
    @Component({ template: '' })
    class TelaVazia {}
    const rotas = ['npcs', 'dashboard', 'jogador/jogos', 'mestre/jogos'].map(path => ({ path, component: TelaVazia }));
    const guiaNaTela = () => document.querySelector('.p-dialog .guia-passo');

    async function abrirGuiaEm(url: string, user = mestreMock, opcao = ctxMestreOpt) {
      const { navegar, fixture } = await abrir(user, [opcao], opcao.key, rotas);
      navegar.mockRestore();
      const router = TestBed.inject(Router);
      await router.navigateByUrl(url);
      fireEvent.click(screen.getByRole('button', { name: 'Menu do usuário' }));
      fixture.detectChanges();
      await fixture.whenStable();
      const itens = Array.from(document.querySelectorAll('.menu-usuario .p-menu-item-label')).map(e => e.textContent?.trim());
      fireEvent.click(screen.getByText('Primeiros passos'));
      fixture.detectChanges();
      await fixture.whenStable();
      return { router, fixture, itens, guia: TestBed.inject(GuiaService) };
    }

    it.each([
      ['mestre', mestreMock, ctxMestreOpt],
      // O papel é o do jogo atual, e não o do cadastro.
      ['jogador', mestreMock, ctxJogadorOpt],
    ] as const)('fica antes de "Sair" e abre o guia de %s', async (papel, user, opcao) => {
      const { itens, guia } = await abrirGuiaEm('/npcs', user, opcao);

      expect(itens.slice(-2)).toEqual(['Primeiros passos', 'Sair']);
      expect(guia.papel()).toBe(papel);
      expect(guiaNaTela()).toBeTruthy();
    });

    it('fechar deixa a pessoa na tela em que estava', async () => {
      const { router, fixture, guia } = await abrirGuiaEm('/npcs?aba=2');

      fireEvent.click(screen.getByRole('button', { name: 'Fechar o guia' }));
      await fixture.whenStable();

      expect(guia.visivel()).toBe(false);
      expect(router.url).toBe('/npcs?aba=2');
      await vi.waitFor(() => expect(guiaNaTela()).toBeNull());
    });

    it('"Ir" abre o passo e fecha o guia', async () => {
      const { router, guia } = await abrirGuiaEm('/npcs');

      fireEvent.click(screen.getByRole('button', { name: 'Ir: Convide os jogadores' }));

      await vi.waitFor(() => expect(router.url).toBe('/mestre/jogos'));
      expect(guia.visivel()).toBe(false);
    });

    it('voltar do navegador com o guia aberto também o fecha', async () => {
      const { router, guia } = await abrirGuiaEm('/npcs');

      await router.navigateByUrl('/dashboard');

      expect(guia.visivel()).toBe(false);
    });

    it('na home o diálogo é o dela: o cabeçalho não mostra um segundo', async () => {
      const { guia } = await abrirGuiaEm('/dashboard');

      expect(guia.visivel()).toBe(true);
      expect(guiaNaTela()).toBeNull();
    });
  });

  describe('(FE-125) etiqueta do papel no celular', () => {
    const mesa = (jogoId: number, type: 'MESTRE' | 'JOGADOR'): ContextOption => ({
      ...ctxMestreOpt, key: `${jogoId}-${type}`, jogoId, type, label: 'Mesa de Domingo',
      tagLabel: type === 'MESTRE' ? 'Mestre' : 'Jogador',
    });
    const admin: ContextOption = { key: 'admin', type: 'ADMIN', label: 'Administrador', tagLabel: 'ADMIN', tagSeverity: 'secondary', tagIcon: 'pi pi-shield' };

    it.each([
      ['um papel', [mesa(1, 'MESTRE')], false],
      ['dois papéis no mesmo jogo', [mesa(1, 'MESTRE'), mesa(1, 'JOGADOR')], true],
      ['dois jogos com papéis diferentes', [mesa(1, 'MESTRE'), mesa(2, 'JOGADOR')], false],
      ['administrador', [admin, mesa(1, 'MESTRE')], false],
    ])('%s', async (_, opcoes, aparece) => {
      const { fixture } = await abrir(mestreMock, opcoes, opcoes[0].key);
      fixture.detectChanges();
      const etiqueta = seletor().querySelector<HTMLElement>('.papel-escolhido')!;
      // No computador a etiqueta está sempre; no celular fica só para o leitor de tela
      expect(etiqueta.classList.contains('p-tag')).toBe(true);
      expect(etiqueta.textContent).toContain(opcoes[0].tagLabel);
      expect(etiqueta.classList.contains('so-no-computador')).toBe(!aparece);
    });
  });
});
