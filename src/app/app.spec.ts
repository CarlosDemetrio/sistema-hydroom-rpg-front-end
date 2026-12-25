import { ɵresolveComponentResources as resolverRecursos } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { MessageService } from '@openng/optimus-ui/api';
import { Toast } from '@openng/optimus-ui/toast';
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { App } from './app';
import { ESCAMA_PRESET } from './theme/temas/escama';
// @ts-expect-error -- o sufixo ?raw é do Vite e não tem tipos aqui
import template from './app.html?raw';

type Tema = { semantic: { colorScheme: Record<'light' | 'dark', { surface: Record<string, string> }> } };
const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('App — aviso (toast)', () => {
  // O Vitest não resolve templateUrl: entrega o template real ao Angular.
  beforeAll(() => resolverRecursos(url => Promise.resolve(url.endsWith('.html') ? template : '')));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), MessageService],
    });
  });

  function criarToast() {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(Toast));
  }

  it('renderiza a área das rotas', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).toBeTruthy();
  });

  it('aplica o tema escolhido em qualquer tela, mesmo sem o botão de tema', () => {
    localStorage.setItem('app-theme', 'light');
    document.documentElement.classList.add('app-dark');

    TestBed.createComponent(App);
    TestBed.tick();

    expect(document.documentElement.classList.contains('app-dark')).toBe(false);
    localStorage.removeItem('app-theme');
  });

  it('abre no canto superior direito', () => {
    expect((criarToast().componentInstance as Toast).position).toBe('top-right');
  });

  it('não usa as classes de largura antigas', () => {
    const classes = (criarToast().nativeElement as HTMLElement).classList;

    for (const classe of ['w-11', 'md:w-8', 'lg:w-6']) {
      expect(classes.contains(classe)).toBe(false);
    }
  });

  // o info é neutro: a cor de apoio do tema, hex cheio no claro e no escuro (styles.css)
  it.each([
    ['info', 'var(--app-apoio)'],
    ['success', 'var(--app-surface-card)'],
    ['warn', 'var(--app-surface-card)'],
    ['error', 'var(--app-surface-card)'],
  ])('tem fundo opaco no tipo %s', (tipo, base) => {
    const estilo = (criarToast().nativeElement as HTMLElement).getAttribute('style') ?? '';

    const fundo = new RegExp(`--p-toast-${tipo}-background:([^;]+)`).exec(estilo)?.[1] ?? '';
    expect(fundo).toContain(base);
    expect(fundo).not.toContain('transparent');
  });

  // --app-apoio é surface-100 no claro e surface-800 no escuro
  it.each([
    ['claro', 'light', '100', '700'],
    ['escuro', 'dark', '800', '0'],
  ] as const)('o aviso info se lê no tema %s', (_, modo, fundo, texto) => {
    const tons = (ESCAMA_PRESET as unknown as Tema).semantic.colorScheme[modo].surface;
    for (const cor of [tons[fundo], tons[texto]]) expect(cor).toMatch(/^#[0-9A-F]{6}$/i);
    const [maior, menor] = [luz(tons[fundo]), luz(tons[texto])].sort((x, y) => y - x);
    expect((maior + 0.05) / (menor + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});
