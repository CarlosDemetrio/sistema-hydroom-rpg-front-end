/**
 * O "voltar" do celular com o Router e o histórico de verdade (o do jsdom, sem simulação).
 */
import { BrowserPlatformLocation, LocationStrategy, PlatformLocation } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withRouterConfig } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { AutoComplete } from 'primeng/autocomplete';
import { ColorPicker } from 'primeng/colorpicker';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';
import { Menu } from 'primeng/menu';
import { MultiSelect } from 'primeng/multiselect';
import { Popover } from 'primeng/popover';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';

import { OPCOES_DO_ROTEADOR } from '../../roteador.config';
import { VOLTAR_FECHA } from './voltar-fecha';
import { EstrategiaDeRota } from './estrategia-de-rota';
import { VoltarFechaService } from './voltar-fecha.service';

@Component({ template: 'inicio' })
class Inicio {}

@Component({
  imports: [AutoComplete, ColorPicker, Dialog, Drawer, ConfirmDialog, Menu, MultiSelect, Popover, Select, TableModule, VOLTAR_FECHA],
  providers: [ConfirmationService],
  template: `
    <p-dialog header="Um" [visible]="um()" (visibleChange)="um.set($event)">texto</p-dialog>
    <p-dialog header="Dois" [visible]="dois()" (visibleChange)="dois.set($event)">texto</p-dialog>
    <p-drawer [visible]="gaveta()" (visibleChange)="gaveta.set($event)">menu</p-drawer>
    <p-drawer styleClass="enviando" [closable]="false" [visible]="enviando()" (visibleChange)="enviando.set($event)">envio</p-drawer>
    <p-dialog [visible]="editor()" [closable]="false">
      <ng-template #header><button aria-label="Fechar" (click)="pedir()">x</button></ng-template>
      editor
    </p-dialog>
    <p-confirmDialog />
    <button id="abre-menu" (click)="menu.toggle($event)">menu</button>
    <p-menu #menu [popup]="true" [model]="itens" />
    <button id="abre-popover" (click)="ajuda.toggle($event)">?</button>
    <p-popover #ajuda>ajuda</p-popover>
    <p-select [options]="['a', 'b']" />
    <p-multiselect [options]="['a', 'b']" />
    <p-autocomplete [suggestions]="['a', 'b']" [typeahead]="false" [multiple]="true" [completeOnFocus]="true" />
    <p-colorpicker />
    <p-table [value]="[1, 2, 3]" [paginator]="true" [rows]="2" [rowsPerPageOptions]="[2, 5]" />
    <p-dialog header="Com lista" [visible]="comLista()" (visibleChange)="comLista.set($event)">
      <p-select class="dentro" [options]="['a', 'b']" />
    </p-dialog>
  `,
})
class Tela {
  um = signal(false);
  dois = signal(false);
  gaveta = signal(false);
  enviando = signal(false);
  editor = signal(false);
  comLista = signal(false);
  /** Entradas de sobreposição no histórico na hora em que o comando rodou */
  comandos: number[] = [];
  itens = [{ label: 'Item', command: (): void => void this.comandos.push(window.history.state?.sobreposto ?? 0) }];
  pedidos = 0;
  recusas = 0;

  private readonly confirmacao = inject(ConfirmationService);

  pedir(): void {
    this.pedidos++;
    this.confirmacao.confirm({ message: 'Descartar?', reject: () => this.recusas++ });
  }
}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Raiz {}

beforeAll(() => {
  // O jsdom não tem o que as listas do PrimeNG usam ao abrir
  Element.prototype.scrollIntoView ??= () => undefined;
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
});

const esperar = () => new Promise((r) => setTimeout(r, 60));

