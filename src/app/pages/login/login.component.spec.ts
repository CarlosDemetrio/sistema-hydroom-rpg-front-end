import { describe, it, expect, vi, beforeEach } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { LoginComponent } from './login.component';
import { AuthService } from '@services/auth.service';
import { ServidorService } from '@core/services/servidor.service';
import { TextoPreservadoService } from '@core/services/texto-preservado.service';

describe('LoginComponent com o servidor dormindo', () => {
  const estado = signal<'aguardando' | 'pronto' | 'falhou'>('aguardando');
  let acordar: ReturnType<typeof vi.fn>;
  let login: ReturnType<typeof vi.fn>;

  function abrir() {
    TestBed.overrideComponent(LoginComponent, { set: { template: '', templateUrl: undefined } });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    estado.set('aguardando');
    acordar = vi.fn();
    login = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: ServidorService, useValue: { estado, acordar } },
        { provide: AuthService, useValue: { isAuthenticated: () => false, login } },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    });
  });

  it.each([[{ error: 'true' }, true], [{}, false]])('(FE-57) endereço %o: diz que não entrou %s', (query, esperado) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    TestBed.configureTestingModule({ providers: [{ provide: ActivatedRoute, useValue: {} }] });

    expect((abrir() as unknown as { naoEntrou: boolean }).naoEntrou).toBe(esperado);
  });

  it.each([
    [{ error: 'conta_banida' }, false, true],
    [{}, true, true],
    [{ error: 'true' }, false, false],
  ])('(FE-57) endereço %o, bloqueio em uso %s: conta bloqueada %s', (query, emUso, esperado) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    TestBed.overrideProvider(AuthService, { useValue: { isAuthenticated: () => false, login, bloqueada: () => emUso } });
    TestBed.configureTestingModule({ providers: [{ provide: ActivatedRoute, useValue: {} }] });

    expect((abrir() as unknown as { bloqueada: () => boolean }).bloqueada()).toBe(esperado);
  });

  it('(FE-67) o texto preservado some quando a tela de entrada fecha: não passa para outra pessoa', () => {
    const tela = abrir();
    const preservado = TestBed.inject(TextoPreservadoService);
    preservado.texto.set('Pista no poço');
    expect((tela as unknown as { texto: () => string | null }).texto()).toBe('Pista no poço');

    TestBed.resetTestingModule();
    expect(preservado.texto()).toBeNull();
  });

  it('lê o servidor ao abrir e só vai ao Google depois da resposta', () => {
    const tela = abrir();
    expect(acordar).toHaveBeenCalledTimes(1);

    tela.loginWithGoogle();
    TestBed.tick();
    expect(login).not.toHaveBeenCalled();

    estado.set('pronto');
    TestBed.tick();
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('leitura que falha esquece o toque: a releitura sozinha não leva ao Google', () => {
    const tela = abrir();
    tela.loginWithGoogle();
    TestBed.tick();

    estado.set('falhou');
    TestBed.tick();
    estado.set('aguardando');
    TestBed.tick();
    estado.set('pronto');
    TestBed.tick();

    expect(login).not.toHaveBeenCalled();
  });
});
