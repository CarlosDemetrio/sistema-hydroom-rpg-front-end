import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AptidoesConfigComponent } from './aptidoes-config.component';
import { AptidaoRequisito } from '@core/models/aptidao-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { AptidaoConfigService } from '@core/services/business/config';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';

const agilidade: AptidaoRequisito = { grupo: 1, tipo: 'ATRIBUTO', atributoId: 1, atributoNome: 'Agilidade', valorMinimo: 10 };
const item = (id: number, requisitos?: AptidaoRequisito[]) => ({
  id, jogoId: 1, nome: `Aptidão ${id}`, tipoAptidaoId: 1, tipoAptidaoNome: 'Física', ordemExibicao: id, requisitos,
});

interface Interno {
  requisitos: { (): AptidaoRequisito[]; set(v: AptidaoRequisito[]): void };
  exigenciaComecada: { set(v: boolean): void };
  montarDados(): Record<string, unknown>;
  motivoDoBloqueio(): string | null;
  columns: { field: string }[];
  openDialog(item?: unknown): void;
}

function montar(itens = [item(1, [agilidade])]) {
  const servico = {
    loadItems: () => of(itens), createItem: vi.fn(() => of(item(9))), updateItem: vi.fn(() => of(item(1))),
    deleteItem: vi.fn(), currentGameId: () => 1, hasCurrentGame: () => true,
    currentGameName: () => 'Jogo',
  };
  TestBed.configureTestingModule({
    providers: [
      ConfirmationService,
      { provide: AptidaoConfigService, useValue: servico },
      {
        provide: ConfigApiService,
        useValue: {
          listTiposAptidao: () => of([{ id: 1, nome: 'Física' }]),
          listAtributos: () => of([{ id: 1, nome: 'Agilidade' }]),
          listVantagens: () => of([]), listRacas: () => of([]), listClasses: () => of([]), listNiveis: () => of([]),
        },
      },
      {
        provide: CurrentGameService,
        useValue: { currentGameId: () => 1, hasCurrentGame: () => true, currentGame: () => ({ id: 1, nome: 'Jogo' }) },
      },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
    ],
  });
  const comp = TestBed.runInInjectionContext(() => new AptidoesConfigComponent());
  comp.ngOnInit();
  TestBed.tick();
  return { comp, servico, interno: comp as unknown as Interno };
}

describe('AptidoesConfigComponent: o que a aptidão exige', () => {
  it('salvar sem mexer não manda requisitos', () => {
    const { interno } = montar();
    interno.openDialog(item(1, [agilidade]));
    expect(interno.montarDados()).not.toHaveProperty('requisitos');
  });

  it('tirar todas manda a lista vazia', () => {
    const { interno } = montar();
    interno.openDialog(item(1, [agilidade]));
    interno.requisitos.set([]);
    expect(interno.montarDados()['requisitos']).toEqual([]);
  });

  it('manda só os campos que o servidor recebe', () => {
    const { interno } = montar();
    interno.openDialog();
    interno.requisitos.set([agilidade]);
    expect(interno.montarDados()['requisitos']).toEqual([{ grupo: 1, tipo: 'ATRIBUTO', atributoId: 1, valorMinimo: 10 }]);
  });

  it('criar outro começa vazio', () => {
    const { interno } = montar();
    interno.openDialog(item(1, [agilidade]));
    interno.openDialog();
    expect(interno.requisitos()).toEqual([]);
  });

  it('exigência começada ou excluída bloqueia, com o motivo', () => {
    const { interno } = montar();
    interno.openDialog();
    interno.exigenciaComecada.set(true);
    expect(interno.motivoDoBloqueio()).toBe('Adicione ou cancele a exigência que você começou.');

    interno.exigenciaComecada.set(false);
    interno.requisitos.set([{ ...agilidade, atributoId: 99 }]);
    expect(interno.motivoDoBloqueio()).toBe('Remova a exigência excluída para salvar.');
  });

  it('a coluna "Exige" só existe quando alguma aptidão exige', () => {
    expect(montar([item(1)]).interno.columns.map((c) => c.field)).toEqual(['nome', 'tipoAptidaoNome']);
    TestBed.resetTestingModule();
    expect(montar().interno.columns.map((c) => c.field)).toEqual(['nome', 'tipoAptidaoNome', 'exige']);
  });

  it('recusa do servidor deixa o diálogo aberto, com o que foi montado', () => {
    const { comp, interno, servico } = montar();
    servico.updateItem.mockReturnValue(throwError(() => ({ status: 400 })));
    interno.openDialog(item(1, [agilidade]));
    comp.drawerVisible.set(true);
    interno.requisitos.set([]);

    comp.save();

    expect(servico.updateItem).toHaveBeenCalled();
    expect(comp.drawerVisible()).toBe(true);
    expect(interno.requisitos()).toEqual([]);
  });
});
