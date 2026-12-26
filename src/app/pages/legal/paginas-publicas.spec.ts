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
  ])('%o tem o título, o contato e os links', (tipo, titulo, outra) => {
    const tela = desenhar(tipo);

    expect(tela.querySelector('h1')!.textContent).toContain(titulo);
    expect(texto(tela)).toContain(CONTATO);
    expect(destinos(tela)).toContain(outra);
    expect(destinos(tela)).toContain('/');
  });

  it('os termos creditam os autores dos ícones e levam ao site e à licença', () => {
    const tela = desenhar(TermosComponent);

    for (const autor of ['Carl Olsen', 'Caro Asercion', 'DarkZaitzev', 'Delapouite', 'Lorc', 'Lucas', 'Sbed', 'Willdabeast']) {
      expect(texto(tela)).toContain(autor);
    }
    expect(texto(tela)).toContain('fundo removido e a cor alterada');
    expect(destinos(tela)).toContain('https://game-icons.net');
    expect(destinos(tela)).toContain('https://creativecommons.org/licenses/by/3.0/');
  });

  it('a privacidade diz o que sair não apaga e quem mais vê o nome', () => {
    const tela = texto(desenhar(PrivacidadeComponent));

    expect(tela).toContain('as imagens continuam no cache do navegador');
    expect(tela).toContain('Se a sessão apenas vencer, nada disso é apagado');
    expect(tela).toContain('vê o seu nome e a sua foto');
    expect(tela).toContain('inclusive a foto de perfil');
    expect(tela).toContain('qualquer conta liberada vê o seu nome na lista de jogos');
    expect(tela).toContain('Se você pede para entrar em um jogo, o Mestre vê o seu nome');
  });

  it('a privacidade fala das cópias de segurança', () => {
    const tela = texto(desenhar(PrivacidadeComponent));

    expect(tela).toContain('cópia de segurança diária, guardada na Cloudflare (R2)');
    expect(tela).toContain('As cópias antigas não são apagadas automaticamente');
    expect(tela).toContain('Dados apagados podem continuar nas cópias de segurança antigas');
  });

  it('sem JavaScript, o index diz o que é o app e leva às duas páginas', () => {
    const html = readFileSync(resolve(__dirname, '../../../index.html'), 'utf8');
    const semScript = new DOMParser()
      .parseFromString(html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? '', 'text/html').body;

    expect(texto(semScript)).toContain('fichas de RPG de mesa');
    expect(destinos(semScript)).toEqual(['/privacidade', '/termos']);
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
    expect(texto(tela)).not.toContain('Gerencie suas fichas');
    // A apresentação vem depois do cartão de entrar, e vale também no celular
    const apresentacao = tela.querySelector('p-card ~ section')!;
    expect([...apresentacao.querySelectorAll('h3')].map((h) => h.textContent!.trim())).toEqual([
      'O Mestre define as regras',
      'A ficha faz as contas',
      'Mesa em tempo real',
      'No celular',
    ]);
    expect(apresentacao.closest('.hidden')).toBeNull();
    expect(destinos(tela)).toEqual(expect.arrayContaining(['/termos', '/privacidade']));
  });
});
