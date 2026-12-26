import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FichaItemDetalheDrawerComponent } from './ficha-item-detalhe-drawer.component';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

describe('FichaItemDetalheDrawerComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('o valor de gastar durabilidade volta a 1 ao abrir outro item', () => {
    TestBed.overrideComponent(FichaItemDetalheDrawerComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(FichaItemDetalheDrawerComponent).componentInstance as any;
    definir(c, 'item', { id: 1 });
    c.decrementoValue.set(7);
    definir(c, 'item', { id: 1, duracaoAtual: 3 });
    expect(c.decrementoValue()).toBe(7);
    definir(c, 'item', { id: 2 });
    expect(c.decrementoValue()).toBe(1);
  });
});

describe('FichaItemDetalheDrawerComponent: imagem e descrição', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as any;
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  async function abrir(extra: Record<string, unknown>) {
    const fixture = TestBed.createComponent(FichaItemDetalheDrawerComponent);
    definir(fixture.componentInstance, 'item', {
      id: 1, nome: 'Espada', quantidade: 1, peso: 1, pesoEfetivo: 1, duracaoPadrao: null, ...extra,
    });
    definir(fixture.componentInstance, 'isMestre', false);
    definir(fixture.componentInstance, 'podeEditar', false);
    fixture.componentInstance.visivel.set(true);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(DetalheCadastroComponent)).nativeElement as HTMLElement;
  }

  it('com imagem e descrição', async () => {
    const detalhe = await abrir({ descricao: 'Ferro antigo', imagem: { url: '/img/1', urlMiniatura: '/m' } });
    expect(detalhe.querySelector('img')!.getAttribute('src')).toBe('/img/1');
    expect(detalhe.textContent).toContain('Ferro antigo');
  });

  it('sem imagem: nada no lugar', async () => {
    const detalhe = await abrir({});
    expect(detalhe.querySelector('img')).toBeNull();
    expect(detalhe.style.display).toBe('none');
  });
});

describe('FichaItemDetalheDrawerComponent: o nome do botão de gastar', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as any;
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it.each([
    ['escudo', { consumivel: false, isCustomizado: false }, 'Gastar 1'],
    ['poção do catálogo', { consumivel: true, isCustomizado: false }, 'Usar'],
    ['item customizado', { consumivel: true, isCustomizado: true }, 'Gastar 1'],
  ])('%s', async (_, extra, rotulo) => {
    const fixture = TestBed.createComponent(FichaItemDetalheDrawerComponent);
    definir(fixture.componentInstance, 'item', {
      id: 1, nome: 'Item', quantidade: 2, peso: 1, pesoEfetivo: 1, duracaoPadrao: null, ...extra,
    });
    definir(fixture.componentInstance, 'isMestre', false);
    definir(fixture.componentInstance, 'podeEditar', true);
    fixture.componentInstance.visivel.set(true);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const rotulos = [...document.querySelectorAll('[pButtonLabel], .p-button-label')].map((e) => e.textContent!.trim());
    expect(rotulos).toContain(rotulo);
    expect(rotulos).not.toContain(rotulo === 'Usar' ? 'Gastar 1' : 'Usar');
  });
});

describe('FichaItemDetalheDrawerComponent: contorno dos botões ao trocar de item (FE-172)', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as any;
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('consumível, comum e consumível de novo: cada botão acompanha o item', async () => {
    const fixture = TestBed.createComponent(FichaItemDetalheDrawerComponent);
    const mostrar = async (id: number, consumivel: boolean) => {
      definir(fixture.componentInstance, 'item', {
        id, nome: 'Item', quantidade: 2, peso: 1, pesoEfetivo: 1, duracaoPadrao: null, consumivel, isCustomizado: false,
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const contorno = (rotulo: string) =>
      [...document.querySelectorAll('button')]
        .find((b) => b.textContent!.trim() === rotulo)!
        .classList.contains('p-button-outlined');
    definir(fixture.componentInstance, 'isMestre', false);
    definir(fixture.componentInstance, 'podeEditar', true);
    fixture.componentInstance.visivel.set(true);
    document.body.appendChild(fixture.nativeElement);

    await mostrar(1, true);
    expect([contorno('Usar'), contorno('Equipar')]).toEqual([false, true]);

    await mostrar(2, false);
    expect([contorno('Gastar 1'), contorno('Equipar')]).toEqual([true, false]);

    await mostrar(3, true);
    expect([contorno('Usar'), contorno('Equipar')]).toEqual([false, true]);
  });
});
