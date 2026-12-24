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

  async function tocarCom(navigationId: number) {
    const botao = await abrirEm('/jogador/fichas/1', true);
    const voltar = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => {});
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    history.replaceState({ navigationId }, '');

    botao!.click();

    return { voltar, navegar };
  }

  it('instalado, com tela anterior no app, volta no histórico', async () => {
    const { voltar, navegar } = await tocarCom(3);

    expect(voltar).toHaveBeenCalledTimes(1);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('aberto direto numa tela de dentro, vai para o início em vez de sair do app', async () => {
    const { voltar, navegar } = await tocarCom(1);

    expect(navegar).toHaveBeenCalledWith(['/']);
    expect(voltar).not.toHaveBeenCalled();
  });

  it.each(['/dashboard', '/jogador/fichas', '/mestre/npcs'])('some nas telas do menu (%s)', async (url) => {
    expect(await abrirEm(url, true)).toBeNull();
  });

  it('não aparece no navegador comum', async () => {
    expect(await abrirEm('/jogador/fichas/1', false)).toBeNull();
  });
});
