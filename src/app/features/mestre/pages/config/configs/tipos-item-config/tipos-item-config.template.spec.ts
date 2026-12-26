/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { fireEvent, render, screen } from '@testing-library/angular';
import { Component, Input, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { TiposItemConfigComponent } from './tipos-item-config.component';
import { TipoItemConfigService } from '@core/services/business/config/tipo-item-config.service';
import { ToastService } from '@services/toast.service';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

@Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
class BarraStub {
  @Input() principal!: AcaoBarra;
  @Input() mais: AcaoBarra[] = [];
}

/** Só o sinal de celular e o dublê da barra: o JIT não liga input() do filho */
const noCelular = (componente: Type<unknown>) => ({
  providers: [{ provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false), larga: signal(false) } }],
  configureTestBed: (tb: TestBed) =>
    tb.overrideComponent(componente, {
      remove: { imports: [BarraAcoesComponent] },
      add: { imports: [BarraStub] },
    }),
});

async function abrir(loadItems = vi.fn().mockReturnValue(of([])), celular = false, temJogo = true) {
  const extra = celular ? noCelular(TiposItemConfigComponent) : undefined;
  return render(TiposItemConfigComponent, {
    configureTestBed: extra?.configureTestBed,
    providers: [
      ...(extra?.providers ?? []),
      {
        provide: TipoItemConfigService,
        useValue: {
          loadItems,
          currentGameId: () => 10,
          hasCurrentGame: () => temJogo,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
    ],
  });
}

describe('TiposItemConfigComponent — tela', () => {
  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());

  it('o título é o das outras telas de configuração', async () => {
    await abrir();

    const titulo = screen.getByRole('heading', { level: 1, name: 'Tipos de Item' });
    expect(titulo.className).toBe('text-3xl md:text-4xl font-semibold m-0');
  });

  it('o "?" da tela abre o texto pelo toque', async () => {
    const { fixture } = await abrir();

    const aberto = await tocarNaAjuda('config.tipoItem.tela', () => fixture.detectChanges());

    expect(aberto).toContain(AJUDA['config.tipoItem.tela'].texto);
  });

  it('erro de carga oferece tentar de novo e não parece lista vazia', async () => {
    const carga = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of([]));
    const { fixture } = await abrir(carga);

    expect(screen.queryByText(/Nenhum tipo de item cadastrado/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    fixture.detectChanges();

    expect(carga).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Nenhum tipo de item cadastrado/)).toBeTruthy();
  });

  it('o diálogo tem os botões no rodapé', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getAllByRole('button', { name: /Novo Tipo/ })[0]);
    fixture.detectChanges();
    await fixture.whenStable();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Criar Tipo');
    expect(rodape.textContent).toContain('Cancelar');
  });

  const barras = (f: { debugElement: any }) => f.debugElement.queryAll(By.directive(BarraStub));

  it('no celular, o único "Novo Tipo" é o da barra, e ele abre o diálogo', async () => {
    const { fixture } = await abrir(undefined, true);

    expect(screen.queryByRole('button', { name: /Novo Tipo/ })).toBeNull();
    expect(barras(fixture)).toHaveLength(1);
    const barra: BarraStub = barras(fixture)[0].componentInstance;
    expect(barra.principal.rotulo).toBe('Novo Tipo');
    barra.principal.executar();
    fixture.detectChanges();
    expect((fixture.componentInstance as any).dialogVisible()).toBe(true);
  });

  it.each([
    ['sem jogo', vi.fn().mockReturnValue(of([])), false],
    ['com a lista em erro', vi.fn().mockReturnValue(throwError(() => new Error('x'))), true],
  ])('no celular, %s, não há barra', async (_, carga, temJogo) => {
    const { fixture } = await abrir(carga, true, temJogo);

    expect(barras(fixture)).toHaveLength(0);
  });
});
