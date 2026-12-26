import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { LoginComponent } from './login.component';
import { ToastService } from '@services/toast.service';
import { AuthService } from '@services/auth.service';
import { ServidorService } from '@core/services/servidor.service';
import { TextoPreservadoService } from '@core/services/texto-preservado.service';

describe('LoginComponent com o servidor sem responder', () => {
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

  const passagem = (tipo: string, persisted: boolean) =>
    window.dispatchEvent(Object.assign(new Event(tipo), { persisted }));

  it.each([['pagehide', true], ['pageshow', true]])(
    '(FE-67) %s: página congelada (indo ou voltando do Google) não guarda o texto', (tipo, persisted) => {
      abrir();
      const preservado = TestBed.inject(TextoPreservadoService);
      preservado.texto.set('Pista no poço');

      passagem(tipo, persisted);
      expect(preservado.texto()).toBeNull();
    });

  it('(FE-67) pageshow da primeira carga não apaga o texto', () => {
    abrir();
    const preservado = TestBed.inject(TextoPreservadoService);
    preservado.texto.set('Pista no poço');

    passagem('pageshow', false);
    expect(preservado.texto()).toBe('Pista no poço');
  });

  it.each([[false, 'ao entrar'], [true, 'ao tentar de novo']])(
    '(FE-67) conta bloqueada %s: avisa para copiar antes, e o texto sai do desenho ao congelar', (bloqueada, quando) => {
      TestBed.overrideProvider(AuthService, {
        useValue: { isAuthenticated: () => false, login, bloqueada: () => bloqueada },
      });
      TestBed.overrideComponent(LoginComponent, {
        set: { templateUrl: undefined, template: readFileSync(resolve(__dirname, 'login.component.html'), 'utf8') },
      });
      TestBed.overrideProvider(ToastService, { useValue: {} });
      TestBed.configureTestingModule({ providers: [{ provide: ToastService, useValue: {} }] });
      TestBed.inject(TextoPreservadoService).texto.set('Pista no poço');
      const fixture = TestBed.createComponent(LoginComponent);
      fixture.detectChanges();
      const tela = () => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
      expect(tela()).toContain(`Copie o texto antes, porque ${quando} ele sai da tela.`);
      expect(tela()).toContain('Pista no poço');

      // Sem esperar o Angular: o navegador congela o que estiver desenhado
      passagem('pagehide', true);
      expect(tela()).not.toContain('Pista no poço');
    });

  it.each([
    ['0CA61796', true], ['abc1', true], ['A1B2C3D4E5F6G7H8', true],
    ['abc', false], ['A1B2C3D4E5F6G7H8I', false], ['0CA6 1796', false], ['<b>oi</b>', false],
    ['ligue-0800', false], ['çãõé', false], ['', false],
  ])('(FE-69) codigo=%s no endereço: mostra %s', (codigo, mostra) => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { queryParamMap: convertToParamMap({ error: 'true', codigo }) } },
    });
    TestBed.overrideProvider(ToastService, { useValue: {} });
    TestBed.overrideComponent(LoginComponent, {
      set: { templateUrl: undefined, template: readFileSync(resolve(__dirname, 'login.component.html'), 'utf8') },
    });
    TestBed.configureTestingModule({
      providers: [{ provide: ActivatedRoute, useValue: {} }, { provide: ToastService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const tela = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

    expect(tela).toContain('Não foi possível entrar.');
    if (mostra) expect(tela).toContain(`Se continuar, passe este código ao administrador: ${codigo}`);
    else expect(tela).not.toContain('passe este código');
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

  it.each([
    ['muitas_tentativas', 'Muitas tentativas de entrar. Espere um minuto e tente de novo.'],
    ['true', 'Não foi possível entrar.'],
    ['<b>coisa-do-endereço</b>', 'Não foi possível entrar.'],
  ])('(FE-172) error=%s no endereço: "%s", sem repetir o que veio nele', (error, frase) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap({ error }) } } });
    TestBed.overrideProvider(ToastService, { useValue: {} });
    TestBed.overrideComponent(LoginComponent, {
      set: { templateUrl: undefined, template: readFileSync(resolve(__dirname, 'login.component.html'), 'utf8') },
    });
    TestBed.configureTestingModule({
      providers: [{ provide: ActivatedRoute, useValue: {} }, { provide: ToastService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const tela = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

    expect(tela).toContain(frase);
    if (error !== 'true') expect(tela).not.toContain(error);
  });
});
