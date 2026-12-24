import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { InstalarService } from './instalar.service';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const DENTRO_DE_OUTRO_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300';
const COMPUTADOR = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const DIA = 24 * 60 * 60 * 1000;

describe('InstalarService', () => {
  let instalado = false;

  function abrir(agente: string): InstalarService {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agente);
    TestBed.resetTestingModule();
    const servico = TestBed.inject(InstalarService);
    servico.iniciar();
    return servico;
  }

  function oferecer(resposta: 'accepted' | 'dismissed' = 'accepted') {
    const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: resposta }),
    });
    window.dispatchEvent(evento);
    return evento;
  }

  beforeEach(() => {
    instalado = false;
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: instalado && consulta.includes('standalone') }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('no Android só convida depois que o navegador oferece', () => {
    const servico = abrir(ANDROID);
    expect(servico.modo()).toBeNull();

    const evento = oferecer();

    expect(evento.defaultPrevented).toBe(true);
    expect(servico.modo()).toBe('sistema');
    expect(servico.convidar()).toBe(true);
  });

  it('o toque abre a janela do sistema e, aceita, o convite some', async () => {
    const servico = abrir(ANDROID);
    const evento = oferecer('accepted');

    await servico.instalar();

    expect(evento.prompt).toHaveBeenCalled();
    expect(servico.convidar()).toBe(false);
    expect(servico.modo()).toBeNull();
  });

  it('recusar na janela do sistema vale como "Agora não"', async () => {
    const servico = abrir(ANDROID);
    oferecer('dismissed');
    await servico.instalar();

    oferecer();

    expect(servico.convidar()).toBe(false);
    expect(servico.modo()).toBe('sistema');
  });

  it('navegador que recusa abrir a janela não deixa erro solto', async () => {
    const servico = abrir(ANDROID);
    oferecer().prompt.mockRejectedValue(new Error('NotAllowedError'));

    await expect(servico.instalar()).resolves.toBeUndefined();
    expect(servico.modo()).toBeNull();
  });

  it('"Agora não" esconde o convite por 30 dias, mas não o item do menu', () => {
    const servico = abrir(IPHONE);
    servico.dispensar();
    expect(servico.convidar()).toBe(false);
    expect(servico.modo()).toBe('iphone');

    vi.advanceTimersByTime(29 * DIA);
    expect(abrir(IPHONE).convidar()).toBe(false);

    vi.advanceTimersByTime(2 * DIA);
    expect(abrir(IPHONE).convidar()).toBe(true);
  });

  it('já instalado não oferece nada', () => {
    instalado = true;
    const servico = abrir(IPHONE);

    expect(servico.instalado()).toBe(true);
    expect(servico.modo()).toBeNull();
  });

  it('depois de instalar pelo navegador o convite some, mas a aba continua sendo navegador', () => {
    const servico = abrir(ANDROID);
    oferecer();

    window.dispatchEvent(new Event('appinstalled'));

    expect(servico.modo()).toBeNull();
    expect(servico.convidar()).toBe(false);
    expect(servico.instalado()).toBe(false);
  });

  it('no iPhone, instalar mostra o passo a passo', async () => {
    const servico = abrir(IPHONE);

    await servico.instalar();

    expect(servico.passosAbertos()).toBe(true);
  });

  it.each([DENTRO_DE_OUTRO_APP, ANDROID])('navegador sem como instalar não mostra nada (%s)', (agente) => {
    expect(abrir(agente).modo()).toBeNull();
  });

  it('no computador não convida nem segura a oferta do navegador', () => {
    const servico = abrir(COMPUTADOR);

    const evento = oferecer();

    expect(evento.defaultPrevented).toBe(false);
    expect(servico.modo()).toBeNull();
  });
});
