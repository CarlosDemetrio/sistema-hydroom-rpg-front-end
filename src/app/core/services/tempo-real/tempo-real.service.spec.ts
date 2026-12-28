import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, vi } from 'vitest';

import { AuthService } from '@services/auth.service';
import { CLIENTE_ID } from './cliente-id.interceptor';
import { FABRICA_EVENT_SOURCE, TempoRealService } from './tempo-real.service';

class CanalFalso {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn(() => (this.readyState = 2));
  abrir() {
    this.readyState = 1;
    this.onopen?.();
  }
  manda(evento: object) {
    this.onmessage?.({ data: JSON.stringify(evento) });
  }
  cai(readyState = 0) {
    this.readyState = readyState;
    this.onerror?.();
  }
}

function esconder(oculto: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (oculto ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('TempoRealService', () => {
  let canais: CanalFalso[];
  let tempo: TempoRealService;
  let auth: { getUserInfo: ReturnType<typeof vi.fn>; expirarSessao: ReturnType<typeof vi.fn> };
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };
  const atual = () => canais[canais.length - 1];

  beforeEach(() => {
    vi.useFakeTimers();
    canais = [];
    auth = { getUserInfo: vi.fn(() => of({})), expirarSessao: vi.fn() };
    router = { url: '/fichas/4', navigate: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { ...auth, currentUser: signal(null) } },
        { provide: Router, useValue: router },
        { provide: FABRICA_EVENT_SOURCE, useValue: () => (canais.push(new CanalFalso()), atual()) },
      ],
    });
    tempo = TestBed.inject(TempoRealService);
  });

  afterEach(() => {
    tempo.desligar();
    esconder(false);
    vi.useRealTimers();
  });

  function ouvir(fichaId = 4) {
    const partes: string[] = [];
    tempo.ficha(fichaId).subscribe((p) => partes.push(p));
    return partes;
  }

  it('queda e reabertura emitem "tudo" uma vez', () => {
    const partes = ouvir();
    tempo.ligar();
    atual().abrir();
    expect(partes).toEqual([]);
    atual().cai();
    expect(tempo.conectado()).toBe(false);
    vi.advanceTimersByTime(2_000);
    atual().abrir();
    vi.advanceTimersByTime(300);
    expect(partes).toEqual(['tudo']);
    expect(tempo.conectado()).toBe(true);
  });

  it('item recebido muda o que se pode ver nas regras: `segredosMudaram` ouve "itens"', () => {
    const vistos: unknown[] = [];
    tempo.segredosMudaram().subscribe((e) => vistos.push(e.parte));
    tempo.ligar();
    atual().abrir();
    atual().manda({ tipo: 'ficha', jogoId: 1, fichaId: 4, parte: 'itens' });
    atual().manda({ tipo: 'ficha', jogoId: 1, fichaId: 4, parte: 'estado' });
    expect(vistos).toEqual(['itens']);
  });

  it('ignora o evento da própria aba', () => {
    const partes = ouvir();
    tempo.ligar();
    atual().abrir();
    atual().manda({ tipo: 'ficha', jogoId: 1, fichaId: 4, parte: 'estado', origem: CLIENTE_ID });
    atual().manda({ tipo: 'ficha', jogoId: 1, fichaId: 9, parte: 'estado' });
    vi.advanceTimersByTime(300);
    expect(partes).toEqual([]);
  });

  it('10 eventos em 100 ms viram 1', () => {
    const partes = ouvir();
    let listas = 0;
    tempo.doJogo('fichas', 1).subscribe(() => listas++);
    tempo.ligar();
    atual().abrir();
    for (let i = 0; i < 10; i++) {
      atual().manda({ tipo: 'ficha', jogoId: 1, fichaId: 4, parte: 'estado' });
      atual().manda({ tipo: 'fichas', jogoId: 1 });
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(300);
    expect(partes).toEqual(['estado']);
    expect(listas).toBe(1);
  });

  it('espera cada vez mais entre tentativas que não se firmam', () => {
    tempo.ligar();
    for (const espera of [2_000, 5_000, 15_000, 30_000, 30_000]) {
      const antes = canais.length;
      atual().abrir();
      atual().cai();
      vi.advanceTimersByTime(espera - 1);
      expect(canais.length).toBe(antes);
      vi.advanceTimersByTime(1);
      expect(canais.length).toBe(antes + 1);
    }
  });

  it('queda a cada 60 s volta em 2 s', () => {
    tempo.ligar();
    for (let i = 0; i < 3; i++) {
      const antes = canais.length;
      atual().abrir();
      vi.advanceTimersByTime(25_000);
      atual().manda({ tipo: 'pulso' });
      vi.advanceTimersByTime(35_000);
      atual().cai();
      vi.advanceTimersByTime(2_000);
      expect(canais.length).toBe(antes + 1);
    }
  });

  it('60 s sem pulso reabre', () => {
    tempo.ligar();
    atual().abrir();
    vi.advanceTimersByTime(60_000);
    expect(canais.length).toBe(2);
    expect(canais[0].close).toHaveBeenCalled();
  });

  it('escondido há mais de 30 s fecha; ao voltar abre e busca tudo', () => {
    const partes = ouvir();
    tempo.ligar();
    atual().abrir();
    esconder(true);
    vi.advanceTimersByTime(30_000);
    expect(canais[0].close).toHaveBeenCalled();
    esconder(false);
    atual().abrir();
    vi.advanceTimersByTime(300);
    expect(partes).toEqual(['tudo']);
  });

  it('mural é "jogo/mural": não faz reler os dados do jogo', () => {
    let mural = 0;
    let jogo = 0;
    tempo.mural(1).subscribe(() => mural++);
    tempo.doJogo('jogo', 1).subscribe(() => jogo++);
    tempo.ligar();
    atual().abrir();
    atual().manda({ tipo: 'jogo', jogoId: 1, parte: 'mural' });
    atual().manda({ tipo: 'jogo', jogoId: 2, parte: 'mural' });
    vi.advanceTimersByTime(300);
    expect([mural, jogo]).toEqual([1, 0]);
    atual().manda({ tipo: 'jogo', jogoId: 1 });
    vi.advanceTimersByTime(300);
    expect([mural, jogo]).toEqual([1, 1]);
  });

  it('(FE-217A) aviso de mesa: só o jogo pedido; `mesas` diz qual jogo, sem reagir à volta do canal', () => {
    let daMesa = 0;
    let doMural = 0;
    const jogos: number[] = [];
    tempo.mesa(1).subscribe(() => daMesa++);
    tempo.mural(1).subscribe(() => doMural++);
    tempo.mesas().subscribe((id) => jogos.push(id));
    tempo.ligar();
    atual().abrir();
    atual().manda({ tipo: 'mesa', jogoId: 1 });
    atual().manda({ tipo: 'mesa', jogoId: 1 });
    atual().manda({ tipo: 'mesa', jogoId: 2 });
    vi.advanceTimersByTime(300);
    expect([daMesa, doMural, jogos]).toEqual([1, 0, [1, 2]]);
  });

  it('(FE-217D) `voltas` só avisa quando o canal volta depois de um intervalo', () => {
    let voltou = 0;
    tempo.voltas().subscribe(() => voltou++);
    tempo.ligar();
    atual().abrir();
    atual().manda({ tipo: 'mesa', jogoId: 1 });
    expect(voltou).toBe(0);
    window.dispatchEvent(new Event('online'));
    atual().abrir();
    expect(voltou).toBe(1);
  });

  it('desligado não reabre', () => {
    tempo.ligar();
    atual().abrir();
    tempo.desligar();
    window.dispatchEvent(new Event('online'));
    esconder(false);
    vi.advanceTimersByTime(120_000);
    expect(canais.length).toBe(1);
  });

  it('recusado com sessão vencida vai ao login e não insiste', () => {
    auth.getUserInfo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    tempo.ligar();
    atual().cai(2);
    vi.advanceTimersByTime(120_000);
    expect(auth.expirarSessao).toHaveBeenCalledWith('/fichas/4');
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(canais.length).toBe(1);
  });
});
