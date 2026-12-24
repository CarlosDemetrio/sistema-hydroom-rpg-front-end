import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { render, screen, fireEvent } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardComponent } from './dashboard.component';
import { AuthService, UserInfo } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';

const jogo = (jogoId: number, role: 'MESTRE' | 'JOGADOR', statusParticipacao = 'APROVADO') =>
  ({ jogoId, jogoNome: `Campanha ${jogoId}`, roles: [role], statusParticipacao });

describe('DashboardComponent (Home)', () => {
  const router = { navigate: vi.fn(), navigateByUrl: vi.fn() };
  let loadJogos: ReturnType<typeof vi.fn<() => unknown>>;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    router.navigate.mockClear();
    router.navigateByUrl.mockClear();
  });

  async function abrir(usuario: UserInfo, falha = false) {
    const jogos = (usuario.jogos ?? []).map(j => ({
      id: j.jogoId, nome: j.jogoNome, descricao: null, totalParticipantes: 1, ativo: true, meuRole: 'MESTRE' as const,
    }));
    loadJogos = vi.fn(() => {
      if (falha) return throwError(() => new Error('rede'));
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

    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith(destino, { replaceUrl: true });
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

    expect(screen.getByText('Encontre um jogo e peça para entrar')).toBeTruthy();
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
});
