import { describe, it, expect, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { LoginComponent } from './login.component';
import { AuthService } from '@services/auth.service';
import { ServidorService } from '@core/services/servidor.service';

describe('LoginComponent com o servidor dormindo', () => {
  it('lê o servidor ao abrir e só vai ao Google depois da resposta', () => {
    const estado = signal<'aguardando' | 'pronto' | 'falhou'>('aguardando');
    const servidor = { estado, acordar: vi.fn() };
    const auth = { isAuthenticated: () => false, login: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: ServidorService, useValue: servidor },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    });
    TestBed.overrideComponent(LoginComponent, { set: { template: '', templateUrl: undefined } });

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    expect(servidor.acordar).toHaveBeenCalledTimes(1);

    fixture.componentInstance.loginWithGoogle();
    TestBed.tick();
    expect(auth.login).not.toHaveBeenCalled();

    estado.set('pronto');
    TestBed.tick();
    expect(auth.login).toHaveBeenCalledTimes(1);
  });
});
