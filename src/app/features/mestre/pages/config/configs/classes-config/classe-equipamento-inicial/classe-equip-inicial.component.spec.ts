/**
 * ClasseEquipInicialComponent — Spec
 *
 * NOTA JIT: Usa overrideTemplate + ɵSIGNAL para input.required() em modo JIT.
 * Foco: separação em obrigatórios/grupos, adicionar/remover equipamento.
 */
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { ClasseEquipInicialComponent } from './classe-equip-inicial.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { ClasseEquipamentoInicial } from '@core/models/classe-equipamento-inicial.model';
import { ItemConfigResumo, PageResponse } from '@core/models/item-config.model';

// ============================================================
// Helpers para input.required() em JIT
// ============================================================

function setSignalInput<T>(component: unknown, inputName: string, value: T): void {
  const signalFn = (component as Record<string, unknown>)[inputName];
  if (signalFn && (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol]) {
    const node = (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol] as {
      applyValueToInputSignal: (node: unknown, v: T) => void;
    };
    node.applyValueToInputSignal(node, value);
  }
}

// ============================================================
// Dados de teste
// ============================================================

const equipObrigatorioMock: ClasseEquipamentoInicial = {
  id: 1, classeId: 10, classeNome: 'Guerreiro',
  itemConfigId: 1, itemConfigNome: 'Espada Longa',
  itemRaridade: 'Comum', itemRaridadeCor: '#9d9d9d',
  itemCategoria: 'ARMA',
  obrigatorio: true, grupoEscolha: null,
  quantidade: 1, dataCriacao: '2024-01-01',
};

const equipGrupo1Mock: ClasseEquipamentoInicial = {
  id: 2, classeId: 10, classeNome: 'Guerreiro',
  itemConfigId: 2, itemConfigNome: 'Machado de Batalha',
  itemRaridade: 'Comum', itemRaridadeCor: '#9d9d9d',
  itemCategoria: 'ARMA',
  obrigatorio: false, grupoEscolha: 1,
  quantidade: 1, dataCriacao: '2024-01-01',
};

const equipGrupo1Mock2: ClasseEquipamentoInicial = {
  id: 3, classeId: 10, classeNome: 'Guerreiro',
  itemConfigId: 3, itemConfigNome: 'Martelo de Guerra',
  itemRaridade: 'Incomum', itemRaridadeCor: '#1eff00',
  itemCategoria: 'ARMA',
  obrigatorio: false, grupoEscolha: 1,
  quantidade: 1, dataCriacao: '2024-01-01',
};

const itemResumoMock: ItemConfigResumo = {
  id: 1, jogoId: 5, nome: 'Espada Longa',
  raridadeId: 1, raridadeNome: 'Comum', raridadeCor: '#9d9d9d',
  tipoId: 1, tipoNome: 'Espada', categoria: 'ARMA',
  peso: 1.5, valor: 50, nivelMinimo: 1,
  propriedades: null, ordemExibicao: 1,
};

const pageItens: PageResponse<ItemConfigResumo> = {
  content: [itemResumoMock],
  totalElements: 1, totalPages: 1, size: 200, number: 0,
};

// ============================================================
// Helpers de mock
// ============================================================

function criarConfigApiMock(equipamentos: ClasseEquipamentoInicial[] = [equipObrigatorioMock, equipGrupo1Mock]) {
  return {
    listEquipamentosIniciais: vi.fn().mockReturnValue(of(equipamentos)),
    addEquipamentoInicial:    vi.fn().mockReturnValue(of(equipObrigatorioMock)),
    removeEquipamentoInicial: vi.fn().mockReturnValue(of(void 0)),
    listItens:                      vi.fn().mockReturnValue(of(pageItens)),
  };
}

function criarToastServiceMock() {
  return {
    success: vi.fn(),
    error:   vi.fn(),
    warning: vi.fn(),
    info:    vi.fn(),
    clear:   vi.fn(),
  };
}

