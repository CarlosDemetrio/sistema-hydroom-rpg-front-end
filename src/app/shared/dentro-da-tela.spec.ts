import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Menu } from 'primeng/menu';

import { manterDentroDaTela } from './dentro-da-tela';

@Component({
  imports: [Menu],
  template: `<button>abrir</button><p-menu [popup]="true" appendTo="body" [model]="[{ label: 'Sair' }]" />`,
})
class Tela {}

/** Área visível de 1479 px numa janela de 1494: a barra de rolagem ocupa o resto */
describe('Menu, lista e balão dentro da tela', () => {
  beforeEach(() => {
    manterDentroDaTela();
    window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1479);
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1494);
  });

  afterEach(() => vi.restoreAllMocks());

  const abrirEm = (esquerda: number) => {
    const tela = TestBed.createComponent(Tela);
    document.body.append(tela.nativeElement);
    tela.detectChanges();
    const menu = tela.debugElement.query((e) => e.componentInstance instanceof Menu).componentInstance as Menu;
    const caixa = document.createElement('div');
    caixa.getBoundingClientRect = () => {
      const x = parseFloat(caixa.style.insetInlineStart);
      return { left: x, right: x + 200 } as DOMRect;
    };
    menu.target = tela.nativeElement.querySelector('button');
    menu.target.getBoundingClientRect = () => ({ left: esquerda, top: 0 }) as DOMRect;
    menu.onOverlayBeforeEnter({ element: caixa } as never);
    const posicao = parseFloat(caixa.style.insetInlineStart);
    tela.destroy();
    caixa.remove();
    return posicao;
  };

  it('o menu que passaria por baixo da barra de rolagem volta para dentro', () => {
    expect(abrirEm(1291)).toBe(1279);
  });

  it('o menu que já cabe fica onde o PrimeNG pôs', () => {
    expect(abrirEm(300)).toBe(300);
  });

  /** Ao abrir, a caixa do PrimeNG ainda tem altura 0: ela cresce com a animação */
  const abrirNaAltura = (topo: number) => {
    const tela = TestBed.createComponent(Tela);
    document.body.append(tela.nativeElement);
    tela.detectChanges();
    const menu = tela.debugElement.query((e) => e.componentInstance instanceof Menu).componentInstance as Menu;
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    const caixa = document.createElement('div');
    const lista = document.createElement('div');
    Object.defineProperty(lista, 'offsetHeight', { value: 150 });
    caixa.append(lista);
    menu.target = tela.nativeElement.querySelector('button');
    menu.target.getBoundingClientRect = () => ({ left: 100, top: topo, bottom: topo + 40 }) as DOMRect;
    menu.onOverlayBeforeEnter({ element: caixa } as never);
    const posicao = parseFloat(caixa.style.top);
    tela.destroy();
    caixa.remove();
    return posicao;
  };

  it('o menu que não cabe embaixo abre para cima do botão', () => {
    expect(abrirNaAltura(700)).toBe(550);
  });

  it('o menu que cabe embaixo continua embaixo', () => {
    expect(abrirNaAltura(300)).not.toBe(150);
  });

  it('receber o foco ao abrir não rola a página, senão o botão sai do lugar', () => {
    const tela = TestBed.createComponent(Tela);
    document.body.append(tela.nativeElement);
    tela.detectChanges();
    const menu = tela.debugElement.query((e) => e.componentInstance instanceof Menu).componentInstance as Menu;
    menu.show({ currentTarget: tela.nativeElement.querySelector('button') });
    const foco = vi.spyOn(HTMLElement.prototype, 'focus');
    tela.detectChanges();
    menu.onOverlayBeforeEnter({ element: document.createElement('div') } as never);

    expect(foco).toHaveBeenCalled();
    expect(foco.mock.calls.every(([opcoes]) => opcoes?.preventScroll)).toBe(true);
    menu.hide();
    tela.destroy();
  });
});
