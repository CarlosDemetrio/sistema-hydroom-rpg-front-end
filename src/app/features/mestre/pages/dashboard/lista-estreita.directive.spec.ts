import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ListaEstreitaDirective } from './lista-estreita.directive';

@Component({ imports: [ListaEstreitaDirective], template: '<div appListaEstreita></div>' })
class Tela {}

describe('ListaEstreitaDirective', () => {
  afterEach(() => vi.unstubAllGlobals());

  // Abaixo de 800 px a barra ao lado do número sumia: 0 px a 1024 de tela e 67 px a 1100
  it.each([
    [358, true],
    [704, true],
    [780, true],
    [800, true],
    [860, false],
    [0, false],
  ])('lista com %i px: estreita = %s', (width, esperado) => {
    let medir!: (w: number) => void;
    vi.stubGlobal('ResizeObserver', class {
      constructor(aviso: (e: unknown[]) => void) {
        medir = (w) => aviso([{ contentRect: { width: w } }]);
      }
      observe(): void {}
      disconnect(): void {}
    });
    const tela = TestBed.createComponent(Tela);
    tela.detectChanges();

    medir(width);

    const lista = tela.debugElement.query(By.directive(ListaEstreitaDirective)).injector.get(ListaEstreitaDirective);
    expect(lista.estreita()).toBe(esperado);
  });
});
