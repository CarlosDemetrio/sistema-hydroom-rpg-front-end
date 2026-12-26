/**
 * AdminUsuariosComponent — Spec
 *
 * Usa overrideTemplate para isolar o componente de PrimeNG Table e dialogs (JIT),
 * focando no comportamento do componente: carregamento, filtros, dialog e botão desabilitado.
 */
import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { signal } from '@angular/core';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { Subject, of, throwError } from 'rxjs';

import { NO_ERRORS_SCHEMA } from '@angular/core';
import { paginador } from '@shared/paginacao/paginador.testing';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { AdminUsuariosComponent } from './admin-usuarios.component';
import { AdminApiService, UsuarioAdmin, PageResponse } from '@core/services/api/admin-api.service';
import { AuthService } from '@services/auth.service';
import { ConfirmationService, MessageService } from 'primeng/api';

// ============================================================
// Stubs de dados
// ============================================================

const usuarioAdminStub: UsuarioAdmin = {
  id: 1,
  nome: 'Carlos Admin',
  email: 'carlos@test.com',
  tipoUsuario: 'ADMIN',
  role: 'MESTRE',
  status: 'ATIVO',
  criadoEm: '2024-01-15T10:00:00',
};

const usuarioNormalStub: UsuarioAdmin = {
  id: 2,
  nome: 'Ana Jogadora',
  email: 'ana@test.com',
  tipoUsuario: 'USUARIO',
  role: 'JOGADOR',
  status: 'ATIVO',
  criadoEm: '2024-03-01T08:00:00',
};

const usuarioBanidoStub: UsuarioAdmin = {
  id: 3,
  nome: 'Pedro Banido',
  email: 'pedro@test.com',
  tipoUsuario: 'USUARIO',
  role: 'JOGADOR',
  status: 'BANIDO',
  criadoEm: '2024-02-10T09:00:00',
};

const pageStub: PageResponse<UsuarioAdmin> = {
  content: [usuarioAdminStub, usuarioNormalStub],
  totalElements: 2,
  totalPages: 1,
  number: 0,
  size: 20,
};

// ============================================================
// Template stub — isola PrimeNG p-table, p-dialog, p-confirmDialog
// ============================================================

const TEMPLATE_STUB = `
  <div>
    <h1>Usuários</h1>

    <input
      data-testid="filtro-busca"
      type="text"
      [(ngModel)]="searchValue"
      (ngModelChange)="onSearchChange($event)"
    />

    <select data-testid="filtro-tipo" [(ngModel)]="tipoFiltro" (ngModelChange)="onFiltroChange()">
      <option value="TODOS">Todos</option>
      <option value="USUARIO">Usuário</option>
      <option value="ADMIN">Admin</option>
    </select>

    @if (loading()) {
      <div data-testid="loading-state">Carregando...</div>
    }

    @for (usuario of usuarios(); track usuario.id) {
      <div data-testid="usuario-row" [attr.data-id]="usuario.id">
        <span data-testid="usuario-nome">{{ usuario.nome }}</span>
        <span data-testid="usuario-email">{{ usuario.email }}</span>
        <span data-testid="usuario-tipo">{{ usuario.tipoUsuario }}</span>
        <span data-testid="usuario-status">{{ usuario.status }}</span>

        <button
          data-testid="btn-alterar-tipo"
          [disabled]="isCurrentUser(usuario.id)"
          (click)="abrirDialogAlterarTipo(usuario)"
        >
          Alterar tipo
        </button>

        @if (usuario.status === 'ATIVO') {
          <button
            data-testid="btn-banir"
            [disabled]="isCurrentUser(usuario.id)"
            (click)="confirmarBanir(usuario)"
          >
            Banir
          </button>
        } @else {
          <button
            data-testid="btn-desbanir"
            [disabled]="isCurrentUser(usuario.id)"
            (click)="confirmarDesbanir(usuario)"
          >
            Desbanir
          </button>
        }
      </div>
    }

    @if (!loading() && usuarios().length === 0) {
      <div data-testid="empty-state">Nenhum usuário encontrado</div>
    }

    @if (dialogVisible) {
      <div data-testid="dialog-alterar-tipo">
        <h2>{{ dialogTitulo() }}</h2>

        @if (novoTipoSelecionado === 'ADMIN') {
          <div data-testid="aviso-admin">Atenção: este usuário terá acesso irrestrito</div>
        }

        @if (novoTipoSelecionado === 'USUARIO') {
          <div data-testid="selector-role">Selector de role</div>
        }

        <button data-testid="btn-confirmar-tipo" (click)="confirmarAlterarTipo()">Confirmar</button>
        <button data-testid="btn-cancelar-tipo" (click)="fecharDialog()">Cancelar</button>
      </div>
    }
  </div>
`;

