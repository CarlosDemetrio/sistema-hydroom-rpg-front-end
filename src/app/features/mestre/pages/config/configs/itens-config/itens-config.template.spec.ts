/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { fireEvent, render, screen } from '@testing-library/angular';
import { Component, Input, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ItensConfigComponent } from './itens-config.component';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

@Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
class BarraStub {
  @Input() principal!: AcaoBarra;
  @Input() mais: AcaoBarra[] = [];
}

/** Só o sinal de celular e o dublê da barra: o JIT não liga input() do filho */
const noCelular = (componente: Type<unknown>) => ({
  providers: [{ provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } }],
  configureTestBed: (tb: TestBed) =>
    tb.overrideComponent(componente, {
      remove: { imports: [BarraAcoesComponent] },
      add: { imports: [BarraStub] },
    }),
});

async function abrir(loadItems = vi.fn().mockReturnValue(of([])), celular = false, temJogo = true) {
  const vazio = vi.fn().mockReturnValue(of([]));
  const extra = celular ? noCelular(ItensConfigComponent) : undefined;
  const r = await render(ItensConfigComponent, {
    configureTestBed: extra?.configureTestBed,
    providers: [
      ...(extra?.providers ?? []),
      provideRouter([]),
      {
        provide: ItemConfigService,
        useValue: {
          loadItems,
          createItem: vi.fn().mockReturnValue(of({})),
          currentGameId: () => 10,
          hasCurrentGame: () => temJogo,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      {
        provide: ConfigApiService,
        useValue: {
          listRaridadesItem: vazio,
          listTiposItem: vazio,
          listAtributos: vazio,
          listAptidoes: vazio,
          listBonus: vazio,
        },
      },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
    ],
  });
  return { ...r, loadItems };
}

const link = (nome: string) => screen.getAllByRole('link', { name: new RegExp(nome) })[0].getAttribute('href');

describe('ItensConfigComponent — tela', () => {
  beforeAll(() => {
    // O jsdom não tem ResizeObserver, que as abas do PrimeNG usam
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterAll(() => vi.unstubAllGlobals());

  it('jogo vazio diz o que falta e leva até lá', async () => {
    await abrir();

    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
    expect(link('Raridades')).toBe('/mestre/config/raridades-item');
    expect(link('Tipos de Item')).toBe('/mestre/config/tipos-item');
  });

  it('erro de carga oferece tentar de novo e não parece lista vazia', async () => {
    const carga = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of([]));
    const { fixture } = await abrir(carga);

    expect(screen.queryByText('Nenhum item cadastrado')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    fixture.detectChanges();

    expect(carga).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
  });

  it('o diálogo tem os botões no rodapé e o rótulo de durabilidade sem "null"', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Novo Item/ }));
    fixture.detectChanges();
    await fixture.whenStable();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Criar Item');
    expect(rodape.textContent).toContain('Cancelar');
    expect(document.body.textContent).toContain('deixe vazio para indestrutível');
    expect(document.body.textContent).not.toContain('null =');
  });

  const barras = (f: { debugElement: any }) => f.debugElement.queryAll(By.directive(BarraStub));

  it('no celular, o único "Novo Item" é o da barra, e ele abre o diálogo', async () => {
    const { fixture } = await abrir(undefined, true);

    expect(screen.queryByRole('button', { name: /Novo Item/ })).toBeNull();
    expect(barras(fixture)).toHaveLength(1);
    const barra: BarraStub = barras(fixture)[0].componentInstance;
    expect(barra.principal.rotulo).toBe('Novo Item');
    expect(barra.mais).toEqual([]);
    barra.principal.executar();
    fixture.detectChanges();
    expect((fixture.componentInstance as any).dialogVisible()).toBe(true);
  });

  it('no celular, com filtro, "Limpar filtros" vai para "Mais" e não se repete', async () => {
    const { fixture } = await abrir(undefined, true);
    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar item por nome' }), { target: { value: 'zzz' } });
    fixture.detectChanges();

    expect(screen.queryByRole('button', { name: /Limpar filtros/ })).toBeNull();
    const barra: BarraStub = barras(fixture)[0].componentInstance;
    expect(barra.mais.map((a) => a.rotulo)).toEqual(['Limpar filtros']);
    barra.mais[0].executar();
    fixture.detectChanges();
    expect(barra.mais).toEqual([]);
  });

  it.each([
    ['sem jogo', vi.fn().mockReturnValue(of([])), false],
    ['com a lista em erro', vi.fn().mockReturnValue(throwError(() => new Error('x'))), true],
  ])('no celular, %s, não há barra', async (_, carga, temJogo) => {
    const { fixture } = await abrir(carga, true, temJogo);

    expect(barras(fixture)).toHaveLength(0);
  });
});
