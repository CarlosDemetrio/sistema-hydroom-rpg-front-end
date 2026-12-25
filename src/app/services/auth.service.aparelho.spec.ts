import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { beforeEach, vi } from 'vitest';

import { AuthService } from './auth.service';
import { confirmarSaida } from '@shared/confirmar-saida';

describe('AuthService: o que fica no aparelho', () => {
  let auth: AuthService;
  const usuario = (id: number) => ({ id, nome: 'a', email: 'a@x' });
  const guardar = () => {
    localStorage.setItem('regras:1:7', '{}');
    localStorage.setItem('sessao:1:4', '{}');
    localStorage.setItem('sessao:1:4:acao:a', '{}');
    localStorage.setItem('ficha-completa:1:4', '7');
    localStorage.setItem('tema', 'x');
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    auth.setCurrentUser(usuario(1));
    guardar();
  });

  it('outra pessoa apaga só as regras; a fila de quem era fica guardada, e o Sair dela não a leva', () => {
    auth.setCurrentUser(null);
    auth.setCurrentUser(usuario(2));
    expect(Object.keys(localStorage).sort()).toEqual(['sessao:1:4', 'sessao:1:4:acao:a', 'tema', 'usuarioId']);
    expect(auth.mudancasPorEnviar()).toBe(0);
    auth.logout().subscribe();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/auth/logout')).flush({});
    expect(localStorage.getItem('sessao:1:4:acao:a')).not.toBeNull();
  });

  it('a mesma pessoa voltando (401) não perde nada', () => {
    auth.expirarSessao('/fichas/4');
    auth.setCurrentUser(usuario(1));
    expect(localStorage.getItem('sessao:1:4:acao:a')).not.toBeNull();
  });

  it('sair conta o que falta enviar e apaga', () => {
    expect(auth.mudancasPorEnviar()).toBe(1);
    auth.logout().subscribe();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/auth/logout')).flush({});
    expect(localStorage.getItem('regras:1:7')).toBeNull();
    expect(localStorage.getItem('ficha-completa:1:4')).toBeNull();
    expect(localStorage.getItem('sessao:1:4:acao:a')).toBeNull();
    expect(localStorage.getItem('tema')).toBe('x');
  });

  it('a saída automática guarda a fila', () => {
    auth.logout({ apagar: false }).subscribe();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/auth/logout')).flush({});
    expect(localStorage.getItem('sessao:1:4:acao:a')).not.toBeNull();
  });

  it('só pergunta quando há algo por enviar', () => {
    const confirmacao = { confirm: vi.fn() };
    const sair = vi.fn();
    confirmarSaida(confirmacao as never, 0, sair);
    expect(sair).toHaveBeenCalledTimes(1);
    confirmarSaida(confirmacao as never, 3, sair);
    expect(sair).toHaveBeenCalledTimes(1);
    expect(confirmacao.confirm.mock.calls[0][0].message).toContain('3 mudanças');
  });
});
