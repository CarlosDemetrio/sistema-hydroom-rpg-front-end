import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginComponent } from '../login/login.component';
import { AuthService } from '@services/auth.service';
import { ServidorService } from '@core/services/servidor.service';
import { CONTATO } from './contato';
import { PrivacidadeComponent } from './privacidade.component';
import { TermosComponent } from './termos.component';

function desenhar(tipo: Type<unknown>) {
  const fixture = TestBed.createComponent(tipo);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const texto = (tela: HTMLElement) => tela.textContent!.replace(/\s+/g, ' ');
const destinos = (tela: HTMLElement) =>
  [...tela.querySelectorAll('a')].map((a) => a.getAttribute('href'));

describe('Páginas públicas (FE-86)', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it.each([
    [PrivacidadeComponent, 'Política de privacidade', '/termos'],
    [TermosComponent, 'Termos de uso', '/privacidade'],
  ])('%o tem o título, o contato a definir e os links', (tipo, titulo, outra) => {
    const tela = desenhar(tipo);

    expect(tela.querySelector('h1')!.textContent).toContain(titulo);
    expect(texto(tela)).toContain(CONTATO);
    expect(destinos(tela)).toContain(outra);
    expect(destinos(tela)).toContain('/');
  });

  it('o contato ainda é só o marcador, sem e-mail de ninguém', () => {
    expect(CONTATO).toBe('[contato a definir]');
  });

  it('a tela de entrada diz o que é o app e leva às duas páginas', () => {
    TestBed.overrideComponent(LoginComponent, {
      set: {
        templateUrl: undefined,
        template: readFileSync(resolve(__dirname, '../login/login.component.html'), 'utf8'),
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: ServidorService, useValue: { estado: () => 'pronto', acordar: vi.fn() } },
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
    const tela = desenhar(LoginComponent);

    expect(texto(tela)).toContain('Fichas de RPG de mesa');
    expect(destinos(tela)).toEqual(expect.arrayContaining(['/termos', '/privacidade']));
  });
});
