import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { desenhos, DESENHOS_ESCAMA } from '@shared/components/tema/desenhos';
import { TEMA_PADRAO, temaPorId } from '../theme/temas';
import { TEMA_ABERTURA, temaDaAbertura, ThemeService } from './theme.service';

describe('ThemeService: tema e aparência', () => {
  const escuro = () => document.documentElement.classList.contains('app-dark');

  /** Como o main.ts: baixa o tema guardado e só então sobe o app. */
  async function novo(): Promise<ThemeService> {
    const { id } = await temaDaAbertura();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: TEMA_ABERTURA, useValue: id }] });
    const servico = TestBed.inject(ThemeService);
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

  it.each([
    ['trava', () => new Promise<never>(() => undefined)],
    ['falha', () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))],
  ])('se o tema guardado %s na abertura, abre em Escama sem esquecer a escolha', async (_caso, carregar) => {
    localStorage.setItem('app-tema', 'runa');
    const espiao = vi.spyOn(temaPorId('runa'), 'carregar').mockImplementation(carregar);

    const tema = await temaDaAbertura(10);

    expect(tema.id).toBe('escama');
    expect(tema.preset).toBe(TEMA_PADRAO.preset);
    expect(localStorage.getItem('app-tema')).toBe('runa');
    espiao.mockRestore();
  });

  it('a cor do navegador é a da faixa de cada tema, no claro e no escuro', async () => {
    document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#000000">');
    const servico = await novo();

    await servico.escolherTema('runa');
    TestBed.tick();

    const cor = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content');
    expect(cor()).toBe('#23261F');
    servico.escolherAparencia('claro');
    TestBed.tick();
    expect(cor()).toBe('#23261F');
    await servico.escolherTema('animus');
    TestBed.tick();
    expect(cor()).toBe('#38184F');
    document.querySelector('meta[name="theme-color"]')!.remove();
  });

  it('(FE-245) anuncia o que a pessoa escolheu, depois de baixar; o da conta e o que falhou, não', async () => {
    const servico = await novo();
    const ouvidas: unknown[] = [];
    servico.escolhida.subscribe((p) => ouvidas.push(p));

    await servico.escolherTema('runa', true);
    servico.escolherAparencia('claro', true);
    const espiao = vi.spyOn(temaPorId('animus'), 'carregar').mockRejectedValue(new TypeError('sem rede'));
    await servico.escolherTema('animus');
    expect(ouvidas).toEqual([]);
    espiao.mockRestore();

    await servico.escolherTema('animus');
    servico.toggleTheme();
    expect(ouvidas).toEqual([{ tema: 'animus' }, { aparencia: 'escuro' }]);
  });
});
