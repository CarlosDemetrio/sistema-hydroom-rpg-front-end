import { describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AvisoVersaoComponent } from './aviso-versao.component';
import { VersaoNovaService } from '@core/services/versao-nova.service';

describe('AvisoVersaoComponent', () => {
  async function abrir(erro: 'pedaco' | 'gravacao' | null) {
    const servico = { erro: signal(erro), tentarNovamente: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: VersaoNovaService, useValue: servico }] });
    const fixture = TestBed.createComponent(AvisoVersaoComponent);
    await fixture.whenStable();
    return { elemento: fixture.nativeElement as HTMLElement, servico };
  }

  it.each([
    ['pedaco', 'Não foi possível abrir a tela.'],
    ['gravacao', 'O que está na tela ainda não foi gravado.'],
  ] as const)('erro de %s: diz o que houve e "Tentar novamente" chama o serviço', async (erro, texto) => {
    const { elemento, servico } = await abrir(erro);

    expect(elemento.querySelector('[role="alert"]')!.textContent).toContain(texto);
    elemento.querySelector('button')!.click();

    expect(servico.tentarNovamente).toHaveBeenCalledTimes(1);
  });

  it('sem erro, não mostra nada', async () => {
    const { elemento } = await abrir(null);

    expect(elemento.textContent?.trim()).toBe('');
  });
});
