import { describe, it, expect, vi } from 'vitest';
import { Component, signal } from '@angular/core';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { VoltarInstaladoComponent } from './voltar-instalado.component';
import { InstalarService } from '@core/services/instalar.service';
import { VoltarDaTelaDirective } from './voltar-da-tela';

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

  it('o endereço antigo de Habilidades não conta mais como tela do menu', async () => {
    expect(await abrirEm('/jogador/habilidades', true)).not.toBeNull();
  });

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

  it('tela com "Voltar" próprio não ganha o segundo; sem ele, o do cabeçalho volta', async () => {
    @Component({
      imports: [VoltarInstaladoComponent, VoltarDaTelaDirective],
      template: `<app-voltar-instalado />@if (propria()) { <button appVoltarDaTela type="button">Voltar</button> }`,
    })
    class Tela {
      readonly propria = signal(true);
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Vazio }]),
        { provide: InstalarService, useValue: { instalado: signal(true) } },
      ],
    });
    await TestBed.inject(Router).navigateByUrl('/jogador/fichas/1');
    const fixture = TestBed.createComponent(Tela);
    const doCabecalho = () => (fixture.nativeElement as HTMLElement).querySelector('app-voltar-instalado button');
    await fixture.whenStable();

    expect(doCabecalho()).toBeNull();

    fixture.componentInstance.propria.set(false);
    await fixture.whenStable();

    expect(doCabecalho()).not.toBeNull();
  });

  it.each(['/dashboard', '/jogador/fichas', '/mestre/npcs'])('some nas telas do menu (%s)', async (url) => {
    expect(await abrirEm(url, true)).toBeNull();
  });

  it('não aparece no navegador comum', async () => {
    expect(await abrirEm('/jogador/fichas/1', false)).toBeNull();
  });
});