async function montar() {
  window.history.replaceState(null, '', '/');
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'inicio', component: Inicio },
          { path: 'tela', component: Tela },
          { path: 'outra', component: Inicio },
        ],
        withRouterConfig(OPCOES_DO_ROTEADOR),
      ),
      { provide: PlatformLocation, useClass: BrowserPlatformLocation },
      { provide: LocationStrategy, useClass: EstrategiaDeRota },
    ],
  });
  const raiz = TestBed.createComponent(Raiz);
  const router = TestBed.inject(Router);
  router.initialNavigation();
  const assentar = async () => {
    for (let i = 0; i < 3; i++) {
      await esperar();
      raiz.detectChanges();
    }
  };
  await router.navigateByUrl('/inicio');
  await router.navigateByUrl('/tela');
  await assentar();
  const tela = raiz.debugElement.query((e) => e.componentInstance instanceof Tela)
    .componentInstance as Tela;
  const voltar = async () => {
    window.history.back();
    await assentar();
  };
  const abrir = async (acao: () => void) => {
    acao();
    await assentar();
  };
  const pergunta = () => raiz.debugElement.query((e) => e.componentInstance instanceof ConfirmDialog)
    .componentInstance as ConfirmDialog;
  const tocar = async (seletor: string) => {
    const alvo = document.querySelector<HTMLElement>(seletor)!;
    alvo.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    alvo.click();
    await assentar();
  };
  const de = <T>(tipo: new (...args: never[]) => T, css?: string) =>
    raiz.debugElement.query((e) => e.componentInstance instanceof tipo && (!css || e.nativeElement.classList.contains(css)))
      .componentInstance as T;
  return { tela, router, voltar, abrir, assentar, pergunta, tocar, de, raiz };
}

