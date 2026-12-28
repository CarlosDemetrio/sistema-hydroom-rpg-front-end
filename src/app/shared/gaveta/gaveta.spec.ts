import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Component, signal } from '@angular/core';
import { SelectModule } from 'primeng/select';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOLTAR_FECHA } from '../voltar-fecha/voltar-fecha';
import { GAVETA } from './gaveta';

@Component({
  // Como nas telas: as duas diretivas na mesma gaveta, nesta ordem
  imports: [VOLTAR_FECHA, GAVETA, SelectModule],
  template: `
    <main id="conteudo"></main>
    @if (botao()) {
      <button id="abre" (click)="aberta.set(true)">abrir</button>
    }
    <input id="campo" />
    @if (tela()) {
      <p-drawer [visible]="aberta()" (visibleChange)="aberta.set($event)" [blockScroll]="true"><a id="item" href="#">menu</a><p-select [options]="['um', 'dois']" appendTo="body" /></p-drawer>
    }
    <p-drawer [visible]="outra()">outra</p-drawer>
  `,
})
class TelaComGaveta {
  readonly tela = signal(true);
  readonly botao = signal(true);
  readonly aberta = signal(false);
  readonly outra = signal(false);
}

describe('GAVETA', () => {
  const mascaras = () => document.querySelectorAll('.p-drawer-mask').length;
  const travada = () => document.body.classList.contains('p-overflow-hidden');

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('.p-drawer-mask, .dialogo-falso').forEach(e => e.remove());
    document.body.classList.remove('p-overflow-hidden');
  });

  async function abrir() {
    const fixture = TestBed.createComponent(TelaComGaveta);
    await fixture.whenStable();
    fixture.componentInstance.aberta.set(true);
    await vi.waitFor(() => expect(mascaras()).toBe(1));
    expect(travada()).toBe(true);
    return { fixture, tela: fixture.componentInstance };
  }

  it('destruída logo depois de fechar, não deixa máscara nem trava de rolagem', async () => {
    const { fixture, tela } = await abrir();

    tela.aberta.set(false);
    fixture.detectChanges();
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(0);
    expect(travada()).toBe(false);
  });

  it('destruída durante a saída da máscara, também não', async () => {
    const { fixture, tela } = await abrir();

    tela.aberta.set(false);
    await vi.waitFor(() => expect(document.querySelector('.p-overlay-mask-leave-active')).toBeTruthy());
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(0);
    expect(travada()).toBe(false);
  });

  it('não mexe na máscara de outra gaveta aberta', async () => {
    const { fixture, tela } = await abrir();
    tela.outra.set(true);
    await vi.waitFor(() => expect(mascaras()).toBe(2));

    tela.aberta.set(false);
    fixture.detectChanges();
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(1);
  });

  it('com um diálogo aberto, a rolagem continua travada', async () => {
    const { fixture, tela } = await abrir();
    const dialogo = document.body.appendChild(document.createElement('div'));
    dialogo.className = 'dialogo-falso';
    dialogo.setAttribute('data-p-scrollblocker-active', 'true');

    tela.aberta.set(false);
    fixture.detectChanges();
    tela.tela.set(false);
    fixture.detectChanges();

    expect(mascaras()).toBe(0);
    expect(travada()).toBe(true);
  });

  describe('máscara cuja animação não avisa que acabou', () => {
    /** O jsdom não tem `getAnimations`: aqui ela responde o que o navegador diria da saída da máscara. */
    function animacoes(daSaida: Partial<Animation>[]) {
      Element.prototype.getAnimations = function (this: Element) {
        return (this.classList.contains('p-overlay-mask-leave-active') ? daSaida : []) as Animation[];
      };
    }
    afterEach(() => delete (Element.prototype as Partial<Element>).getAnimations);

    it.each([
      ['sem animação', []],
      ['animação já terminada', [{ finished: Promise.resolve() as never }]],
      ['animação interrompida', [{ get finished() { return Promise.reject(new Error('interrompida')) as never; } }]],
    ])('%s: a tela volta a responder', async (_, daSaida) => {
      const { tela } = await abrir();
      animacoes(daSaida);

      tela.aberta.set(false);

      await vi.waitFor(() => expect(mascaras()).toBe(0));
      expect(travada()).toBe(false);
    });

    it('com a animação correndo, a máscara fica até o fim dela', async () => {
      const { tela } = await abrir();
      let acabar = () => undefined as void;
      animacoes([{ finished: new Promise<void>((r) => (acabar = r)) as never }]);

      tela.aberta.set(false);
      await vi.waitFor(() => expect(document.querySelector('.p-overlay-mask-leave-active')).toBeTruthy());
      await new Promise((r) => setTimeout(r, 30));
      expect(mascaras()).toBe(1);

      acabar();
      await vi.waitFor(() => expect(mascaras()).toBe(0));
    });

    it('fechada pelo X, também sai', async () => {
      const { tela } = await abrir();
      animacoes([]);

      document.querySelector<HTMLElement>('.p-drawer-close-button button, button.p-drawer-close-button')!.click();

      expect(tela.aberta()).toBe(false);
      await vi.waitFor(() => expect(mascaras()).toBe(0));
    });
  });

  describe('teclado', () => {
    const el = (id: string) => document.getElementById(id) as HTMLElement;
    const gaveta = () => document.querySelector('.p-drawer');
    const esc = (alvo: EventTarget) =>
      // Sem keyCode nem which, como manda o padrão: o PrimeNG só olha which
      alvo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

    async function abrirPeloBotao({ comFoco = true } = {}) {
      const fixture = TestBed.createComponent(TelaComGaveta);
      document.body.appendChild(fixture.nativeElement);
      await fixture.whenStable();
      if (comFoco) el('abre').focus();
      el('abre').click();
      await vi.waitFor(() => expect(gaveta()?.contains(document.activeElement)).toBe(true));
      return { fixture, tela: fixture.componentInstance };
    }

    it('ao abrir, o foco entra na gaveta, no botão de fechar', async () => {
      await abrirPeloBotao();

      expect(document.activeElement?.closest('.p-drawer-close-button')).toBeTruthy();
    });

    it.each(['dentro da gaveta', 'no body'])('Esc com o foco %s fecha a gaveta e devolve o foco', async (onde) => {
      const { tela } = await abrirPeloBotao();
      if (onde === 'no body') (document.activeElement as HTMLElement).blur();

      esc(document.activeElement!);

      expect(tela.aberta()).toBe(false);
      await vi.waitFor(() => expect(document.activeElement).toBe(el('abre')));
      await vi.waitFor(() => expect(gaveta()).toBeNull());
    });

    it('o Safari não dá foco ao botão tocado: o foco volta a ele mesmo assim', async () => {
      const { tela } = await abrirPeloBotao({ comFoco: false });

      tela.aberta.set(false);

      await vi.waitFor(() => expect(document.activeElement).toBe(el('abre')));
    });

    it('quem já foi para outro campo fica nele', async () => {
      const { fixture, tela } = await abrirPeloBotao();
      el('campo').focus();

      tela.aberta.set(false);
      await fixture.whenStable();
      await new Promise(r => setTimeout(r, 20));

      expect(document.activeElement).toBe(el('campo'));
    });

    it('quem abriu sumiu: o foco vai ao conteúdo', async () => {
      const { tela } = await abrirPeloBotao();
      tela.botao.set(false);

      tela.aberta.set(false);

      await vi.waitFor(() => expect(document.activeElement).toBe(el('conteudo')));
    });

    it('quem abriu está escondido: o foco vai ao conteúdo', async () => {
      const { tela } = await abrirPeloBotao();
      el('abre').checkVisibility = () => false; // o jsdom não calcula layout

      tela.aberta.set(false);

      await vi.waitFor(() => expect(document.activeElement).toBe(el('conteudo')));
    });

    it('com a lista de um select aberta, o Esc fecha só a lista', async () => {
      const { fixture, tela } = await abrirPeloBotao();
      const campo = gaveta()!.querySelector<HTMLElement>('p-select [role="combobox"]')!;
      campo.focus();
      document.querySelector<HTMLElement>('p-select')!.click();
      // O z-index só chega quando a lista começa a aparecer
      await vi.waitFor(() => expect(document.querySelector<HTMLElement>('.p-overlay')?.style.zIndex).toBeTruthy());

      campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      await fixture.whenStable();

      expect(tela.aberta()).toBe(true);
      await vi.waitFor(() => expect(document.querySelector('.p-select-overlay')).toBeNull());

      esc(document.body);
      expect(tela.aberta()).toBe(false);
    });

    it('com um diálogo por cima, o Esc é do diálogo', async () => {
      const { tela } = await abrirPeloBotao();
      const dialogo = document.body.appendChild(document.createElement('div'));
      dialogo.className = 'dialogo-falso p-dialog';
      dialogo.style.zIndex = '99999';

      esc(document.body);

      expect(tela.aberta()).toBe(true);
    });
  });
});
