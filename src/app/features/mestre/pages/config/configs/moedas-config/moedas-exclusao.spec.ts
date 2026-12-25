/** Excluir moeda em uso: a recusa aparece no diálogo. */
import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { MoedasConfigComponent } from './moedas-config.component';
import { MoedaConfigService } from '@core/services/business/config/moeda-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { MoedaConfig } from '@core/models/moeda-config.model';

const moeda = (id: number, nome: string, relacao: number | null, valorBase: number | null): MoedaConfig => ({
  id, jogoId: 10, nome, cor: '#c0c0c0', ordemExibicao: id, relacao, valorBase,
  precoCatalogo: id === 2, dataCriacao: '', dataUltimaAtualizacao: '',
});

const quatro = [
  moeda(1, 'Bronze', 1, 1),
  moeda(2, 'Prata', 100, 100),
  moeda(3, 'Ouro', 100, 10000),
  moeda(4, 'Joia', 1000, 10000000),
];

async function montar(lista: MoedaConfig[] = quatro) {
  const service = {
    loadItems: vi.fn().mockReturnValue(of(lista)),
    currentGameId: () => 10,
    hasCurrentGame: () => true,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
    createItem: vi.fn().mockReturnValue(of({})),
    updateItem: vi.fn().mockReturnValue(of({})),
    deleteItem: vi.fn().mockReturnValue(of(void 0)),
  };
  const api = {
    criarMoedasPadrao: vi.fn().mockReturnValue(of(quatro)),
    reordenarMoedas: vi.fn().mockReturnValue(of(void 0)),
  };
  const r = await render(MoedasConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(MoedasConfigComponent, {
        remove: { imports: [BaseConfigTableComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: MoedaConfigService, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } },
    ],
  });
  const tela = r.fixture.componentInstance as any;
  return { ...r, tela, service, api };
}

describe('Excluir moeda recusada', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function excluir(status: number) {
    const tela = await montar();
    tela.service.deleteItem.mockReturnValue(throwError(() => new HttpErrorResponse(
      { status, error: { message: 'Não é possível excluir: há saldo nesta moeda.' } })));
    const confirmacao = tela.fixture.componentRef.injector.get(ConfirmationService);
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    tela.tela.confirmDelete(1);
    pergunta.mock.calls[0][0].accept!();
    return pergunta;
  }

  it('mostra o motivo num diálogo que só fecha', async () => {
    const pergunta = await excluir(409);

    expect(pergunta.mock.calls[1][0]).toEqual(expect.objectContaining({
      header: 'A moeda não foi excluída',
      message: 'Não é possível excluir: há saldo nesta moeda.',
      acceptVisible: false,
      rejectLabel: 'Fechar',
    }));
  });

  it('sessão vencida não abre outro diálogo: já vai para o login', async () => {
    expect((await excluir(401)).mock.calls.length).toBe(1);
  });
});
