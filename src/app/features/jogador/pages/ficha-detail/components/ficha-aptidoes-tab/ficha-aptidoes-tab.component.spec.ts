import { digitarPorCima } from '@shared/digitar-numero.testing';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { Component, Input, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { FichaAptidoesTabComponent } from './ficha-aptidoes-tab.component';
import { AjudaComponent } from '@shared/ajuda';
import { ConfigStore } from '@core/stores/config.store';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { FichaAptidaoResponse } from '@core/models/ficha.model';

@Component({ selector: 'app-ajuda', template: '<span [attr.data-ajuda]="chave"></span>' })
class AjudaStub {
  @Input() chave = '';
}

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, unknown>)[nome] as Record<symbol, any>;
  const no = sinal[SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

for (const nome of ['parcelas', 'total']) {
  Input({ isSignal: true, alias: nome } as Input)(ParcelasComponent.prototype, nome);
}

const aptidao = (id: number, nome: string, total = 3): FichaAptidaoResponse => ({
  id, aptidaoConfigId: id, aptidaoNome: nome, base: 2, sorte: 0, classe: 1, total,
});

const atualizarAptidoes = vi.fn();

async function montar(aptidoes: FichaAptidaoResponse[], configs: unknown[] = [], sorte = false) {
  atualizarAptidoes.mockReset().mockReturnValue(of([]));
  TestBed.overrideComponent(FichaAptidoesTabComponent, {
    remove: { imports: [AjudaComponent] },
    add: { imports: [AjudaStub] },
  });
  const r = await render(FichaAptidoesTabComponent, {
    detectChangesOnRender: false,
    providers: [
      provideNoopAnimations(),
      { provide: ConfigStore, useValue: { aptidoes: signal(configs) } },
      { provide: FichasApiService, useValue: { atualizarAptidoes } },
    ],
  });
  setSignalInput(r.fixture.componentInstance, 'aptidoes', aptidoes);
  setSignalInput(r.fixture.componentInstance, 'fichaId', 42);
  setSignalInput(r.fixture.componentInstance, 'isMestre', sorte);
  setSignalInput(r.fixture.componentInstance, 'podeDarSorte', sorte);
  r.fixture.detectChanges();
  const texto = () => (r.container.textContent ?? '').replace(/\s+/g, ' ');
  const abrir = async () => {
    fireEvent.click(screen.getByRole('button', { name: /ver a/i }));
    r.fixture.detectChanges();
    await r.fixture.whenStable();
  };
  const buscar = (termo: string) => {
    fireEvent.input(r.container.querySelector('input[type="search"]')!, { target: { value: termo } });
    r.fixture.detectChanges();
  };
  return { ...r, texto, abrir, buscar };
}

describe('FichaAptidoesTabComponent', () => {
  it('começa recolhido e diz quantas são', async () => {
    const { container } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Furtividade')]);
    const cabecalho = screen.getByRole('button', { name: /ver as 2 aptidões/i });
    expect(cabecalho.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('table')).toBeNull();
  });

  it('aberto, mostra uma linha por aptidão agrupada pelo tipo do jogo', async () => {
    const { texto, abrir, container } = await montar(
      [aptidao(1, 'Atletismo'), aptidao(2, 'Lábia', 5)],
      [{ id: 1, tipoAptidaoNome: 'Físicas' }],
    );
    await abrir();
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(texto()).toContain('Físicas');
    expect(texto()).toContain('Outras');
    expect(texto()).toContain('base 2 · sorte 0 · classe 1 · outros 2');
  });

  it('sem os tipos carregados não inventa grupo', async () => {
    const { texto, abrir } = await montar([aptidao(1, 'Atletismo')]);
    await abrir();
    expect(texto()).not.toContain('Outras');
  });

  it('a busca ignora acento e maiúscula e avisa quando não acha', async () => {
    const { texto, abrir, buscar } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Lábia')]);
    await abrir();
    buscar('labi');
    expect(texto()).toContain('Lábia');
    expect(texto()).not.toContain('Atletismo');
    buscar('zzz');
    expect(texto()).toContain('Nenhuma aptidão com esse nome');
  });

  it('sem aptidões explica o que falta', async () => {
    const { texto } = await montar([]);
    expect(texto()).toContain('Esta ficha ainda não tem aptidões');
    expect(screen.queryByRole('button', { name: /ver as/i })).toBeNull();
  });

  it('quem não é Mestre não vê o botão de Sorte', async () => {
    const { abrir } = await montar([aptidao(1, 'Atletismo')]);
    await abrir();
    expect(document.querySelector('[aria-label^="Sorte de"]')).toBeNull();
  });

  it('a Sorte manda só a aptidão e a sorte', async () => {
    const { abrir, fixture } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Lábia')], [], true);
    const comp = fixture.componentInstance as any;
    const alteradas = vi.fn();
    comp.aptidoesAlteradas.subscribe(alteradas);
    await abrir();
    fireEvent.click(document.querySelector('[aria-label="Sorte de Lábia"]')!);
    comp.sorte.set(-2);
    comp.gravarSorte();

    expect(atualizarAptidoes).toHaveBeenCalledWith(42, [{ aptidaoConfigId: 2, sorte: -2 }]);
    expect(alteradas).toHaveBeenCalledOnce();
    expect(comp.emEdicao()).toBeNull();
  });

  it('resposta atrasada da Sorte não fecha a que foi aberta depois', async () => {
    const { abrir, fixture } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Lábia')], [], true);
    const comp = fixture.componentInstance as any;
    const resposta = new Subject<unknown[]>();
    atualizarAptidoes.mockReturnValue(resposta);
    await abrir();
    fireEvent.click(document.querySelector('[aria-label="Sorte de Lábia"]')!);
    comp.gravarSorte();
    comp.fecharSorte();
    fireEvent.click(document.querySelector('[aria-label="Sorte de Atletismo"]')!);
    resposta.next([]);

    expect(comp.emEdicao()?.aptidaoNome).toBe('Atletismo');
  });

  it('Sorte fora de −999 a 999 é recusada, com o motivo, e o campo mostra o que vai', async () => {
    const { abrir, fixture } = await montar([aptidao(1, 'Atletismo')], [], true);
    const comp = fixture.componentInstance as any;
    await abrir();
    fireEvent.click(document.querySelector('[aria-label="Sorte de Atletismo"]')!);
    comp.sorte.set(5000);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const campo = document.querySelector<HTMLInputElement>('#sorte-valor')!;
    fireEvent.blur(campo);
    fixture.detectChanges();

    const salvar = screen.getByRole('button', { name: 'Salvar sorte' }) as HTMLButtonElement;
    expect(campo.value.replace(/\D/g, '')).toBe('5000');
    expect(comp.sorte()).toBe(5000);
    expect(salvar.disabled).toBe(true);
    expect(document.body.textContent).toContain('A sorte vai de −999 a 999.');
    comp.gravarSorte();
    expect(atualizarAptidoes).not.toHaveBeenCalled();
  });

  it('tocar no total abre a conta, e a linha mostra o ajuste à parte', async () => {
    const { abrir, fixture, texto } = await montar([aptidao(1, 'Atletismo', 5)]);
    setSignalInput(fixture.componentInstance, 'origens', [{ id: 1, configId: 1, nome: 'Atletismo', total: 5, origens: [
      { origem: 'PONTOS', nome: 'Pontos', valor: 2, insolitus: false, formula: null, atributos: null },
      { origem: 'AJUSTE', nome: 'Bênção', valor: 2, insolitus: false, formula: null, atributos: null },
    ] }]);
    fixture.detectChanges();
    await abrir();
    expect(texto()).toContain('classe 1 · ajuste +2');
    expect(texto()).not.toContain('outros');
    fireEvent.click(document.querySelector('[aria-label="Atletismo: total 5. Ver de onde vem"]')!);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Ajuste do Mestre: Bênção');
  });

  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const r = await montar([{ ...aptidao(2, 'Lábia'), sorte: -100 }], [], true);
    const comp = r.fixture.componentInstance as any;
    const assentar = async () => { r.fixture.detectChanges(); await r.fixture.whenStable(); r.fixture.detectChanges(); };
    await r.abrir();
    fireEvent.click(document.querySelector('[aria-label="Sorte de Lábia"]')!);
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('#sorte-valor')!;
    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect(comp.sorte()).toBe(-50);
  });
});
