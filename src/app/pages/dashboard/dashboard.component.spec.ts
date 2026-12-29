import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { render, screen, fireEvent } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardComponent } from './dashboard.component';
import { AuthService, UserInfo } from '@services/auth.service';
import { GuiaService } from '@shared/ajuda/guia.service';
import { ToastService } from '@services/toast.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';

const jogo = (jogoId: number, role: 'MESTRE' | 'JOGADOR', statusParticipacao = 'APROVADO') =>
  ({ jogoId, jogoNome: `Campanha ${jogoId}`, roles: [role], statusParticipacao });

describe('DashboardComponent (Home)', () => {
  const router = { url: '/dashboard', navigate: vi.fn(), navigateByUrl: vi.fn(), currentNavigation: signal<object | null>(null) };
  let loadJogos: ReturnType<typeof vi.fn<() => unknown>>;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    router.navigate.mockClear();
    router.navigateByUrl.mockClear();
    router.currentNavigation.set(null);
  });

  async function abrir(usuario: UserInfo, falha = false, antes?: () => void) {
    const jogos = (usuario.jogos ?? []).map(j => ({
      id: j.jogoId, nome: j.jogoNome, descricao: null, totalParticipantes: 1, ativo: true, meuRole: 'MESTRE' as const,
    }));
    loadJogos = vi.fn(() => {
      if (falha) return throwError(() => new Error('rede'));
      antes?.();
      TestBed.inject(JogosStore).setJogos(jogos);
      return of(jogos);
    });
    return render(DashboardComponent, {
      providers: [
        { provide: AuthService, useValue: { currentUser: signal(usuario).asReadonly(), saiu: signal(false) } },
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: { error: vi.fn() } },
        { provide: JogoBusinessService, useValue: { loadJogos: () => loadJogos() } },
      ],
    });
  }

  it.each([
    ['Mestre com jogo vai ao painel', { role: 'MESTRE', jogos: [jogo(1, 'MESTRE')] }, '/mestre/dashboard'],
    ['Jogador com jogo vai às fichas', { role: 'JOGADOR', jogos: [jogo(1, 'JOGADOR')] }, '/jogador/fichas'],
    ['Admin sem jogo vai à administração (QA-90)', { role: 'JOGADOR', tipoUsuario: 'ADMIN', jogos: [] }, '/admin/usuarios'],
  ])('%s', async (_caso, dados, destino) => {
    await abrir({ nome: 'A', email: 'a@t', ...dados } as UserInfo);

    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith(destino, expect.objectContaining({ replaceUrl: true }));
  });

  it('Mestre sem jogo: convida a criar o primeiro', async () => {
    await abrir({ nome: 'M', email: 'm@t', role: 'MESTRE', jogos: [] });

    expect(screen.getByText('Crie seu primeiro jogo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Criar jogo' }));
    expect(router.navigate).toHaveBeenCalledWith(['/mestre/jogos/novo']);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('Jogador sem jogo aprovado: leva à busca de jogos', async () => {
    await abrir({ nome: 'J', email: 'j@t', role: 'JOGADOR', jogos: [jogo(1, 'JOGADOR', 'PENDENTE')] });

    expect(screen.getByText('Entre em um jogo')).toBeTruthy();
    expect(screen.getByText('Alguns jogos pedem a aprovação do Mestre. Depois de entrar, você já cria a ficha.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Criar jogo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Encontrar jogo' }));
    expect(router.navigate).toHaveBeenCalledWith(['/jogador/jogos']);
  });

  it('com vários jogos e nenhum escolhido, oferece todos', async () => {
    await abrir({ nome: 'M', email: 'm@t', role: 'MESTRE', jogos: [jogo(1, 'MESTRE'), jogo(2, 'JOGADOR')] });

    fireEvent.click(screen.getByRole('button', { name: /Campanha 2/ }));

    expect(router.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
    expect(localStorage.getItem('currentGameId')).toBe('2');
  });

  it('se a lista de jogos falhar, oferece tentar de novo em vez de dizer que não há jogo', async () => {
    await abrir({ nome: 'M', email: 'm@t', role: 'MESTRE', jogos: [] }, true);

    expect(screen.queryByText('Crie seu primeiro jogo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(loadJogos).toHaveBeenCalledTimes(2);
  });

  describe('guia de primeiros passos', () => {
    // O guia só abre sozinho para quem tem id: é ele que lembra quem já viu.
    const mestre: UserInfo = { id: 7, nome: 'M', email: 'm@t', role: 'MESTRE', jogos: [jogo(1, 'MESTRE')] };
    const fechar = () => fireEvent.click(screen.getByRole('button', { name: 'Fechar o guia' }));

    it.each([
      ['Mestre', { ...mestre, jogos: [] }],
      ['Jogador', { ...mestre, role: 'JOGADOR', jogos: [] }],
      ['Jogador', { ...mestre, jogos: [jogo(1, 'JOGADOR')] }],
    ] as [string, UserInfo][])('abre sozinho na primeira vez, no papel do jogo atual: %s', async (papel, usuario) => {
      await abrir(usuario);

      expect(await screen.findByText(`Primeiros passos do ${papel}`)).toBeTruthy();
    });

    it('com jogo atual, espera o guia fechar para ir ao painel', async () => {
      const { fixture } = await abrir(mestre);
      await screen.findByText('Primeiros passos do Mestre');
      expect(router.navigateByUrl).not.toHaveBeenCalled();

      fechar();
      fixture.detectChanges();

      expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/mestre/dashboard', expect.objectContaining({ replaceUrl: true }));
    });

    it('"Ir" leva ao passo, sem a home desviar para o painel', async () => {
      const { fixture } = await abrir(mestre);
      router.navigateByUrl.mockImplementation(() => router.currentNavigation.set({}));

      fireEvent.click(await screen.findByRole('button', { name: 'Ir: Confira as regras' }));
      fixture.detectChanges();

      expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/mestre/config');
      router.navigateByUrl.mockReset();
    });

    it('da segunda vez não abre: vai direto ao painel', async () => {
      localStorage.setItem('guia-visto-7-mestre', '1');
      await abrir(mestre);

      expect(screen.queryByText('Primeiros passos do Mestre')).toBeNull();
      expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/mestre/dashboard', expect.objectContaining({ replaceUrl: true }));
    });

    it('reaberto pelo menu do usuário, fica na tela mesmo com jogo atual', async () => {
      localStorage.setItem('guia-visto-7-mestre', '1');
      await abrir(mestre, false, () => TestBed.inject(GuiaService).abrir('mestre'));

      expect(await screen.findByText('Primeiros passos do Mestre')).toBeTruthy();
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });

    it('sair da home com o guia aberto o fecha, para não reaparecer depois', async () => {
      const { fixture } = await abrir(mestre);
      await screen.findByText('Primeiros passos do Mestre');
      const guia = TestBed.inject(GuiaService);

      fixture.destroy();

      expect(guia.visivel()).toBe(false);
    });
  });
});
