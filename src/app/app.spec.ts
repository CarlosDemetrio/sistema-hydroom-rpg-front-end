import { ɵresolveComponentResources as resolverRecursos } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { Toast } from 'primeng/toast';
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { App } from './app';
// @ts-expect-error -- o sufixo ?raw é do Vite e não tem tipos aqui
import template from './app.html?raw';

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

  it.each(['info', 'success', 'warn', 'error'])('tem fundo opaco no tipo %s', (tipo) => {
    const estilo = (criarToast().nativeElement as HTMLElement).getAttribute('style') ?? '';

    const fundo = new RegExp(`--p-toast-${tipo}-background:([^;]+)`).exec(estilo)?.[1] ?? '';
    expect(fundo).toContain('var(--app-surface-card)');
    expect(fundo).not.toContain('transparent');
  });
});
