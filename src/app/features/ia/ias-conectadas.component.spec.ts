/** A chave aparece uma vez e some; a lista só muda com a confirmação do servidor. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConexaoIa } from '@core/models/ia.model';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { GUIAS, caminhoPorLogin, caminhosDe } from './guias-ia';
import { IasConectadasComponent } from './ias-conectadas.component';

const CHAVE = 'hyd_segredo-que-nao-pode-ficar-ab12';
const ENDERECO = 'https://exemplo.test/mcp';
const claude: ConexaoIa = {
  id: 7, nome: 'Claude', jogoId: 1, jogoNome: 'Campanha', nivel: 'PROPOR', tipo: 'CHAVE', final4: 'ab12',
  expiraEm: '2099-03-25T10:00:00', ultimoUso: null, dataCriacao: '2026-12-25T10:00:00',
};
const vencida: ConexaoIa = { ...claude, id: 8, nome: 'Codex', nivel: 'LEITURA', expiraEm: '2020-01-01T00:00:00' };

describe('IAs conectadas', () => {
  beforeAll(() => {
    registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
    registrarOutputs(EmptyStateComponent, ['action']);
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  afterEach(() => vi.restoreAllMocks());

  async function abrir({ conexoes = [] as ConexaoIa[], ligada = true, mestre = true, admin = false, jogos = 1 } = {}) {
    const opcoes = Array.from({ length: jogos }, (_, i) => ({ type: mestre ? 'MESTRE' : 'JOGADOR', jogoId: i + 1, label: `Jogo ${i + 1}` }));
    const tela = await render(IasConectadasComponent, {
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]), MessageService,
        { provide: ContextService, useValue: { contextOptions: signal(opcoes) } },
        { provide: CurrentGameService, useValue: { currentGameId: signal(null) } },
        { provide: AuthService, useValue: { currentUser: signal({ tipoUsuario: admin ? 'ADMIN' : 'USUARIO' }) } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/ia/estado')).flush({ ligada, enderecoMcp: ENDERECO });
    http.expectOne((r) => r.url.endsWith('/ia/conexoes')).flush(conexoes);
    await estabilizar(tela.fixture);
    return { ...tela, http };
  }

  async function estabilizar(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const pedidoDaChave = (http: HttpTestingController) => http.expectOne((r) => r.method === 'POST');

  /** O guia abre no caminho por login. */
  async function comChave(fixture: Parameters<typeof estabilizar>[0]) {
    fireEvent.click(await screen.findByText('Com chave'));
    await estabilizar(fixture);
  }

  async function criar(tela: Awaited<ReturnType<typeof abrir>>) {
    fireEvent.click(screen.getByRole('button', { name: 'Conectar IA' }));
    await estabilizar(tela.fixture);
    await comChave(tela.fixture);
    fireEvent.click(await screen.findByRole('button', { name: 'Criar chave' }));
    const pedido = pedidoDaChave(tela.http);
    return pedido;
  }

  it('dado uma chave criada, quando fecho e reabro, então ela não está na tela nem guardada', async () => {
    const tela = await abrir();
    const pedido = await criar(tela);
    expect(pedido.request.url).toMatch(/\/jogos\/1\/ia\/conexoes\/chave$/);
    expect(pedido.request.body).toEqual({ nome: 'Claude', nivel: 'PROPOR', dias: 90 });
    pedido.flush({ conexao: claude, chave: CHAVE });
    await estabilizar(tela.fixture);
    expect(document.body.textContent).toContain(CHAVE);
    expect(document.body.textContent).toContain('Não será mostrada de novo. Não cole em conversa nem mande a ninguém.');

    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    await estabilizar(tela.fixture);
    await waitFor(() => expect(document.querySelector('app-conectar-ia')).toBeNull());
    expect(document.body.innerHTML).not.toContain(CHAVE);
    // A máscara órfã prendia a tela com a chave dentro
    expect(document.querySelector('.p-dialog-mask')).toBeNull();
    expect(screen.getByText('Chave com final ab12')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Conectar IA' }));
    await estabilizar(tela.fixture);
    await comChave(tela.fixture);
    expect(screen.getByRole('button', { name: 'Criar chave' })).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(CHAVE);
    expect(JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })).not.toContain(CHAVE);
    expect(TestBed.inject(Router).url).not.toContain(CHAVE);
  });

  it('erro do servidor ao criar aparece na janela, com o que foi escolhido', async () => {
    const tela = await abrir();
    (await criar(tela)).flush({ message: 'Você já tem 10 IAs conectadas.' }, { status: 409, statusText: 'Conflict' });
    await estabilizar(tela.fixture);

    expect(screen.getByText('Você já tem 10 IAs conectadas.')).toBeTruthy();
    expect((screen.getByLabelText('Nome na sua lista') as HTMLInputElement).value).toBe('Claude');
  });

  const esc = () => fireEvent.keyDown(document, { key: 'Escape' });

  it('Esc com a chave na tela não fecha: ela não é mostrada de novo', async () => {
    const tela = await abrir();
    (await criar(tela)).flush({ conexao: claude, chave: CHAVE });
    await estabilizar(tela.fixture);

    esc();
    await estabilizar(tela.fixture);

    expect(document.querySelector('app-conectar-ia')).not.toBeNull();
    expect(document.body.textContent).toContain(CHAVE);
  });

  it('Esc enquanto cria não fecha nem cancela: a chave que o servidor criou aparece', async () => {
    const tela = await abrir();
    const pedido = await criar(tela);
    await estabilizar(tela.fixture);

    esc();
    await estabilizar(tela.fixture);

    expect(pedido.cancelled).toBe(false);
    pedido.flush({ conexao: claude, chave: CHAVE });
    await estabilizar(tela.fixture);
    expect(document.body.textContent).toContain(CHAVE);
  });

  it('o erro do servidor e o campo que falta são trazidos para a vista', async () => {
    const vistos: string[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { vistos.push(this.textContent?.trim() ?? ''); };
    try {
      const tela = await abrir({ jogos: 2 });
      fireEvent.click(screen.getByRole('button', { name: 'Conectar IA' }));
      await estabilizar(tela.fixture);
      await comChave(tela.fixture);
      const botao = await screen.findByRole('button', { name: 'Criar chave' });
      vistos.length = 0;
      fireEvent.click(botao);
      await estabilizar(tela.fixture);
      await waitFor(() => expect(vistos).toEqual(['Escolha o jogo.']));
      tela.fixture.destroy();
      TestBed.resetTestingModule();

      const outra = await abrir();
      const pedido = await criar(outra);
      vistos.length = 0;
      pedido.flush({ message: 'Você já tem 10 IAs conectadas.' }, { status: 409, statusText: 'Conflict' });
      await estabilizar(outra.fixture);
      await waitFor(() => expect(vistos).toEqual(['Você já tem 10 IAs conectadas.']));
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('com login, vai direto aos passos: nenhuma chave é criada, e com chave continua como era', async () => {
    const tela = await abrir({ jogos: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Conectar IA' }));
    await estabilizar(tela.fixture);
    fireEvent.click(await screen.findByLabelText(/ChatGPT/));
    await estabilizar(tela.fixture);
    expect(screen.queryByText('A chave vale por')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ver os passos' }));
    await estabilizar(tela.fixture);
    tela.http.expectNone((r) => r.method === 'POST');
    expect(screen.queryByText('Sua chave')).toBeNull();
    expect(screen.getByText(ENDERECO)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    await estabilizar(tela.fixture);
    fireEvent.click(await screen.findByText('Com chave'));
    await estabilizar(tela.fixture);
    expect(screen.getByRole('button', { name: 'Criar chave' })).toBeTruthy();
    expect(screen.getByText('A chave vale por')).toBeTruthy();
  });

  it('com mais de um jogo, pede a escolha antes de criar', async () => {
    const tela = await abrir({ jogos: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Conectar IA' }));
    await estabilizar(tela.fixture);
    await comChave(tela.fixture);
    fireEvent.click(await screen.findByRole('button', { name: 'Criar chave' }));
    await estabilizar(tela.fixture);

    expect(screen.getByText('Escolha o jogo.')).toBeTruthy();
    tela.http.expectNone((r) => r.method === 'POST');
  });

  it('desconectar confirma e só tira da lista depois do servidor', async () => {
    const tela = await abrir({ conexoes: [claude, vencida] });
    const pedir = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Desconectar Claude' }));
      await estabilizar(tela.fixture);
      tela.http.expectNone((r) => r.method === 'DELETE');
      fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }));
      await estabilizar(tela.fixture);
      return tela.http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/ia/conexoes/7'));
    };

    const recusado = await pedir();
    expect(screen.getByText('Claude')).toBeTruthy();
    recusado.flush(null, { status: 500, statusText: 'Erro' });
    await estabilizar(tela.fixture);
    expect(screen.getByText('Claude')).toBeTruthy();

    await waitFor(() => expect(document.querySelector('.p-confirmdialog')).toBeNull());
    (await pedir()).flush(null);
    await estabilizar(tela.fixture);
    expect(screen.queryByText('Claude')).toBeNull();
    expect(screen.getByText('Codex')).toBeTruthy();
  });

  it('os textos servem para login e para chave: ninguém é mandado criar outra chave', async () => {
    const tela = await abrir({ conexoes: [{ ...claude, tipo: 'OAUTH', final4: null }] });
    expect(document.body.textContent).toContain('Uma conexão, um jogo');
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Claude' }));
    await estabilizar(tela.fixture);
    expect(document.body.textContent).toContain('Para voltar, será preciso conectar de novo.');
    expect(document.body.textContent).not.toMatch(/outra chave|Chave com final/);
  });

  it('mostra o que cada uma pode, o uso e a vencida', async () => {
    await abrir({ conexoes: [claude, vencida] });

    expect(screen.getByText('Lê e propõe')).toBeTruthy();
    expect(screen.getByText('Só lê')).toBeTruthy();
    expect(screen.getAllByText('Ainda não usou')).toHaveLength(2);
    expect(screen.getAllByText('Vencida')).toHaveLength(1);
  });

  it.each([[false, 0], [true, 1]])('desligado: sem lista nem Conectar; caminho para ligar só ao administrador (%s)', async (admin, botoes) => {
    await abrir({ conexoes: [claude], ligada: false, admin });

    expect(screen.getByText('As conexões de IA estão desligadas')).toBeTruthy();
    expect(screen.queryByText('Claude')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Conectar IA' })).toBeNull();
    expect(screen.queryAllByRole('button', { name: 'Abrir na administração' })).toHaveLength(botoes);
  });

  it('quem não é Mestre de nenhum jogo não vê Conectar', async () => {
    await abrir({ mestre: false });
    expect(screen.queryByRole('button', { name: 'Conectar IA' })).toBeNull();
  });
});

describe('Guias das IAs', () => {
  it('sem login disponível, todo guia tem caminho por chave e nenhum que exija login', () => {
    for (const guia of GUIAS) {
      const caminhos = caminhosDe(guia, false);
      expect(caminhos.length, guia.nome).toBeGreaterThan(0);
      expect(caminhos.some((c) => c.exigeLogin)).toBe(false);
      const copiado = caminhos.map((c) => c.passos.map((p) => p.copiar?.({ endereco: ENDERECO, chave: CHAVE })).join());
      copiado.forEach((texto) => {
        expect(texto).toContain(CHAVE);
        expect(texto).toContain(ENDERECO);
      });
    }
  });

  it('Claude, ChatGPT, Gemini e Muse têm o caminho por login liberado', () => {
    expect(GUIAS.filter((g) => caminhoPorLogin(g)).map((g) => g.id)).toEqual(['claude', 'chatgpt', 'gemini', 'muse']);
  });

  it('o caminho por login nunca leva a chave: a mensagem ao Muse vai numa conversa', () => {
    const passos = GUIAS.flatMap((g) => g.caminhos).filter((c) => c.exigeLogin).flatMap((c) => c.passos);
    expect(passos.map((p) => p.copiar?.({ endereco: ENDERECO, chave: CHAVE }) ?? '').join()).not.toContain(CHAVE);
  });
});