// ============================================================
// Helpers de mock
// ============================================================

function criarAdminApiMock(pageContent: PageResponse<UsuarioAdmin> = pageStub) {
  return {
    listar: vi.fn().mockReturnValue(of(pageContent)),
    listarPendentes: vi.fn().mockReturnValue(of({ ...pageStub, content: [], totalElements: 0 })),
    atualizarPendentes: vi.fn(),
    alterarTipoUsuario: vi.fn().mockReturnValue(of(usuarioAdminStub)),
    alterarStatus: vi.fn().mockReturnValue(of({ ...usuarioNormalStub, status: 'BANIDO' })),
  };
}

function criarAuthServiceMock(userId: string = '99') {
  const userSignal = signal({ id: userId, name: 'Admin Test', email: 'admin@test.com', tipoUsuario: 'ADMIN' as const });
  return { currentUser: userSignal.asReadonly() };
}

// ============================================================
// Testes
// ============================================================

describe('AdminUsuariosComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.clearAllMocks();
  });

  async function renderComponente(
    adminApiOverride?: Partial<ReturnType<typeof criarAdminApiMock>>,
    userId = '99',
  ) {
    const adminApiMock = { ...criarAdminApiMock(), ...adminApiOverride };
    const authMock = criarAuthServiceMock(userId);
    const confirmationMock = { confirm: vi.fn() };
    const messageMock = { add: vi.fn() };

    const { fixture } = await render(AdminUsuariosComponent, {
      providers: [
        { provide: AdminApiService, useValue: adminApiMock },
        { provide: AuthService, useValue: authMock },
        // ConfirmationService e MessageService são declarados em providers do componente —
        // usamos overrideComponent para substituir os providers internos do componente
      ],
      configureTestBed: (tb) => {
        tb.overrideTemplate(AdminUsuariosComponent, TEMPLATE_STUB);
        tb.overrideComponent(AdminUsuariosComponent, {
          set: {
            providers: [
              { provide: ConfirmationService, useValue: confirmationMock },
              { provide: MessageService, useValue: messageMock },
            ],
          },
        });
      },
    });

    return { fixture, adminApiMock, authMock, confirmationMock, messageMock };
  }

  // ============================================================
  // Renderização inicial
  // ============================================================

  describe('renderização inicial', () => {
    it('exibe título "Usuários"', async () => {
      await renderComponente();
      expect(screen.getByText('Usuários')).toBeTruthy();
    });

    it('chama adminApi.listar na inicialização', async () => {
      const { adminApiMock } = await renderComponente();
      expect(adminApiMock.listar).toHaveBeenCalledWith(0, 20, '', 'TODOS');
    });

    it('exibe linhas de usuário após carregamento', async () => {
      await renderComponente();
      const rows = screen.getAllByTestId('usuario-row');
      expect(rows).toHaveLength(2);
    });

    it('exibe nome do usuário na linha', async () => {
      await renderComponente();
      expect(screen.getByText('Carlos Admin')).toBeTruthy();
      expect(screen.getByText('Ana Jogadora')).toBeTruthy();
    });
  });

  // ============================================================
  // Estado de loading
  // ============================================================

  describe('estado de carregamento', () => {
    it('exibe estado de carregamento quando loading é true', async () => {
      // Simula que listar nunca resolve (loading fica true)
      const { fixture } = await render(AdminUsuariosComponent, {
        providers: [
          { provide: AdminApiService, useValue: { ...criarAdminApiMock(), listar: vi.fn().mockReturnValue(new Subject()) } },
          { provide: AuthService, useValue: criarAuthServiceMock() },
          { provide: ConfirmationService, useValue: { confirm: vi.fn() } },
          { provide: MessageService, useValue: { add: vi.fn() } },
        ],
        configureTestBed: (tb) => {
          tb.overrideTemplate(AdminUsuariosComponent, TEMPLATE_STUB);
        },
      });

      // Força loading = true manualmente
      (fixture.componentInstance as any).loading.set(true);
      fixture.detectChanges();

      expect(screen.getByTestId('loading-state')).toBeTruthy();
    });
  });

  // ============================================================
  // Estado vazio
  // ============================================================

  describe('estado vazio', () => {
    it('exibe empty state quando não há usuários', async () => {
      const emptyPage: PageResponse<UsuarioAdmin> = {
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 20,
      };

      await renderComponente({ listar: vi.fn().mockReturnValue(of(emptyPage)) });

      expect(screen.getByTestId('empty-state')).toBeTruthy();
      expect(screen.getByText('Nenhum usuário encontrado')).toBeTruthy();
    });
  });

  // ============================================================
  // Filtros
  // ============================================================

  describe('filtros', () => {
    it('chama listar com tipoUsuario correto ao alterar filtro', async () => {
      const { adminApiMock, fixture } = await renderComponente();

      const select = screen.getByTestId('filtro-tipo') as HTMLSelectElement;
      fireEvent.change(select, { target: { value: 'ADMIN' } });
      fixture.detectChanges();

      expect(adminApiMock.listar).toHaveBeenCalledWith(0, 20, '', 'ADMIN');
    });

    it('reseta para página 0 ao alterar filtro', async () => {
      const { adminApiMock, fixture } = await renderComponente();

      const select = screen.getByTestId('filtro-tipo') as HTMLSelectElement;
      fireEvent.change(select, { target: { value: 'USUARIO' } });
      fixture.detectChanges();

      // page 0 no último call
      const calls = adminApiMock.listar.mock.calls;
      expect(calls[calls.length - 1][0]).toBe(0);
    });
  });

  // ============================================================
  // Dialog alterar tipo
  // ============================================================

  describe('dialog alterar tipo', () => {
    it('abre o dialog ao clicar em "Alterar tipo"', async () => {
      const { fixture } = await renderComponente();

      const btns = screen.getAllByTestId('btn-alterar-tipo');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      expect(screen.getByTestId('dialog-alterar-tipo')).toBeTruthy();
    });

    it('fecha o dialog ao clicar em "Cancelar"', async () => {
      const { fixture } = await renderComponente();

      const btns = screen.getAllByTestId('btn-alterar-tipo');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      const cancelBtn = screen.getByTestId('btn-cancelar-tipo');
      fireEvent.click(cancelBtn);
      fixture.detectChanges();

      expect(screen.queryByTestId('dialog-alterar-tipo')).toBeNull();
    });

    it('mostra aviso ao selecionar tipo ADMIN', async () => {
      const { fixture } = await renderComponente();

      const btns = screen.getAllByTestId('btn-alterar-tipo');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      // Define tipo ADMIN manualmente
      (fixture.componentInstance as any).novoTipoSelecionado = 'ADMIN';
      fixture.detectChanges();

      expect(screen.getByTestId('aviso-admin')).toBeTruthy();
    });

    it('mostra selector de role ao selecionar tipo USUARIO', async () => {
      // Usa usuarioNormalStub (tipoUsuario='USUARIO') para que novoTipoSelecionado inicial seja 'USUARIO'
      const pageComNormal: PageResponse<UsuarioAdmin> = {
        content: [usuarioNormalStub],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 20,
      };
      const { fixture } = await renderComponente({ listar: vi.fn().mockReturnValue(of(pageComNormal)) });

      const btns = screen.getAllByTestId('btn-alterar-tipo');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      // novoTipoSelecionado deve ser 'USUARIO' (valor do usuário selecionado)
      expect((fixture.componentInstance as any).novoTipoSelecionado).toBe('USUARIO');
      expect(screen.getByTestId('selector-role')).toBeTruthy();
    });

    it('chama adminApi.alterarTipoUsuario ao confirmar', async () => {
      const { fixture, adminApiMock } = await renderComponente();

      const btns = screen.getAllByTestId('btn-alterar-tipo');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      // usuarioAdminStub tem tipoUsuario='ADMIN', portanto novoTipoSelecionado = 'ADMIN'
      (fixture.componentInstance as any).novoTipoSelecionado = 'ADMIN';
      (fixture.componentInstance as any).novaRoleSelecionada = null;
      fixture.detectChanges();

      const confirmBtn = screen.getByTestId('btn-confirmar-tipo');
      fireEvent.click(confirmBtn);

      expect(adminApiMock.alterarTipoUsuario).toHaveBeenCalledWith(
        usuarioAdminStub.id,
        'ADMIN',
        undefined,
      );
    });

    it('fecha dialog após confirmar com sucesso', async () => {
      const { fixture } = await renderComponente();

      const btns = screen.getAllByTestId('btn-alterar-tipo');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      (fixture.componentInstance as any).novoTipoSelecionado = 'USUARIO';
      fixture.detectChanges();

      const confirmBtn = screen.getByTestId('btn-confirmar-tipo');
      fireEvent.click(confirmBtn);
      fixture.detectChanges();

      expect(screen.queryByTestId('dialog-alterar-tipo')).toBeNull();
    });
  });

  // ============================================================
  // Ações: banir / desbanir
  // ============================================================

  describe('ações banir e desbanir', () => {
    it('exibe botão "Banir" para usuário ATIVO', async () => {
      await renderComponente();
      expect(screen.getAllByTestId('btn-banir').length).toBeGreaterThan(0);
    });

    it('exibe botão "Desbanir" para usuário BANIDO', async () => {
      const pageComBanido: PageResponse<UsuarioAdmin> = {
        content: [usuarioBanidoStub],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 20,
      };

      await renderComponente({ listar: vi.fn().mockReturnValue(of(pageComBanido)) });

      expect(screen.getByTestId('btn-desbanir')).toBeTruthy();
    });

    it('chama confirmationService.confirm ao clicar em "Banir"', async () => {
      const { confirmationMock, fixture } = await renderComponente();

      const btns = screen.getAllByTestId('btn-banir');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      expect(confirmationMock.confirm).toHaveBeenCalled();
    });

    it('Banir e rebaixar avisam que as chaves de IA são canceladas de vez', async () => {
      const { confirmationMock, fixture } = await renderComponente();
      fireEvent.click(screen.getAllByTestId('btn-banir')[0]);
      expect(confirmationMock.confirm.mock.lastCall![0].message).toContain('As chaves de IA da conta são canceladas de vez');

      const tela = fixture.componentInstance;
      const perde = (de: UsuarioAdmin, tipo: 'USUARIO' | 'ADMIN', role: 'MESTRE' | 'JOGADOR' | null) => {
        tela.abrirDialogAlterarTipo(de);
        tela.novoTipoSelecionado = tipo;
        tela.novaRoleSelecionada = role;
        return tela.perdeChavesDeIa();
      };
      const mestre = { ...usuarioNormalStub, role: 'MESTRE' as const };
      expect(perde(mestre, 'USUARIO', 'JOGADOR')).toBe(true);
      expect(perde(usuarioAdminStub, 'USUARIO', 'MESTRE')).toBe(true);
      expect(perde(usuarioAdminStub, 'USUARIO', null)).toBe(true);
      expect(perde(mestre, 'USUARIO', 'MESTRE')).toBe(false);
      expect(perde(mestre, 'ADMIN', null)).toBe(false);
      expect(perde(usuarioNormalStub, 'USUARIO', 'MESTRE')).toBe(false);
    });

    it('chama adminApi.alterarStatus com BANIDO ao aceitar confirmação', async () => {
      const { confirmationMock, adminApiMock, fixture } = await renderComponente();

      const btns = screen.getAllByTestId('btn-banir');
      fireEvent.click(btns[0]);
      fixture.detectChanges();

      // Simula o accept do ConfirmDialog
      const confirmCall = confirmationMock.confirm.mock.calls[0][0];
      confirmCall.accept();

      expect(adminApiMock.alterarStatus).toHaveBeenCalledWith(
        expect.any(Number),
        'BANIDO',
      );
    });
  });

  // ============================================================
  // Botão desabilitado para o próprio usuário
  // ============================================================

  describe('desabilitar ações para o próprio usuário logado', () => {
    it.each(['JOGADOR', 'MESTRE'] as const)('(FE-60) aprovar pede o papel antes: %s', async (papel) => {
    const { fixture, adminApiMock } = await renderComponente();
    const tela = fixture.componentInstance;
    const pendente = { ...usuarioNormalStub, status: 'PENDENTE' as const };

    tela.aprovar(pendente);
    expect(adminApiMock.alterarStatus).not.toHaveBeenCalled();
    expect(tela.papelDaAprovacao).toBe('JOGADOR');
    tela.papelDaAprovacao = papel;
    tela.confirmarAprovacao();

    expect(adminApiMock.alterarStatus).toHaveBeenCalledWith(pendente.id, 'ATIVO', papel);
    expect(tela.aprovando()).toBeNull();
  });

  it('desabilita o botão "Alterar tipo" para o próprio usuário', async () => {
      // usuarioAdminStub.id = 1; logado como userId = '1'
      await renderComponente(undefined, '1');

      // Primeiro usuário é id=1 (Carlos Admin), segundo é id=2 (Ana)
      const allBtns = screen.getAllByTestId('btn-alterar-tipo');

      // Botão do usuário id=1 (próprio) deve estar desabilitado
      expect((allBtns[0] as HTMLButtonElement).disabled).toBe(true);
      // Botão do usuário id=2 deve estar habilitado
      expect((allBtns[1] as HTMLButtonElement).disabled).toBe(false);
    });

    it('isCurrentUser retorna true quando id do usuário corresponde ao logado', () => {
      const authMock = criarAuthServiceMock('1');
      TestBed.configureTestingModule({
        providers: [
          { provide: AdminApiService, useValue: criarAdminApiMock() },
          { provide: AuthService, useValue: authMock },
          { provide: ConfirmationService, useValue: { confirm: vi.fn() } },
          { provide: MessageService, useValue: { add: vi.fn() } },
        ],
      });

      const component = TestBed.runInInjectionContext(() => new AdminUsuariosComponent());
      expect(component.isCurrentUser(1)).toBe(true);
      expect(component.isCurrentUser(2)).toBe(false);
    });
  });

  describe('paginação e erro', () => {
    it('pede a página com o tamanho escolhido (FM-46)', async () => {
      const { fixture, adminApiMock } = await renderComponente();

      fixture.componentInstance.onLazyLoad({ first: 50, rows: 50 });

      expect(adminApiMock.listar).toHaveBeenLastCalledWith(1, 50, '', 'TODOS');
    });

    it('buscar volta para a primeira página', async () => {
      const { fixture, adminApiMock } = await renderComponente();
      fixture.componentInstance.onLazyLoad({ first: 20, rows: 20 });

      fixture.componentInstance.onFiltroChange();

      expect(fixture.componentInstance.primeiro()).toBe(0);
      expect(adminApiMock.listar).toHaveBeenLastCalledWith(0, 20, '', 'TODOS');
    });

    it('erro de carga fica marcado, não vira lista vazia', async () => {
      const { fixture } = await renderComponente({
        listar: vi.fn().mockReturnValue(throwError(() => new Error('500'))),
      });

      expect(fixture.componentInstance.erroCarga()).toBe(true);
    });
  });

  describe('respostas fora de ordem', () => {
    it('a consulta antiga não passa por cima da nova', async () => {
      const antiga = new Subject<PageResponse<UsuarioAdmin>>();
      const nova = new Subject<PageResponse<UsuarioAdmin>>();
      const listar = vi.fn().mockReturnValueOnce(antiga).mockReturnValueOnce(nova);
      const { fixture } = await renderComponente({ listar });
      const component = fixture.componentInstance;

      component.onFiltroChange();
      nova.next({ ...pageStub, content: [usuarioBanidoStub], totalElements: 1 });
      antiga.next(pageStub);

      expect(component.usuarios()).toEqual([usuarioBanidoStub]);
      expect(component.loading()).toBe(false);
    });

    it('depois de um erro a próxima consulta ainda funciona', async () => {
      const listar = vi.fn()
        .mockReturnValueOnce(throwError(() => new Error('500')))
        .mockReturnValue(of(pageStub));
      const { fixture } = await renderComponente({ listar });
      const component = fixture.componentInstance;
      expect(component.erroCarga()).toBe(true);

      component.carregarUsuarios();

      expect(component.erroCarga()).toBe(false);
      expect(component.usuarios()).toHaveLength(2);
    });
  });

  describe('envio em andamento', () => {
    it('toque duplo em Desbanir chama a API uma vez', async () => {
      const alterarStatus = vi.fn().mockReturnValue(new Subject());
      const { fixture, confirmationMock } = await renderComponente({ alterarStatus });
      confirmationMock.confirm.mockImplementation(({ accept }: { accept: () => void }) => accept());

      fixture.componentInstance.confirmarDesbanir(usuarioBanidoStub);
      fixture.componentInstance.confirmarDesbanir(usuarioBanidoStub);

      expect(alterarStatus).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.enviando().has(usuarioBanidoStub.id)).toBe(true);
    });
  });

  describe('contas aguardando liberação', () => {
    const pendente: UsuarioAdmin = {
      ...usuarioNormalStub, id: 9, nome: 'Nova Pessoa', email: 'nova@test.com', status: 'PENDENTE',
    };
    const comPendente = () => ({
      listarPendentes: vi.fn().mockReturnValue(of({ ...pageStub, content: [pendente], totalElements: 1 })),
    });

    it('pendente fica também na lista geral: a página bate com o total', async () => {
      const { fixture } = await renderComponente({
        ...comPendente(),
        listar: vi.fn().mockReturnValue(of({ ...pageStub, content: [pendente, usuarioNormalStub], totalElements: 2 })),
      });

      expect(fixture.componentInstance.pendentes()).toEqual([pendente]);
      expect(fixture.componentInstance.usuarios()).toEqual([pendente, usuarioNormalStub]);
      expect(fixture.componentInstance.totalRecords()).toBe(fixture.componentInstance.usuarios().length);
    });

    it('aprovar muda só a linha e a contagem, sem recarregar a lista', async () => {
      const listar = vi.fn().mockReturnValue(of({ ...pageStub, content: [pendente] }));
      const { fixture } = await renderComponente({
        listarPendentes: vi.fn()
          .mockReturnValueOnce(of({ ...pageStub, content: [pendente], totalElements: 1 }))
          .mockReturnValue(new Subject()),
        listar,
        alterarStatus: vi.fn().mockReturnValue(of({ ...pendente, status: 'ATIVO' })),
      });
      const component = fixture.componentInstance;

      component.aprovar(pendente);
      component.confirmarAprovacao();

      expect(listar).toHaveBeenCalledTimes(1);
      expect(component.loading()).toBe(false);
      expect(component.usuarios()[0].status).toBe('ATIVO');
      expect(component.pendentes()).toEqual([]);
      expect(component.totalPendentes()).toBe(0);
    });

    it('aprovar manda ATIVO com o papel e relê a lista e o contador', async () => {
      const { fixture, adminApiMock, confirmationMock } = await renderComponente(comPendente());
      adminApiMock.atualizarPendentes.mockClear();

      fixture.componentInstance.aprovar(pendente);
      fixture.componentInstance.confirmarAprovacao();

      expect(confirmationMock.confirm).not.toHaveBeenCalled();
      expect(adminApiMock.alterarStatus).toHaveBeenCalledExactlyOnceWith(9, 'ATIVO', 'JOGADOR');
      expect(adminApiMock.listarPendentes).toHaveBeenCalledTimes(2);
      expect(adminApiMock.atualizarPendentes).toHaveBeenCalled();
    });

    it.each([
      ['JOGADOR', 'warn'],
      ['MESTRE', 'success'],
    ] as const)('aprovar como Mestre e voltar %s: aviso %s', async (role, severidade) => {
      const { fixture } = await renderComponente({
        ...comPendente(),
        alterarStatus: vi.fn().mockReturnValue(of({ ...pendente, status: 'ATIVO', role })),
      });
      const mensagens = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
      const tela = fixture.componentInstance;

      tela.aprovar(pendente);
      tela.papelDaAprovacao = 'MESTRE';
      tela.confirmarAprovacao();

      expect(mensagens).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ severity: severidade }));
    });

    it('recusar só manda BANIDO depois de confirmar', async () => {
      const { fixture, adminApiMock, confirmationMock } = await renderComponente(comPendente());

      fixture.componentInstance.confirmarRecusar(pendente);
      expect(adminApiMock.alterarStatus).not.toHaveBeenCalled();

      confirmationMock.confirm.mock.calls[0][0].accept();
      expect(adminApiMock.alterarStatus).toHaveBeenCalledExactlyOnceWith(9, 'BANIDO');
    });
  });
});

