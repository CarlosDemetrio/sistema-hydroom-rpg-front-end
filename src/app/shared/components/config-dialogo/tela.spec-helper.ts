/**
 * Monta uma tela de configuração com o template real. Ficam de fora os filhos com
 * signal inputs (tabela, ajuda e editor), que não recebem binding em JIT e têm spec próprio.
 */
import { NO_ERRORS_SCHEMA, Type, signal } from '@angular/core';
import { render } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { CampoOrdemComponent } from './dialogo.components';
import { EditorRequisitosComponent } from '@shared/requisitos/editor-requisitos.component';
import { FormulaEditorComponent } from '@shared/components/formula-editor/formula-editor.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { TabelaNpcComponent } from '../../../features/mestre/pages/config/configs/npc-dificuldades-config/tabela-npc.component';
import { ToastService } from '@services/toast.service';

export async function montarTela<C>(
  tela: Type<C>,
  servico: Type<unknown>,
  { itens = [] as unknown[], api = {} as Record<string, unknown> } = {},
) {
  const jogo = signal<number | null>(10);
  const service = {
    loadItems: vi.fn(() => of(itens)),
    createItem: vi.fn((dados: object) => of({ id: 99, ...dados })),
    updateItem: vi.fn(() => of({})),
    deleteItem: vi.fn(() => of(void 0)),
    abrirEdicao: vi.fn(),
    currentGameId: () => jogo(),
    hasCurrentGame: () => jogo() !== null,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  // Níveis e Pontos de vantagem leem um o cadastro do outro
  api['listNiveis'] ??= () => of([]);
  api['listPontosVantagem'] ??= () => of([]);

  const result = await render(tela, {
    configureTestBed: (tb) => {
      tb.overrideComponent(tela, {
        remove: { imports: [AjudaComponent, BaseConfigTableComponent, FormulaEditorComponent, TabelaNpcComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
      tb.overrideComponent(CampoOrdemComponent, {
        remove: { imports: [AjudaComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
      tb.overrideComponent(EditorRequisitosComponent, {
        remove: { imports: [AjudaComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: servico, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: toast },
    ],
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = result.fixture.componentInstance as any;
  const confirmacao = result.fixture.componentRef.injector.get(ConfirmationService);
  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
  };
  const abrir = async (item?: unknown) => {
    comp.openDrawer(item);
    await atualizar();
  };
  /** Digitar no editor de fórmulas: o mesmo evento que ele emite. */
  const escreverFormula = async (formula: string) => {
    result.fixture.debugElement
      .query((el) => el.name === 'app-formula-editor')
      .triggerEventHandler('formulaChange', formula);
    await atualizar();
  };
  return { ...result, comp, jogo, service, toast, confirmacao, abrir, atualizar, escreverFormula };
}

export const texto = () => document.body.textContent ?? '';

export const botao = (rotulo: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent?.trim() === rotulo,
  );

/** O botão principal do rodapé: "Criar <item>" ou "Salvar <item>" */
export const principal = () =>
  [...document.querySelectorAll<HTMLButtonElement>('app-rodape-dialogo button')].at(-1);