describe('Voltar do celular', () => {
  it('fecha só o diálogo e o voltar seguinte sai da tela', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.um.set(true));

    await voltar();
    expect(tela.um()).toBe(false);
    expect(router.url).toBe('/tela');

    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('diálogo sobre diálogo fecha um por vez', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.um.set(true));
    await abrir(() => tela.dois.set(true));

    await voltar();
    expect([tela.um(), tela.dois()]).toEqual([true, false]);
    await voltar();
    expect([tela.um(), tela.dois()]).toEqual([false, false]);
    expect(router.url).toBe('/tela');
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('gaveta fecha pelo voltar', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.gaveta.set(true));

    await voltar();
    expect(tela.gaveta()).toBe(false);
    expect(router.url).toBe('/tela');
  });

  // O PrimeNG só tira o fundo no fim da animação, e a tela que sai antes disso o deixava no body
  it.each([
    ['pelo X', (_t: Tela, g: Drawer) => g.close(new Event('click'))],
    ['pela tela', (t: Tela) => t.gaveta.set(false)],
  ])('gaveta fechada %s seguida de troca de tela não deixa o fundo cobrindo a outra', async (_como, fechar) => {
    const { tela, router, abrir, assentar, de, raiz } = await montar();
    await abrir(() => tela.gaveta.set(true));
    expect(document.querySelector('.p-drawer-mask')).not.toBeNull();

    fechar(tela, de(Drawer));
    raiz.detectChanges();
    await router.navigateByUrl('/outra');
    await assentar();

    expect(document.querySelector('.p-drawer-mask')).toBeNull();
  });

  it('diálogo fechado seguido de troca de tela também não deixa fundo', async () => {
    const { tela, router, abrir, assentar, raiz } = await montar();
    await abrir(() => tela.um.set(true));
    expect(document.querySelector('.p-dialog-mask')).not.toBeNull();

    tela.um.set(false);
    raiz.detectChanges();
    await router.navigateByUrl('/outra');
    await assentar();

    expect(document.querySelector('.p-dialog-mask')).toBeNull();
  });

  it('gaveta destruída enquanto fecha não destrava a rolagem do diálogo aberto por baixo', async () => {
    const { tela, router, abrir, assentar, de, raiz } = await montar();
    // O diálogo fica fora da tela que sai, e é a trava dele que tem de sobreviver
    const bloqueio = document.createElement('div');
    bloqueio.setAttribute('data-p-scrollblocker-active', 'true');
    document.body.append(bloqueio);
    await abrir(() => tela.gaveta.set(true));
    de(Drawer).blockScroll = true;
    document.body.classList.add('p-overflow-hidden');

    tela.gaveta.set(false);
    raiz.detectChanges();
    await router.navigateByUrl('/outra');
    await assentar();

    expect(document.querySelector('.p-drawer-mask')).toBeNull();
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true);
    bloqueio.remove();
    document.body.classList.remove('p-overflow-hidden');
  });

  it('gaveta sem X (enviando) não fecha no voltar e mantém o fundo', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.enviando.set(true));

    await voltar();
    await voltar();
    expect(tela.enviando()).toBe(true);
    expect(document.querySelector('.p-drawer-mask, .p-overlay-mask')).not.toBeNull();
    expect(router.url).toBe('/tela');
  });

  it('fechar pelo X não deixa entrada sobrando', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.um.set(true));
    await abrir(() => tela.um.set(false));

    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('navegar com o diálogo aberto toma o lugar da entrada dele', async () => {
    const { tela, router, voltar, abrir, assentar } = await montar();
    await abrir(() => tela.um.set(true));
    await router.navigateByUrl('/outra');
    await assentar();
    expect(router.url).toBe('/outra');

    await voltar();
    expect(router.url).toBe('/tela');
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('sem X próprio, pergunta como o botão de fechar; o voltar seguinte fecha só a pergunta', async () => {
    const { tela, router, voltar, abrir, pergunta } = await montar();
    await abrir(() => tela.editor.set(true));

    await voltar();
    expect(tela.pedidos).toBe(1);
    expect(pergunta().visible).toBe(true);
    expect(tela.editor()).toBe(true);

    await voltar();
    expect(pergunta().visible).toBeFalsy();
    expect(tela.recusas).toBe(1);
    expect(tela.editor()).toBe(true);
    expect(router.url).toBe('/tela');
  });

  it.each([
    ['menu de ações', '#abre-menu', Menu],
    ['ajuda', '#abre-popover', Popover],
    ['lista de escolha', 'p-select', Select],
    ['lista de várias escolhas', 'p-multiselect', MultiSelect],
  ] as const)('%s aberta: o voltar fecha só ela', async (_nome, gatilho, tipo) => {
    const { router, voltar, tocar, de } = await montar();
    const lista = de<Menu | Popover | Select | MultiSelect>(tipo as never);
    await tocar(gatilho);
    expect(lista.overlayVisible).toBe(true);

    await voltar();
    expect(lista.overlayVisible).toBeFalsy();
    expect(router.url).toBe('/tela');
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it.each([
    ['campo de sugestões', AutoComplete],
    ['seletor de cor', ColorPicker],
  ] as const)('%s aberto: o voltar fecha só ele', async (_nome, tipo) => {
    const { router, voltar, abrir, de } = await montar();
    const campo = de<AutoComplete | ColorPicker>(tipo as never);
    await abrir(() => {
      campo.show();
      campo.cd.markForCheck();
    });
    expect(campo.overlayVisible).toBe(true);

    await voltar();
    expect(campo.overlayVisible).toBeFalsy();
    expect(router.url).toBe('/tela');
  });

  it('linhas por página da tabela: o voltar fecha só a lista', async () => {
    const { router, voltar, tocar } = await montar();
    const lista = () => document.querySelector('.p-paginator [role="combobox"]')!.getAttribute('aria-expanded');
    await tocar('.p-paginator .p-select');
    expect(lista()).toBe('true');

    await voltar();
    expect(lista()).toBe('false');
    expect(router.url).toBe('/tela');
  });

  it('lista dentro do diálogo: o voltar fecha só a lista', async () => {
    const { tela, voltar, abrir, tocar, de } = await montar();
    await abrir(() => tela.comLista.set(true));
    await tocar('.p-dialog .p-select');
    const lista = de<Select>(Select, 'dentro');

    await voltar();
    expect([lista.overlayVisible, tela.comLista()]).toEqual([false, true]);
    await voltar();
    expect(tela.comLista()).toBe(false);
  });

  it('fechar a lista por outro caminho não deixa voltar vazio', async () => {
    const { router, voltar, abrir, tocar, de } = await montar();
    await tocar('#abre-menu');
    await abrir(() => de<Menu>(Menu).hide());

    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('trocar de tela com a lista aberta fecha a lista', async () => {
    const { router, assentar, tocar, de } = await montar();
    await tocar('#abre-menu');
    const menu = de<Menu>(Menu);
    const fechar = vi.spyOn(menu, 'hide');

    await router.navigateByUrl('/outra');
    await assentar();
    expect(fechar).toHaveBeenCalled();
  });

  // O navegador do celular pula a entrada criada sem toque: depois do voltar não se cria nenhuma
  it('pergunta aberta pelo voltar não cria entrada nova no histórico', async () => {
    const { tela, router, voltar, abrir, pergunta } = await montar();
    await abrir(() => tela.editor.set(true));
    const criar = vi.spyOn(window.history, 'pushState');

    await voltar();
    expect(pergunta().visible).toBe(true);
    await voltar();
    expect(pergunta().visible).toBeFalsy();
    await voltar();
    expect(pergunta().visible).toBe(true);

    expect(criar).not.toHaveBeenCalled();
    expect(tela.editor()).toBe(true);
    expect(router.url).toBe('/tela');
    criar.mockRestore();
  });

  it.each([
    ['menu de ações', '#abre-menu'],
    ['ajuda', '#abre-popover'],
  ])('%s fechado pelo voltar devolve o foco ao botão', async (_nome, gatilho) => {
    const { voltar, tocar } = await montar();
    const botao = () => document.querySelector<HTMLElement>(gatilho)!;
    await tocar(gatilho);
    (document.activeElement as HTMLElement).blur();

    await voltar();
    expect(document.activeElement).toBe(botao());
  });

  it('(FE-100) devolver a entrada não puxa a página para onde estava quando o menu abriu', async () => {
    const t = await montar();
    window.history.scrollRestoration = 'auto';
    // O navegador guarda o modo na entrada que está aberta na hora de criar a seguinte
    const modos: string[] = [];
    const empurrar = window.history.pushState.bind(window.history);
    const vigia = vi.spyOn(window.history, 'pushState').mockImplementation((...args) => {
      modos.push(window.history.scrollRestoration);
      empurrar(...args);
    });

    await t.tocar('#abre-menu');
    expect(modos).toEqual(['manual']);

    await t.tocar('#abre-menu');
    expect(window.history.state?.sobreposto ?? 0).toBe(0);
    expect(window.history.scrollRestoration).toBe('manual');

    // Saindo da tela, o navegador volta a cuidar da rolagem
    await t.abrir(() => void t.router.navigateByUrl('/outra'));
    expect(window.history.scrollRestoration).toBe('auto');
    vigia.mockRestore();
  });

  it('o comando do menu só roda depois de devolvida a entrada dele', async () => {
    const { tela, voltar, router, tocar } = await montar();
    await tocar('#abre-menu');
    await tocar('.p-menu-item-link');

    expect(tela.comandos).toEqual([0]);
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('(FE-69) toque duplo: o segundo comando, pedido antes de o roteador andar, espera o primeiro', async () => {
    const { tela, router, assentar, tocar } = await montar();
    const servico = TestBed.inject(VoltarFechaService);
    const passo = () => router.navigate(['/tela'], { queryParams: { passo: 3 }, replaceUrl: true });
    const ordem: string[] = [];
    tela.itens[0].command = () => {
      ordem.push('primeiro');
      return void passo();
    };
    await tocar('#abre-menu');
    // O segundo toque cai entre a chegada do popstate e a navegação que o roteador agenda
    window.addEventListener('popstate', () => servico.depois(() => {
      ordem.push('segundo');
      void passo();
    }), { once: true });

    document.querySelector<HTMLElement>('.p-menu-item-link')!.click();
    await assentar();

    expect(ordem).toEqual(['primeiro', 'segundo']);
    expect(window.location.search).toBe('?passo=3');
  });

  it('depois de trocar de tela, o voltar antigo não pede para avançar', async () => {
    const { router, voltar, assentar, tocar, raiz } = await montar();
    const avancar = vi.spyOn(window.history, 'forward');
    await tocar('#abre-menu');
    await voltar();

    await router.navigateByUrl('/inicio');
    await router.navigateByUrl('/tela');
    await assentar();
    const nova = raiz.debugElement.query((e) => e.componentInstance instanceof Tela).componentInstance as Tela;
    nova.um.set(true);
    await assentar();

    expect(avancar).not.toHaveBeenCalled();
    avancar.mockRestore();
  });
});
