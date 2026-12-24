import { signal, ɵresolveComponentResources as resolverRecursos } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { AuthService, UserInfo } from '@services/auth.service';
import { UnauthorizedComponent } from './unauthorized.component';
// @ts-expect-error -- o sufixo ?raw é do Vite e não tem tipos aqui
import template from './unauthorized.component.html?raw';

describe('UnauthorizedComponent', () => {
  const router = { navigate: vi.fn() };
  const usuario = signal<Partial<UserInfo> | null>(null);
  const logout = vi.fn(() => of(null));

  // O Vitest não resolve templateUrl: entrega o template real ao Angular.
  beforeAll(() => resolverRecursos(() => Promise.resolve(template)));

  beforeEach(() => {
    router.navigate.mockClear();
    logout.mockClear();
    usuario.set(null);
    TestBed.configureTestingModule({
      imports: [UnauthorizedComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { currentUser: usuario, logout } },
      ],
    });
  });

  it('"Ir para Home" leva a uma rota que existe', () => {
    TestBed.createComponent(UnauthorizedComponent).componentInstance.goHome();

    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('explica sem supor que a página é só do Mestre', () => {
    const fixture = TestBed.createComponent(UnauthorizedComponent);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Você não tem acesso a esta página neste jogo.');
    expect(texto).not.toContain('mestres');
  });

  it('banido: lê que a conta foi banida, sem falar em jogo, e consegue sair', () => {
    usuario.set({ status: 'BANIDO' });
    const fixture = TestBed.createComponent(UnauthorizedComponent);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;

    expect(tela.textContent).toContain('Sua conta foi banida');
    expect(tela.textContent).not.toContain('neste jogo');
    const botoes = Array.from(tela.querySelectorAll('button'));
    expect(botoes.map(b => b.textContent?.trim())).toEqual(['Sair']);

    botoes[0].click();

    expect(logout).toHaveBeenCalledOnce();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/login']);
  });
});
