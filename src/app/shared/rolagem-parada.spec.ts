import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConnectedOverlayScrollHandler } from '@openng/optimus-ui/dom';
import { Select } from '@openng/optimus-ui/select';

import { ignorarRolagemParada } from './rolagem-parada';

@Component({
  imports: [Select],
  template: `<div id="caixa" style="overflow: auto"><p-select [options]="['a', 'b']" appendTo="body" /></div>`,
})
class Tela {}

const rolar = (alvo: EventTarget) => alvo.dispatchEvent(new Event('scroll'));

describe('Rolagem sem sair do lugar', () => {
  let caixa: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;
  let vigia: ConnectedOverlayScrollHandler;

  beforeEach(() => {
    ignorarRolagemParada();
    caixa = document.createElement('div');
    caixa.style.overflow = 'auto';
    caixa.innerHTML = '<button>campo</button>';
    document.body.append(caixa);
    caixa.scrollTop = 1477;
    fechar = vi.fn();
    vigia = new ConnectedOverlayScrollHandler(caixa.firstElementChild, fechar);
    vigia.bindScrollListener();
  });

  afterEach(() => {
    vigia.destroy();
    caixa.remove();
  });

  it('aviso do navegador com a caixa parada não fecha a lista', () => {
    rolar(caixa);
    rolar(caixa);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('rolar de verdade fecha, nos dois sentidos', () => {
    caixa.scrollTop = 1478;
    rolar(caixa);
    expect(fechar).toHaveBeenCalledTimes(1);

    caixa.scrollLeft = 5;
    rolar(caixa);
    expect(fechar).toHaveBeenCalledTimes(2);
  });

  it('reabrir em outra altura compara com a altura nova', () => {
    vigia.unbindScrollListener();
    caixa.scrollTop = 300;
    vigia.bindScrollListener();

    rolar(caixa);
    expect(fechar).not.toHaveBeenCalled();
    caixa.scrollTop = 1477;
    rolar(caixa);
    expect(fechar).toHaveBeenCalledTimes(1);
  });

  it('depois de fechada, não ouve mais a rolagem', () => {
    vigia.unbindScrollListener();
    caixa.scrollTop = 0;
    rolar(caixa);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('instalar de novo não duplica o aviso', () => {
    ignorarRolagemParada();
    vigia.unbindScrollListener();
    vigia.bindScrollListener();
    caixa.scrollTop = 10;
    rolar(caixa);
    expect(fechar).toHaveBeenCalledTimes(1);
  });

  describe('rolagem da página: o PrimeNG não ouve a janela', () => {
    let doTopo: ConnectedOverlayScrollHandler;
    let fecharDoTopo: ReturnType<typeof vi.fn>;
    let botao: HTMLButtonElement;
    let noAlto: number;
    let rolado: number;

    beforeEach(() => {
      botao = document.createElement('button');
      document.body.append(botao);
      rolado = 0;
      noAlto = 10;
      vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => rolado);
      botao.getBoundingClientRect = () => ({ left: 300, top: noAlto }) as DOMRect;
      fecharDoTopo = vi.fn();
      doTopo = new ConnectedOverlayScrollHandler(botao, fecharDoTopo);
      doTopo.bindScrollListener();
    });

    afterEach(() => {
      doTopo.destroy();
      botao.remove();
      vi.restoreAllMocks();
    });

    it('botão que anda junto com a página leva o menu: não fecha', () => {
      rolado = 300;
      noAlto = 10 - 300;
      rolar(window);
      expect(fecharDoTopo).not.toHaveBeenCalled();
    });

    it('botão grudado no topo deixaria o menu para trás: fecha, nos dois sentidos', () => {
      rolado = 50;
      rolar(window);
      expect(fecharDoTopo).toHaveBeenCalledTimes(1);

      rolado = -50;
      rolar(window);
      expect(fecharDoTopo).toHaveBeenCalledTimes(2);
    });

    it('mudar a largura e o botão sair do lugar fecha; só a altura (teclado do celular), não', () => {
      noAlto = 200;
      window.dispatchEvent(new Event('resize'));
      expect(fecharDoTopo).not.toHaveBeenCalled();

      vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(600);
      window.dispatchEvent(new Event('resize'));
      expect(fecharDoTopo).toHaveBeenCalledTimes(1);
    });

    it('depois de fechado, não ouve mais a janela', () => {
      doTopo.unbindScrollListener();
      rolado = 500;
      rolar(window);
      expect(fecharDoTopo).not.toHaveBeenCalled();
    });
  });

  it('a lista do PrimeNG fica aberta com a caixa parada e fecha quando ela rola', () => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
    const tela = TestBed.createComponent(Tela);
    document.body.append(tela.nativeElement);
    tela.detectChanges();
    const lista = tela.debugElement.query((e) => e.componentInstance instanceof Select).componentInstance as Select;
    const minhaCaixa = tela.nativeElement.querySelector('#caixa') as HTMLElement;
    lista.show();
    tela.detectChanges();
    lista.overlayViewChild!.bindListeners();

    rolar(minhaCaixa);
    expect(lista.overlayVisible).toBe(true);

    minhaCaixa.scrollTop = 40;
    rolar(minhaCaixa);
    expect(lista.overlayVisible).toBe(false);
    tela.destroy();
  });
});
