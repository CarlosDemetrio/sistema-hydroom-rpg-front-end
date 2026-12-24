import { Component, Input, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen } from '@testing-library/angular';

import { FichaAptidoesTabComponent } from './ficha-aptidoes-tab.component';
import { AjudaComponent } from '@shared/ajuda';
import { ConfigStore } from '@core/stores/config.store';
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

const aptidao = (id: number, nome: string, total = 3): FichaAptidaoResponse => ({
  id, aptidaoConfigId: id, aptidaoNome: nome, base: 2, sorte: 0, classe: 1, total,
});

async function montar(aptidoes: FichaAptidaoResponse[], configs: unknown[] = []) {
  TestBed.overrideComponent(FichaAptidoesTabComponent, {
    remove: { imports: [AjudaComponent] },
    add: { imports: [AjudaStub] },
  });
  const r = await render(FichaAptidoesTabComponent, {
    detectChangesOnRender: false,
    providers: [
      provideNoopAnimations(),
      { provide: ConfigStore, useValue: { aptidoes: signal(configs) } },
    ],
  });
  setSignalInput(r.fixture.componentInstance, 'aptidoes', aptidoes);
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
});
