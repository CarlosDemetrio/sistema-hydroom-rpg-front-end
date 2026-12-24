import { TestBed } from '@angular/core/testing';

import { desenhos, DESENHOS_ESCAMA } from '@shared/components/tema/desenhos';
import { ThemeService } from './theme.service';

describe('ThemeService: tema e aparência', () => {
  const escuro = () => document.documentElement.classList.contains('app-dark');

  async function novo(): Promise<ThemeService> {
    TestBed.resetTestingModule();
    const servico = TestBed.inject(ThemeService);
    await servico.iniciar();
    TestBed.tick();
    return servico;
  }

  beforeEach(() => {
    localStorage.clear();
    desenhos.set(DESENHOS_ESCAMA);
  });

  it('sem nada guardado, começa em Escama no escuro', async () => {
    const servico = await novo();
    expect(servico.temaId()).toBe('escama');
    expect(servico.isDarkMode()).toBe(true);
  });

  it('escolher Runa e recarregar continua em Runa, com os desenhos dela', async () => {
    await (await novo()).escolherTema('runa');
    desenhos.set(DESENHOS_ESCAMA);

    const depois = await novo();

    expect(depois.temaId()).toBe('runa');
    expect(desenhos().letra).toBeDefined();
  });

  it('valor desconhecido volta para Escama', async () => {
    localStorage.setItem('app-tema', 'cereja');
    expect((await novo()).temaId()).toBe('escama');
  });

  it('claro ou escuro não muda com o tema, nem o tema com claro ou escuro', async () => {
    localStorage.setItem('app-theme', 'light');
    const servico = await novo();
    expect(escuro()).toBe(false);

    await servico.escolherTema('animus');
    expect(servico.isDarkMode()).toBe(false);

    servico.escolherAparencia('escuro');
    TestBed.tick();
    expect(escuro()).toBe(true);
    expect(servico.temaId()).toBe('animus');
  });

  it('"igual ao aparelho" segue o aparelho', async () => {
    const antes = window.matchMedia;
    window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined })) as never;
    const servico = await novo();

    servico.escolherAparencia('aparelho');
    TestBed.tick();

    expect(servico.isDarkMode()).toBe(false);
    expect(localStorage.getItem('app-theme')).toBe('system');
    window.matchMedia = antes;
  });

  it('a cor do navegador acompanha o tema e o modo', async () => {
    document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#000000">');
    const servico = await novo();

    await servico.escolherTema('runa');
    TestBed.tick();

    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#151712');
    document.querySelector('meta[name="theme-color"]')!.remove();
  });
});