// Template stub mínimo — evita NG0950 de input.required() em JIT
const TEMPLATE_STUB = `
  <div id="equip-inicial-stub">
    @if (loading()) {
      <span id="loading">Carregando...</span>
    }
    @for (e of obrigatorios(); track e.id) {
      <span class="obrigatorio-nome">{{ e.itemConfigNome }}</span>
    }
    @for (g of grupos(); track g.numero) {
      <span class="grupo-numero">Grupo {{ g.numero }}</span>
      @for (e of g.itens; track e.id) {
        <span class="grupo-item">{{ e.itemConfigNome }}</span>
      }
    }
    @if (addDialogVisible()) {
      <div id="dialog-add">Dialog aberto</div>
    }
  </div>
`;

async function renderEquipInicial(
  equipamentos: ClasseEquipamentoInicial[] = [equipObrigatorioMock, equipGrupo1Mock],
  classeId = 10,
  dono: 'classe' | 'raca' = 'classe',
) {
  const configApiMock  = criarConfigApiMock(equipamentos);
  const toastMock      = criarToastServiceMock();

  const result = await render(ClasseEquipInicialComponent, {
    configureTestBed: (tb) => {
      tb.overrideTemplate(ClasseEquipInicialComponent, TEMPLATE_STUB);
    },
    providers: [
      { provide: ConfigApiService, useValue: configApiMock },
      { provide: ToastService,     useValue: toastMock },
      ConfirmationService,
    ],
    detectChangesOnRender: false,
  });

  setSignalInput(result.fixture.componentInstance, 'dono', dono);
  setSignalInput(result.fixture.componentInstance, 'donoId', classeId);
  result.fixture.detectChanges();
  await result.fixture.whenStable();

  const confirmationService = result.fixture.componentRef.injector.get(ConfirmationService);
  return { ...result, configApiMock, toastMock, confirmationService };
}

// ============================================================
// Testes
// ============================================================

