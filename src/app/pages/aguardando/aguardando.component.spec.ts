import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AguardandoComponent } from './aguardando.component';
import { AuthService, UserInfo } from '@services/auth.service';

const pendente: UserInfo = { nome: 'Nova', email: 'nova@example.com', status: 'PENDENTE' };
const ativo: UserInfo = { id: 5, nome: 'Nova', email: 'nova@example.com', status: 'ATIVO' };

describe('AguardandoComponent', () => {
  let visivel = 'visible';

  beforeEach(() => {
    vi.useFakeTimers();
    visivel = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visivel as DocumentVisibilityState);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function abrir(respostas = () => of(pendente)) {
    const usuario = signal<UserInfo | null>(null);
    const auth = {
      currentUser: usuario,
      getUserInfo: vi.fn(() => respostas()),
      consumirDestino: vi.fn((): string | null => '/jogador/fichas/3'),
      expirarSessao: vi.fn(),
      logout: vi.fn(() => of(null)),
    };
    const { fixture } = await render(AguardandoComponent, {
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    const router = TestBed.inject(Router);
    const porUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    return { fixture, auth, porUrl, navegar };
  }

  it('mostra a espera, o e-mail e as duas saídas', async () => {
    await abrir();

    expect(screen.getByRole('heading', { name: 'Sua conta está aguardando liberação' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Verificar de novo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeTruthy();
  });

  const voltarParaATela = () => document.dispatchEvent(new Event('visibilitychange'));

  it('parada na tela, não consulta: nem um relógio', async () => {
    const { auth } = await abrir();
    expect(auth.getUserInfo).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60 * 60_000);

    expect(auth.getUserInfo).toHaveBeenCalledTimes(1);
  });

  it('ao voltar para a tela, consulta no máximo uma vez a cada 5 min', async () => {
    const { auth } = await abrir();

    vi.advanceTimersByTime(299_000);
    voltarParaATela();
    expect(auth.getUserInfo).toHaveBeenCalledTimes(1);

    visivel = 'hidden';
    vi.advanceTimersByTime(1_000);
    voltarParaATela();
    expect(auth.getUserInfo).toHaveBeenCalledTimes(1);

    visivel = 'visible';
    voltarParaATela();
    voltarParaATela();
    expect(auth.getUserInfo).toHaveBeenCalledTimes(2);
  });

  it('liberada, segue para o destino original e para de conferir', async () => {
    let resposta = pendente;
    const { auth, porUrl, fixture } = await abrir(() => of(resposta));
    resposta = ativo;

    fireEvent.click(screen.getByRole('button', { name: 'Verificar de novo' }));

    expect(auth.consumirDestino).toHaveBeenCalledWith(5);
    expect(porUrl).toHaveBeenCalledWith('/jogador/fichas/3', { replaceUrl: true });
    fixture.destroy();
    vi.advanceTimersByTime(600_000);
    voltarParaATela();
    expect(auth.getUserInfo).toHaveBeenCalledTimes(2);
  });

  it('ainda pendente: o toque em "Verificar de novo" responde na tela', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Verificar de novo' }));
    fixture.detectChanges();

    expect(screen.getByRole('status').textContent).toContain('Ainda não liberada');
  });

  // Recusada ou banida: o servidor encerra a sessão e responde 401
  it('recusada: "Verificar de novo" recebe 401 e leva ao login', async () => {
    let recusada = false;
    const { auth, navegar } = await abrir(() =>
      recusada ? (throwError(() => new HttpErrorResponse({ status: 401 })) as never) : of(pendente));
    recusada = true;

    fireEvent.click(screen.getByRole('button', { name: 'Verificar de novo' }));

    expect(auth.expirarSessao).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/login']);
    expect(auth.consumirDestino).not.toHaveBeenCalled();
  });

  it('sessão vencida vai ao login', async () => {
    let falha = false;
    const { auth, navegar } = await abrir(() =>
      falha ? (throwError(() => new HttpErrorResponse({ status: 401 })) as never) : of(pendente));
    falha = true;

    vi.advanceTimersByTime(300_000);
    voltarParaATela();

    expect(auth.expirarSessao).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/login']);
  });

  it('Sair encerra a sessão e volta ao login', async () => {
    const { auth, navegar } = await abrir();

    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));

    expect(auth.logout).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/login']);
  });
});
