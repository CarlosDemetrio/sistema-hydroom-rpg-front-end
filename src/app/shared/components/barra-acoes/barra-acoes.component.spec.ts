/** Inputs via nó ɵSIGNAL: em JIT o input() não aceita binding (ver base-config-table.spec). */
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fireEvent } from '@testing-library/angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AcaoBarra, BarraAcoesComponent } from './barra-acoes.component';
import { TelaCelular } from './tela-celular.service';

const acao = (extra: Partial<AcaoBarra> = {}): AcaoBarra => ({
  id: 'nova-ficha',
  rotulo: 'Nova ficha',
  icone: 'pi pi-plus',
  executar: vi.fn(),
  ...extra,
});

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

function montar(inputs: { principal: AcaoBarra; secundaria?: AcaoBarra; mais?: AcaoBarra[] }) {
  const fixture = TestBed.createComponent(BarraAcoesComponent);
  Object.entries(inputs).forEach(([nome, valor]) => definir(fixture.componentInstance, nome, valor));
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  return fixture;
}

const el = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;
const botoes = (fixture: ComponentFixture<unknown>) => [...el(fixture).querySelectorAll('button')];
const porTexto = (texto: string, raiz: ParentNode = document) =>
  [...raiz.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)!;
const barra = (fixture: ComponentFixture<unknown>) => el(fixture).querySelector<HTMLElement>('[role="region"]')!;

