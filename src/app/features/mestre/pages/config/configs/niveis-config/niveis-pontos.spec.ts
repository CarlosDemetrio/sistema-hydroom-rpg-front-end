/** Níveis e Pontos de vantagem se citam: num lugar se vê o que o nível dá (ONDE-EDITA C11, C12, I5). */
import { TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Type, signal } from '@angular/core';
import { render } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService, MessageService } from 'primeng/api';

import { NiveisConfigComponent } from './niveis-config.component';
import { PontosVantagemConfigComponent } from '../pontos-vantagem-config/pontos-vantagem-config.component';
import { NivelConfigService, PontosVantagemConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { EscadaApiService } from '@core/services/api/escada-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';

const niveis = [1, 2, 3].map((n) => ({
  id: n, jogoId: 10, nivel: n, xpNecessaria: n * 100, pontosAtributo: 3, pontosAptidao: 2,
  limitadorAtributo: 10, permitirRenascimento: false,
}));
const pontos = [{ id: 7, jogoId: 10, nivel: 1, pontosGanhos: 6 }, { id: 8, jogoId: 10, nivel: 3, pontosGanhos: 1 }];

async function montar(tela: Type<unknown>, servico: Type<unknown>, itens: unknown[]) {
  const service = {
    loadItems: vi.fn(() => of(itens)), createItem: vi.fn((d: object) => of({ ...d, id: 99 })),
    updateItem: vi.fn(() => of(itens[0])), deleteItem: vi.fn(() => of(undefined)),
    currentGameId: signal(10), hasCurrentGame: () => true, currentGame: () => ({ id: 10, nome: 'Campanha' }),
  };
  const r = await render(tela, {
    configureTestBed: (tb) => {
      tb.overrideComponent(tela, {
        remove: { imports: [BaseConfigTableComponent, AjudaComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: servico, useValue: service },
      { provide: ConfigApiService, useValue: { listPontosVantagem: () => of(pontos), listNiveis: () => of(niveis) } },
      { provide: EscadaApiService, useValue: { buscar: () => of(null) } },
      { provide: CurrentGameService, useValue: service },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), info: vi.fn(), error: vi.fn() } },
      MessageService, ConfirmationService,
    ],
  });
  return { ...r, comp: r.fixture.componentInstance as any };
}

describe('Níveis e Pontos de vantagem', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('Níveis mostra os pontos de vantagem de cada nível e leva à outra tela', async () => {
    const t = await montar(NiveisConfigComponent, NivelConfigService, niveis);

    expect(t.comp.columns.map((c: any) => c.header)).toContain('Pontos de vantagem');
    expect(t.comp.filteredItems().map((n: any) => n.pontosVantagem)).toEqual(['6 pontos', 'Nenhum', '1 ponto']);
    expect(t.container.innerHTML).toContain('/mestre/config/pontos-vantagem');
    // O que classe e raça dão a mais por nível se edita nelas
    expect(t.container.innerHTML).toContain('/mestre/config/classes');
    expect(t.container.innerHTML).toContain('/mestre/config/racas');
  });

  it('Pontos de vantagem mostra o que mais o nível dá e leva a Níveis', async () => {
    const t = await montar(PontosVantagemConfigComponent, PontosVantagemConfigService, pontos);

    expect(t.comp.filteredItems()[0].outrosPontos).toBe('3 atributos · 2 aptidões');
    expect(t.container.innerHTML).toContain('/mestre/config/niveis');
  });

  it('o novo sugere o primeiro nível sem registro, também no "criar e abrir outro"', async () => {
    const t = await montar(PontosVantagemConfigComponent, PontosVantagemConfigService, pontos);

    t.comp.openDrawer();
    expect(t.comp.form.value.nivel).toBe(2);
    t.comp.salvarECriarOutro();
    expect(t.comp.form.value.nivel).toBe(4);
  });

  it('o título do diálogo diz de que nível são os pontos', async () => {
    const t = await montar(PontosVantagemConfigComponent, PontosVantagemConfigService, pontos);

    t.comp.openDrawer();
    expect(t.comp.tituloDoDialogo()).toBe('Novo nível');
    t.comp.openDrawer(pontos[0]);
    expect(t.comp.tituloDoDialogo()).toBe('Editar pontos do nível 1');
  });
});