describe('AdminUsuariosComponent: página válida (FE-178)', () => {
  afterEach(() => TestBed.resetTestingModule());

  /** Servidor de mentira: corta `total` usuários em páginas */
  async function montar() {
    let total = 40;
    const listar = vi.fn((pagina: number, tamanho: number) =>
      of({
        ...pageStub,
        totalElements: total,
        content: Array.from({ length: total }, (_, i) => ({ ...usuarioNormalStub, id: i + 1, nome: `Pessoa ${String(i + 1).padStart(2, '0')}` }))
          .slice(pagina * tamanho, (pagina + 1) * tamanho),
      }));
    const { fixture } = await render(AdminUsuariosComponent, {
      providers: [
        { provide: AdminApiService, useValue: { ...criarAdminApiMock(), listar } },
        { provide: AuthService, useValue: criarAuthServiceMock() },
      ],
      configureTestBed: (tb) => {
        tb.overrideComponent(AdminUsuariosComponent, {
          remove: { imports: [FotoUsuarioComponent] },
          add: { schemas: [NO_ERRORS_SCHEMA] },
        });
      },
    });
    const t = paginador(fixture);
    fixture.componentInstance.onLazyLoad({ first: 0, rows: 10 });
    await t.assentar();
    const ver = () => [...(fixture.nativeElement as HTMLElement).textContent!.matchAll(/Pessoa \d\d/g)].map((m) => m[0]);
    return { ...t, comp: fixture.componentInstance, listar, ver, encolher: (n: number) => (total = n) };
  }

  it('a lista encolheu várias páginas: vai para a última que existe', async () => {
    const t = await montar();
    await t.irPara(4);
    t.encolher(12);

    t.comp.carregarUsuarios();
    await t.assentar();

    expect(t.atual()).toBe('2');
    expect(t.ver()).toEqual(['Pessoa 11', 'Pessoa 12']);
  });

  it('o único da última página sumiu: vai para a anterior', async () => {
    const t = await montar();
    t.encolher(21);
    t.comp.carregarUsuarios();
    await t.assentar();
    await t.irPara(3);
    t.encolher(20);

    t.comp.carregarUsuarios();
    await t.assentar();

    expect(t.atual()).toBe('2');
    expect(t.ver()[0]).toBe('Pessoa 11');
  });

  it('recarregar na página 2 permanece', async () => {
    const t = await montar();
    await t.irPara(2);

    t.comp.carregarUsuarios();
    await t.assentar();

    expect(t.atual()).toBe('2');
    expect(t.ver()[0]).toBe('Pessoa 11');
  });

  it('página vazia sem página anterior a pedir não entra em laço', async () => {
    let pedidos = 0;
    // Exclusão entre a contagem e a leitura: o total diz 40 e a página vem vazia. O teto evita prender o teste
    const listar = vi.fn(() => of({ ...pageStub, totalElements: 40, content: ++pedidos > 10 ? [usuarioNormalStub] : [] }));
    const { fixture } = await render(AdminUsuariosComponent, {
      providers: [
        { provide: AdminApiService, useValue: { ...criarAdminApiMock(), listar } },
        { provide: AuthService, useValue: criarAuthServiceMock() },
      ],
      configureTestBed: (tb) => {
        tb.overrideTemplate(AdminUsuariosComponent, TEMPLATE_STUB);
      },
    });
    pedidos = 0;
    listar.mockClear();

    fixture.componentInstance.onLazyLoad({ first: 20, rows: 20 });

    expect(listar).toHaveBeenCalledTimes(1);
  });
});