describe('ClasseEquipInicialComponent', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // 1. Carregamento
  // ----------------------------------------------------------

  describe('carregamento', () => {
    it('deve chamar listEquipamentosIniciais com o classeId correto', async () => {
      const { configApiMock } = await renderEquipInicial();

      expect(configApiMock.listEquipamentosIniciais).toHaveBeenCalledWith('classe', 10);
    });

    it('deve exibir o item obrigatório carregado', async () => {
      await renderEquipInicial();

      expect(screen.getByText('Espada Longa')).toBeTruthy();
    });

    it('deve exibir o item do grupo', async () => {
      await renderEquipInicial();

      expect(screen.getByText('Machado de Batalha')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 2. Separação obrigatórios / grupos (computed)
  // ----------------------------------------------------------

  describe('obrigatorios e grupos', () => {
    it('obrigatorios deve conter apenas itens com obrigatorio=true', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.obrigatorios().length).toBe(1);
      expect(comp.obrigatorios()[0].itemConfigNome).toBe('Espada Longa');
    });

    it('grupos deve agrupar itens por grupoEscolha', async () => {
      const { fixture } = await renderEquipInicial(
        [equipObrigatorioMock, equipGrupo1Mock, equipGrupo1Mock2]
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.grupos().length).toBe(1);
      expect(comp.grupos()[0].numero).toBe(1);
      expect(comp.grupos()[0].itens.length).toBe(2);
    });

    it('deve ter grupos vazios quando não há itens de grupo', async () => {
      const { fixture } = await renderEquipInicial([equipObrigatorioMock]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.grupos().length).toBe(0);
    });

    it('novoNumeroGrupo deve ser 1 quando não há grupos', async () => {
      const { fixture } = await renderEquipInicial([equipObrigatorioMock]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.novoNumeroGrupo()).toBe(1);
    });

    it('novoNumeroGrupo deve ser max+1 quando há grupos', async () => {
      const { fixture } = await renderEquipInicial([equipGrupo1Mock]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.novoNumeroGrupo()).toBe(2);
    });
  });

  // ----------------------------------------------------------
  // 3. openAddDialog
  // ----------------------------------------------------------

  describe('openAddDialog', () => {
    it('deve abrir dialog para item obrigatório', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openAddDialog(true);
      fixture.detectChanges();

      expect(comp.addDialogVisible()).toBe(true);
      expect(comp.novoObrigatorio()).toBe(true);
    });

    it('deve abrir dialog com grupo pré-definido', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openAddDialog(false, 2);
      fixture.detectChanges();

      expect(comp.addDialogVisible()).toBe(true);
      expect(comp.novoObrigatorio()).toBe(false);
      expect(comp.novoGrupoEscolha()).toBe(2);
    });

    it('deve fechar dialog ao chamar closeAddDialog', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openAddDialog(true);
      comp.closeAddDialog();
      fixture.detectChanges();

      expect(comp.addDialogVisible()).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // 4. podeAdicionar
  // ----------------------------------------------------------

  describe('podeAdicionar', () => {
    it('deve ser false quando itemId não selecionado', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.podeAdicionar()).toBe(false);
    });

    it('deve ser true quando obrigatório com item e quantidade', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoItemId.set(1);
      comp.novaQuantidade.set(2);
      comp.novoObrigatorio.set(true);
      fixture.detectChanges();

      expect(comp.podeAdicionar()).toBe(true);
    });

    it('deve ser false quando grupo sem número de grupo', async () => {
      const { fixture } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoItemId.set(1);
      comp.novaQuantidade.set(1);
      comp.novoObrigatorio.set(false);
      comp.novoGrupoEscolha.set(null);
      fixture.detectChanges();

      expect(comp.podeAdicionar()).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // 5. adicionarEquipamento
  // ----------------------------------------------------------

  describe('adicionarEquipamento', () => {
    it('deve chamar addEquipamentoInicial com dados corretos', async () => {
      const { fixture, configApiMock } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoItemId.set(1);
      comp.novaQuantidade.set(2);
      comp.novoObrigatorio.set(true);
      comp.adicionarEquipamento();

      expect(configApiMock.addEquipamentoInicial).toHaveBeenCalledWith(
        'classe',
        10,
        expect.objectContaining({
          itemConfigId: 1,
          quantidade: 2,
          obrigatorio: true,
          grupoEscolha: null,
        })
      );
    });

    it('deve passar o grupoEscolha correto quando não obrigatório', async () => {
      const { fixture, configApiMock } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoItemId.set(1);
      comp.novaQuantidade.set(1);
      comp.novoObrigatorio.set(false);
      comp.novoGrupoEscolha.set(3);
      comp.adicionarEquipamento();

      expect(configApiMock.addEquipamentoInicial).toHaveBeenCalledWith(
        'classe',
        10,
        expect.objectContaining({
          obrigatorio: false,
          grupoEscolha: 3,
        })
      );
    });
  });

  // ----------------------------------------------------------
  // 6. confirmRemove
  // ----------------------------------------------------------

  describe('confirmRemove', () => {
    it('deve chamar removeEquipamentoInicial ao confirmar remoção', async () => {
      const { fixture, configApiMock, confirmationService } = await renderEquipInicial();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      vi.spyOn(confirmationService, 'confirm').mockImplementation(({ accept }) => {
        accept?.();
        return confirmationService;
      });

      comp.confirmRemove(equipObrigatorioMock);

      expect(configApiMock.removeEquipamentoInicial).toHaveBeenCalledWith('classe', 10, 1);
    });
  });

  // ----------------------------------------------------------
  // 7. Catálogo de itens (FM-63, FM-64)
  // ----------------------------------------------------------

  describe('catálogo de itens', () => {
    async function comJogo(prepararApi?: (api: ReturnType<typeof criarConfigApiMock>) => void) {
      const tela = await renderEquipInicial([]);
      prepararApi?.(tela.configApiMock);
      setSignalInput(tela.fixture.componentInstance, 'jogoId', 5);
      tela.fixture.detectChanges();
      await tela.fixture.whenStable();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { ...tela, comp: tela.fixture.componentInstance as any };
    }

    it('carrega ao receber o jogo, mesmo sem equipamento na classe', async () => {
      const { comp, configApiMock } = await comJogo();

      expect(configApiMock.listItens).toHaveBeenCalledWith(5, 0, 200);
      expect(comp.itensOptions()).toEqual([expect.objectContaining({ label: 'Espada Longa' })]);
    });

    it('busca todas as páginas do catálogo', async () => {
      const { comp, configApiMock } = await comJogo((api) =>
        api.listItens.mockImplementation((_jogo: number, pagina: number) =>
          of({ ...pageItens, totalPages: 3, content: [{ ...itemResumoMock, id: pagina + 1 }] }),
        ),
      );

      expect(configApiMock.listItens).toHaveBeenCalledTimes(3);
      expect(comp.itensCatalogo().map((i: ItemConfigResumo) => i.id)).toEqual([1, 2, 3]);
    });

    it('falha no catálogo não parece lista vazia e pode ser repetida', async () => {
      const { comp, configApiMock } = await comJogo((api) =>
        api.listItens.mockReturnValueOnce(throwError(() => ({ status: 500 }))),
      );

      expect(comp.erroCatalogo()).toBe(true);

      comp.recarregarCatalogo();

      expect(comp.erroCatalogo()).toBe(false);
      expect(configApiMock.listItens).toHaveBeenCalledTimes(2);
      expect(comp.itensCatalogo().length).toBe(1);
    });
  });

  // ----------------------------------------------------------
  // 8. Falhas (FM-65)
  // ----------------------------------------------------------

  describe('falhas', () => {
    it('remoção de grupo com um item recusado recarrega a lista real', async () => {
      const { fixture, configApiMock, confirmationService, toastMock } = await renderEquipInicial(
        [equipGrupo1Mock, equipGrupo1Mock2],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      vi.spyOn(confirmationService, 'confirm').mockImplementation(({ accept }) => {
        accept?.();
        return confirmationService;
      });
      configApiMock.removeEquipamentoInicial.mockImplementation((_dono: string, _donoId: number, id: number) =>
        id === 2 ? throwError(() => ({ status: 409 })) : of(void 0),
      );
      configApiMock.listEquipamentosIniciais.mockReturnValue(of([equipGrupo1Mock]));

      comp.confirmRemoveGrupo(1);

      expect(configApiMock.removeEquipamentoInicial).toHaveBeenCalledTimes(2);
      expect(comp.equipamentos()).toEqual([equipGrupo1Mock]);
      expect(toastMock.success).not.toHaveBeenCalled();
    });

    it('falha ao listar equipamentos é marcada como erro, não como vazio', async () => {
      const { fixture, configApiMock } = await renderEquipInicial([]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      configApiMock.listEquipamentosIniciais.mockReturnValueOnce(
        throwError(() => ({ status: 500 })),
      );

      comp.recarregarEquipamentos();
      expect(comp.erro()).toBe(true);

      comp.recarregarEquipamentos();
      expect(comp.erro()).toBe(false);
    });
  });

  describe('kit da raça', () => {
    it('lista, adiciona fixo e em grupo, e remove pela raça', async () => {
      const { fixture, configApiMock, confirmationService } = await renderEquipInicial([equipObrigatorioMock], 7, 'raca');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      expect(configApiMock.listEquipamentosIniciais).toHaveBeenCalledWith('raca', 7);

      comp.openAddDialog(true);
      comp.novoItemId.set(1);
      comp.adicionarEquipamento();
      expect(configApiMock.addEquipamentoInicial).toHaveBeenLastCalledWith('raca', 7,
        { itemConfigId: 1, obrigatorio: true, grupoEscolha: null, quantidade: 1 });

      comp.openAddDialog(false, 2);
      comp.novoItemId.set(1);
      comp.adicionarEquipamento();
      expect(configApiMock.addEquipamentoInicial).toHaveBeenLastCalledWith('raca', 7,
        { itemConfigId: 1, obrigatorio: false, grupoEscolha: 2, quantidade: 1 });

      const confirmar = vi.spyOn(confirmationService, 'confirm').mockImplementation(() => confirmationService);
      comp.confirmRemove(equipObrigatorioMock);
      expect(configApiMock.removeEquipamentoInicial).not.toHaveBeenCalled();
      confirmar.mock.calls[0][0].accept!();
      expect(configApiMock.removeEquipamentoInicial).toHaveBeenCalledWith('raca', 7, 1);
    });
  });
});
