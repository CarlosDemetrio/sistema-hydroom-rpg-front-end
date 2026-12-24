import { describe, it, expect, vi } from 'vitest';
import { Component, signal } from '@angular/core';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { VoltarInstaladoComponent } from './voltar-instalado.component';
import { InstalarService } from '@core/services/instalar.service';

@Component({ template: '' })
class Vazio {}

describe('VoltarInstaladoComponent', () => {
  async function abrirEm(url: string, instalado: boolean) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Vazio }]),
        { provide: InstalarService, useValue: { instalado: signal(instalado) } },
      ],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(VoltarInstaladoComponent);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('button');
  }

  it('instalado, numa tela de dentro, volta', async () => {
    const botao = await abrirEm('/jogador/fichas/1', true);
    const voltar = vi.spyOn(TestBed.inject(Location), 'back');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate');

    botao!.click();

    // Sem histórico nesta sessão, vai para o início em vez de sair do app
    expect(voltar.mock.calls.length + navegar.mock.calls.length).toBe(1);
  });

  it.each(['/dashboard', '/jogador/fichas', '/mestre/npcs'])('some nas telas do menu (%s)', async (url) => {
    expect(await abrirEm(url, true)).toBeNull();
  });

  it('não aparece no navegador comum', async () => {
    expect(await abrirEm('/jogador/fichas/1', false)).toBeNull();
  });
});
