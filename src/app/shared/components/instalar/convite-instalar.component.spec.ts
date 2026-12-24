import { describe, it, expect, vi } from 'vitest';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ConviteInstalarComponent } from './convite-instalar.component';
import { InstalarService } from '@core/services/instalar.service';

@Component({ template: '' })
class Vazio {}

describe('ConviteInstalarComponent', () => {
  async function abrirEm(url: string, convidar = true) {
    const servico = { convidar: signal(convidar), instalar: vi.fn(), dispensar: vi.fn() };
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: Vazio }]), { provide: InstalarService, useValue: servico }],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(ConviteInstalarComponent);
    fixture.detectChanges();
    return { elemento: fixture.nativeElement as HTMLElement, servico };
  }

  it.each(['/dashboard', '/jogador/fichas', '/jogador/jogos?x=1', '/mestre/jogos'])('convida em %s', async (url) => {
    const { elemento } = await abrirEm(url);

    expect(elemento.textContent).toContain('Instalar no celular');
    expect(elemento.textContent).toContain('Agora não');
  });

  it.each(['/jogador/fichas/1', '/jogador/fichas/criar', '/mestre/fichas/2/edit', '/profile'])(
    'não aparece na ficha, na criação nem no resto (%s)', async (url) => {
      const { elemento } = await abrirEm(url);

      expect(elemento.textContent?.trim()).toBe('');
    });

  it('não aparece quando não há o que convidar', async () => {
    const { elemento } = await abrirEm('/dashboard', false);

    expect(elemento.textContent?.trim()).toBe('');
  });

  it('os dois botões chamam o serviço', async () => {
    const { elemento, servico } = await abrirEm('/dashboard');
    const [instalar, depois] = Array.from(elemento.querySelectorAll('button'));

    instalar.click();
    depois.click();

    expect(servico.instalar).toHaveBeenCalled();
    expect(servico.dispensar).toHaveBeenCalled();
  });
});