describe('BarraAcoesComponent', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });

  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    document.body.classList.remove('p-overflow-hidden');
    document.documentElement.style.removeProperty('--barra-acoes-altura');
  });

  it('mostra o texto da principal e executa uma vez no toque', () => {
    const principal = acao();
    const fixture = montar({ principal });

    expect(barra(fixture).getAttribute('aria-label')).toBe('Ações da tela');
    porTexto('Nova ficha').click();

    expect(principal.executar).toHaveBeenCalledTimes(1);
    expect(el(fixture).querySelector('i.pi-plus')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('sem secundária e sem "mais", é um botão só', () => {
    const fixture = montar({ principal: acao() });

    expect(botoes(fixture)).toHaveLength(1);
    expect(porTexto('Mais')).toBeUndefined();
  });

  it('secundária vem antes da principal', () => {
    const fixture = montar({ principal: acao(), secundaria: acao({ id: 'curar', rotulo: 'Curar' }) });

    expect(botoes(fixture).map((b) => b.textContent?.trim())).toEqual(['Curar', 'Nova ficha']);
  });

  it('desabilitada continua visível, não executa e diz o motivo', () => {
    const principal = acao({ desabilitada: 'Sem pontos suficientes' });
    montar({ principal });
    const botao = porTexto('Nova ficha');

    botao.click();

    expect(botao.disabled).toBe(true);
    expect(principal.executar).not.toHaveBeenCalled();
    const motivo = document.getElementById(botao.getAttribute('aria-describedby')!);
    expect(motivo?.textContent).toContain('Sem pontos suficientes');
  });

  it('"Mais" lista em texto, com o perigo por último; escolher fecha e executa', async () => {
    const restaurar = acao({ id: 'restaurar', rotulo: 'Restaurar tudo' });
    const excluir = acao({ id: 'excluir', rotulo: 'Excluir', perigo: true });
    const fixture = montar({ principal: acao(), mais: [excluir, restaurar] });
    const mais = porTexto('Mais');
    expect(mais.getAttribute('aria-haspopup')).toBe('dialog');
    expect(mais.getAttribute('aria-expanded')).toBe('false');

    mais.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('.p-drawer')).toBeTruthy());
    fixture.detectChanges();

    const gaveta = document.querySelector('.p-drawer')!;
    expect(gaveta.textContent).toContain('Mais ações');
    const itens = [...gaveta.querySelectorAll('.p-drawer-content button')].map((b) => b.textContent?.trim());
    expect(itens).toEqual(['Restaurar tudo', 'Excluir']);
    expect(mais.getAttribute('aria-expanded')).toBe('true');

    porTexto('Restaurar tudo', gaveta).click();
    fixture.detectChanges();

    expect(restaurar.executar).toHaveBeenCalledTimes(1);
    expect(mais.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(mais);
  });

  it('escolher a única ação de "Mais", que então some, não deixa máscara nem trava', async () => {
    const limpar = acao({
      id: 'limpar',
      rotulo: 'Limpar filtros',
      executar: () => definir(fixture.componentInstance, 'mais', []),
    });
    const fixture: ComponentFixture<BarraAcoesComponent> = montar({ principal: acao(), mais: [limpar] });
    porTexto('Mais').click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(porTexto('Limpar filtros')).toBeTruthy());

    porTexto('Limpar filtros').click();
    fixture.detectChanges();

    expect(porTexto('Mais')).toBeUndefined();
    await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull());
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false);
  });

  it('esconde com o teclado aberto, não em caixa de marcar, e volta ao sair', () => {
    vi.useFakeTimers();
    const fixture = montar({ principal: acao() });
    const texto = document.body.appendChild(document.createElement('input'));
    const caixa = document.body.appendChild(document.createElement('input'));
    caixa.type = 'checkbox';
    const escondida = () => {
      fixture.detectChanges();
      return barra(fixture).classList.contains('escondida');
    };

    caixa.focus();
    expect(escondida()).toBe(false);

    texto.focus();
    expect(escondida()).toBe(true);

    texto.blur();
    vi.advanceTimersByTime(149);
    expect(escondida()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(escondida()).toBe(false);
  });

  it('a gaveta "Mais" é um diálogo modal e o foco vai ao primeiro item habilitado', async () => {
    const travado = acao({ id: 'a', rotulo: 'Travado', desabilitada: 'Sem saldo' });
    const livre = acao({ id: 'b', rotulo: 'Livre' });
    const fixture = montar({ principal: acao(), mais: [travado, livre] });

    porTexto('Mais').click();
    fixture.detectChanges();

    await vi.waitFor(() => expect(document.activeElement).toBe(porTexto('Livre')));
    const gaveta = document.querySelector('.p-drawer')!;
    expect(gaveta.getAttribute('role')).toBe('dialog');
    expect(gaveta.getAttribute('aria-modal')).toBe('true');
    expect(gaveta.getAttribute('aria-label')).toBe('Mais ações');
  });

  it('com as duas desabilitadas, cada motivo diz de qual botão é', () => {
    const fixture = montar({
      principal: acao({ rotulo: 'Comprar', desabilitada: 'Sem pontos' }),
      secundaria: acao({ id: 'conceder', rotulo: 'Conceder', desabilitada: 'Sem insólitus' }),
    });

    const motivos = [...el(fixture).querySelectorAll('.motivo')].map((m) => m.textContent?.trim());

    expect(motivos).toEqual(['Conceder: Sem insólitus', 'Comprar: Sem pontos']);
  });

  describe('teclado fechado pelo botão do Android (o foco fica no campo)', () => {
    function tecladoFalso() {
      const tela = Object.assign(new EventTarget(), { height: 800, width: 390, scale: 1 });
      vi.stubGlobal('visualViewport', tela);
      return (height: number, width = 390, scale = 1) => {
        Object.assign(tela, { height, width, scale });
        tela.dispatchEvent(new Event('resize'));
      };
    }

    function comCampoFocado() {
      vi.useFakeTimers();
      const redimensionar = tecladoFalso();
      const fixture = montar({ principal: acao() });
      const campo = document.body.appendChild(document.createElement('input'));
      campo.focus();
      const escondida = () => {
        vi.advanceTimersByTime(150);
        fixture.detectChanges();
        return barra(fixture).classList.contains('escondida');
      };
      return { redimensionar, campo, escondida };
    }

    it('a barra volta quando o teclado fecha e some quando reabre', () => {
      const { redimensionar, campo, escondida } = comCampoFocado();
      redimensionar(480);
      expect(escondida()).toBe(true);

      redimensionar(800);
      expect(document.activeElement).toBe(campo);
      expect(escondida()).toBe(false);

      redimensionar(480);
      expect(escondida()).toBe(true);
    });

    it('zoom, barra do navegador e rotação não contam como fechar o teclado', () => {
      const { redimensionar, escondida } = comCampoFocado();
      redimensionar(480);

      redimensionar(240, 195, 2);
      redimensionar(530);
      expect(escondida()).toBe(true);

      redimensionar(800, 844);
      expect(escondida()).toBe(true);
    });
  });

  it('campo em foco sem o teclado abrir: a barra volta sozinha (FE-111)', () => {
    vi.useFakeTimers();
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { height: 800, width: 390, scale: 1 }));
    const fixture = montar({ principal: acao() });
    const campo = document.body.appendChild(document.createElement('input'));
    const escondida = () => {
      fixture.detectChanges();
      return barra(fixture).classList.contains('escondida');
    };

    campo.focus();
    expect(escondida()).toBe(true);
    vi.advanceTimersByTime(1200);
    expect(escondida()).toBe(false);
  });

  it('volta mesmo se o campo sumir sem avisar que perdeu o foco', () => {
    vi.useFakeTimers();
    const fixture = montar({ principal: acao() });
    const texto = document.body.appendChild(document.createElement('textarea'));
    texto.focus();
    fixture.detectChanges();
    // iOS e Safari não disparam focusout quando o campo é removido
    texto.addEventListener('focusout', (e) => e.stopImmediatePropagation());
    const parar = (e: Event) => e.stopImmediatePropagation();
    window.addEventListener('focusout', parar, true);
    texto.remove();
    window.removeEventListener('focusout', parar, true);

    fireEvent.pointerUp(document.body);
    vi.advanceTimersByTime(150);
    fixture.detectChanges();

    expect(barra(fixture).classList.contains('escondida')).toBe(false);
  });

  it('a altura reservada é a da maior barra viva, e some com a última', () => {
    const medidas = new Map<Element, () => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly aoMudar: () => void) {}
        observe(alvo: Element, opcoes?: ResizeObserverOptions) {
          // O recuo muda com as abas e a área segura: vigiar só o miolo não avisa
          if (opcoes?.box === 'border-box') medidas.set(alvo, this.aoMudar);
        }
        disconnect = vi.fn();
      },
    );
    const medir = (fixture: ComponentFixture<unknown>, altura: number) => {
      Object.defineProperty(barra(fixture), 'offsetHeight', { value: altura, configurable: true });
      medidas.get(barra(fixture))!();
    };
    const variavel = () => document.documentElement.style.getPropertyValue('--barra-acoes-altura');

    const baixa = montar({ principal: acao() });
    const alta = montar({ principal: acao() });
    medir(baixa, 56);
    medir(alta, 104);
    expect(variavel()).toBe('104px');

    alta.destroy();
    expect(variavel()).toBe('56px');
    baixa.destroy();
    expect(variavel()).toBe('');
  });
});

describe('TelaCelular', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('muda quando o matchMedia avisa (rotação)', () => {
    const ouvintes = new Map<string, (e: { matches: boolean }) => void>();
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: false,
      addEventListener: (_: string, ouvir: (e: { matches: boolean }) => void) => ouvintes.set(consulta, ouvir),
      removeEventListener: vi.fn(),
    }));
    const tela = TestBed.inject(TelaCelular);
    expect(tela.celular()).toBe(false);

    ouvintes.get('(max-width: 767.98px), (pointer: coarse) and (max-height: 500px)')!({ matches: true });

    expect(tela.celular()).toBe(true);
    expect(tela.deitado()).toBe(false);
  });

  it('sem matchMedia, é computador', () => {
    vi.stubGlobal('matchMedia', undefined);

    expect(TestBed.inject(TelaCelular).celular()).toBe(false);
  });
});
