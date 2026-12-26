import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminApiService } from '@core/services/api/admin-api.service';
import { provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import { of, Subject, throwError } from 'rxjs';
import { TempoRealService, type Evento } from '@core/services/tempo-real/tempo-real.service';
import { describe, expect, it, vi } from 'vitest';
import { SidebarComponent } from './sidebar.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { InstalarService } from '@core/services/instalar.service';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { MuralNovosService } from '@core/services/business/mural-novos.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';

describe('SidebarComponent — menu único por papel', () => {
  async function abrir(op: { mestre: boolean; novos?: number; jogoId?: number | null; admin?: boolean; falha?: boolean; modo?: 'sistema' | 'iphone' | null }) {
    const instalar = vi.fn();
    const mestre = signal(op.mestre);
    const jogoId = signal<number | null>(op.jogoId === undefined ? 7 : op.jogoId);
    const avisos = new Subject<Evento | 'tudo'>();
    const carregarPendentes = vi.fn(() => op.falha ? throwError(() => new Error('rede')) : of(3));
    const contarNovos = vi.fn();
    const { fixture } = await render(SidebarComponent, {
      providers: [
        { provide: MuralNovosService, useValue: { novos: () => op.novos ?? 0, carregar: contarNovos } },
        provideRouter([]),
        { provide: InstalarService, useValue: { modo: signal(op.modo ?? null), instalar } },
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TempoRealService, useValue: { versoesDasRegras: () => avisos } },
        { provide: AuthService, useValue: { currentUser: signal({ tipoUsuario: op.admin ? 'ADMIN' : 'USUARIO' }) } },
        { provide: ContextService, useValue: { ehMestreAtivo: mestre } },
        { provide: CurrentGameService, useValue: { currentGameId: jogoId } },
        { provide: ParticipanteBusinessService, useValue: { carregarPendentes, totalPendentes: () => op.falha ? 0 : 3 } },
      ],
    });
    return { fixture, mestre, jogoId, carregarPendentes, instalar, avisos, contarNovos };
  }

  // Só o menu: os links de crédito do "Sobre" ficam fora da navegação
  const menu = () => screen.getByRole('navigation', { name: 'Menu principal' });
  const links = () => within(menu()).getAllByRole('link').map(a => [
    a.querySelector('.rotulo')?.textContent?.trim(), a.getAttribute('href'),
  ]);

  it('Mestre: painel, participantes do jogo atual, NPCs, configurações e jogos', async () => {
    await abrir({ mestre: true });

    expect(links()).toEqual([
      ['Painel', '/mestre/dashboard'],
      ['Jogo e participantes', '/mestre/jogos/7'],
      ['NPCs', '/mestre/npcs'],
      ['Buscar anotações', '/mestre/anotacoes'],
      ['Mural do grupo', '/mestre/mural'],
      ['Conflitos', '/mestre/conflitos'],
      ['Prospecções pendentes', '/mestre/prospeccao-pendentes'],
      ['Configurações', '/mestre/config'],
      ['Meus jogos', '/mestre/jogos'],
      ['Dados', '/dados'],
    ]);
    expect(screen.getByLabelText('3 pedidos pendentes').textContent).toContain('3');
  });

  it('Mestre sem jogo atual: só o que funciona sem jogo', async () => {
    const { carregarPendentes } = await abrir({ mestre: true, jogoId: null });

    expect(links()).toEqual([['Meus jogos', '/mestre/jogos'], ['Dados', '/dados']]);
    expect(carregarPendentes).not.toHaveBeenCalled();
  });

  it('Jogador: fichas e jogos, sem menu de habilidades', async () => {
    const { carregarPendentes } = await abrir({ mestre: false });

    expect(links()).toEqual([
      ['Minhas fichas', '/jogador/fichas'],
      ['Mural do grupo', '/jogador/mural'],
      ['Jogos', '/jogador/jogos'],
      ['Dados', '/dados'],
    ]);
    expect(carregarPendentes).not.toHaveBeenCalled();
  });

  it('Jogador: o mural mostra os avisos novos; com zero, nada', async () => {
    const { contarNovos } = await abrir({ mestre: false, novos: 2 });

    expect(contarNovos).toHaveBeenCalledWith(7);
    expect(screen.getByLabelText('2 avisos novos').textContent).toContain('2');
  });

  it('Jogador sem novos não tem número no mural; sem jogo, não tem o item', async () => {
    await abrir({ mestre: false });
    expect(screen.queryByLabelText(/avisos? novos?/)).toBeNull();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    const { contarNovos } = await abrir({ mestre: false, jogoId: null });
    expect(screen.queryByRole('link', { name: /Mural/ })).toBeNull();
    expect(contarNovos).not.toHaveBeenCalled();
  });

  it.each([
    ['Jogador', { mestre: false }],
    ['Mestre', { mestre: true }],
    ['Mestre sem jogo', { mestre: true, jogoId: null }],
  ])('"Sobre" com o crédito dos ícones, fora do menu: %s', async (_papel, op) => {
    await abrir(op);

    expect(screen.getByText('Sobre').tagName).toBe('SUMMARY');
    expect(screen.getByRole('link', { name: 'game-icons.net' }).getAttribute('href')).toBe('https://game-icons.net');
    expect(screen.getByRole('link', { name: 'CC BY 3.0' }).closest('nav')).toBeNull();
  });

  it.each([
    ['Mestre', true, 'Prospecções pendentes'],
  ])('%s: a parte desligada sai do menu', async (_papel, mestre, rotulo) => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['PROSPECCAO', 'HABILIDADES'], afetaVida: true }));
    await abrir({ mestre });

    expect(links().map(([nome]) => nome)).not.toContain(rotulo);
    localStorage.clear();
  });

  it('parado numa tela, o menu acompanha Prospecção desligada e religada', async () => {
    localStorage.clear();
    const { fixture, avisos } = await abrir({ mestre: true });
    const http = TestBed.inject(HttpTestingController);
    http.match('/api/v1/jogos/7/regras').forEach((r) => r.flush({ partes: {} }));
    const mudar = (corpo: object) => {
      avisos.next({ tipo: 'regras', jogoId: 7 });
      http.expectOne('/api/v1/jogos/7/regras').flush(corpo);
      fixture.detectChanges();
    };

    mudar({ partes: { PROSPECCAO: false } });
    expect(links().map(([nome]) => nome)).not.toContain('Prospecções pendentes');

    mudar({ partes: {} });
    expect(links().map(([nome]) => nome)).toContain('Prospecções pendentes');
    localStorage.clear();
  });

  it('com como instalar, o menu tem o item fixo, que chama o serviço', async () => {
    const { instalar } = await abrir({ mestre: false, modo: 'iphone' });

    within(menu()).getByRole('button', { name: 'Instalar no celular' }).click();

    expect(instalar).toHaveBeenCalledTimes(1);
  });

  it('sem como instalar, o menu não tem o item', async () => {
    await abrir({ mestre: false });

    expect(screen.queryByRole('button', { name: 'Instalar no celular' })).toBeNull();
  });

  it('Admin tem também a administração', async () => {
    await abrir({ mestre: true, admin: true });

    expect(links()).toContainEqual(['Administração', '/admin/usuarios']);
    expect(links().at(-1)).toEqual(['Dados', '/dados']);
  });

  it('com rolar dados desligado no jogo, o item some', async () => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['ROLAR_DADOS'], afetaVida: true }));
    await abrir({ mestre: false });

    expect(links().map(([nome]) => nome)).not.toContain('Dados');
    localStorage.clear();
  });

  it('acompanha a troca de jogo e de papel', async () => {
    const { fixture, mestre, jogoId, carregarPendentes } = await abrir({ mestre: true });

    jogoId.set(9);
    fixture.detectChanges();
    expect(links()).toContainEqual(['Jogo e participantes', '/mestre/jogos/9']);
    expect(carregarPendentes).toHaveBeenLastCalledWith(9);

    mestre.set(false);
    fixture.detectChanges();
    expect(links()[0]).toEqual(['Minhas fichas', '/jogador/fichas']);
  });

  it('se a contagem falhar, o menu aparece do mesmo jeito', async () => {
    await abrir({ mestre: true, falha: true });

    expect(links()).toHaveLength(10);
    expect(screen.queryByLabelText(/pendente/)).toBeNull();
  });

  it('Admin vê no menu quantas contas aguardam liberação', async () => {
    const { fixture } = await abrir({ mestre: false, admin: true });
    const api = TestBed.inject(AdminApiService);
    api.atualizarPendentes();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/admin/usuarios/pendentes/contagem').flush({ total: 2 });
    fixture.detectChanges();

    expect(screen.getByRole('link', { name: /Administração/ }).textContent).toContain('2');
  });

  it('(FE-194) Conflitos desligado sai do menu do Mestre', async () => {
    const { fixture, avisos } = await abrir({ mestre: true });
    TestBed.inject(HttpTestingController).match(() => true);
    TestBed.inject(PartesJogoService).aplicar(7, { partes: { CONFLITO: false } });
    fixture.detectChanges();
    expect(links().map(([nome]) => nome)).not.toContain('Conflitos');
    expect(avisos).toBeTruthy();
  });
});
