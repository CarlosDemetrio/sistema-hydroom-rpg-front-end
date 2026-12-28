/**
 * ItensConfigComponent — Spec
 *
 * Migrado para BaseConfigComponent + ItemConfigService.
 * NOTA JIT: Usa overrideTemplate para evitar NG0950 em modo JIT no Vitest.
 * Foco: carregamento de dados, filtros, CRUD básico, efeitos e requisitos.
 */
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { signal } from '@angular/core';
import { of, throwError, Subject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { vi } from 'vitest';
import { Confirmation, ConfirmationService } from 'primeng/api';

import { ItensConfigComponent } from './itens-config.component';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import {
  ItemConfigResumo,
  ItemConfigResponse,
  ItemEfeitoResponse,
  ItemRequisitoResponse,
} from '@core/models/item-config.model';
import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import { TipoItemConfig } from '@core/models/tipo-item-config.model';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { CampoImagemComponent } from '@shared/components/campo-imagem/campo-imagem.component';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { TrazerItensPadraoComponent } from './trazer-itens-padrao/trazer-itens-padrao.component';
import { FiltroTagsComponent } from '@shared/tags/filtro-tags.component';
import { CabecalhoGrupoComponent } from '@shared/tags/cabecalho-grupo.component';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { paginador } from '@shared/paginacao/paginador.testing';
import { registrarPreco } from '@shared/preco/moedas.testing';
import { AuthService } from '@services/auth.service';

// ============================================================
// Dados de teste
// ============================================================

const raridadeMock: RaridadeItemConfig = {
  id: 1, jogoId: 10, nome: 'Comum', cor: '#9d9d9d',
  ordemExibicao: 1, podeJogadorAdicionar: true,
  bonusAtributoMin: null, bonusAtributoMax: null,
  bonusDerivadoMin: null, bonusDerivadoMax: null,
  descricao: null, dataCriacao: '2024-01-01', dataUltimaAtualizacao: '2024-01-01',
};

const tipoMock: TipoItemConfig = {
  id: 1, jogoId: 10, nome: 'Espada', categoria: 'ARMA',
  subcategoria: 'ESPADA', requerDuasMaos: false, ordemExibicao: 1,
  descricao: null, dataCriacao: '2024-01-01', dataUltimaAtualizacao: '2024-01-01',
};

const itemResumoMock: ItemConfigResumo = {
  id: 1, jogoId: 10, nome: 'Espada Longa',
  raridadeId: 1, raridadeNome: 'Comum', raridadeCor: '#9d9d9d',
  tipoId: 1, tipoNome: 'Espada', categoria: 'ARMA',
  peso: 1.5, valor: 50, nivelMinimo: 1,
  propriedades: 'versátil', ordemExibicao: 1,
};

const itemResumoMock2: ItemConfigResumo = {
  id: 2, jogoId: 10, nome: 'Poção de Cura',
  raridadeId: 1, raridadeNome: 'Comum', raridadeCor: '#9d9d9d',
  tipoId: 2, tipoNome: 'Poção', categoria: 'CONSUMIVEL',
  peso: 0.1, valor: 25, nivelMinimo: 1,
  propriedades: null, ordemExibicao: 2,
};

const efeitoMock: ItemEfeitoResponse = {
  id: 1, tipoEfeito: 'BONUS_ATRIBUTO',
  atributoAlvoId: 1, aptidaoAlvoId: null, bonusAlvoId: null,
  valorFixo: 2, formula: null, descricaoEfeito: '+2 de Força',
};

const requisitoMock: ItemRequisitoResponse = {
  id: 1, tipo: 'NIVEL', alvo: null, valorMinimo: 5,
};

const itemFullMock: ItemConfigResponse = {
  id: 1, jogoId: 10, nome: 'Espada Longa',
  raridadeId: 1, raridadeNome: 'Comum', raridadeCor: '#9d9d9d',
  tipoId: 1, tipoNome: 'Espada', categoria: 'ARMA',
  peso: 1.5, valor: 50, duracaoPadrao: null, nivelMinimo: 1,
  propriedades: 'versátil', descricao: 'Uma espada de ferro',
  ordemExibicao: 1,
  efeitos: [efeitoMock],
  requisitos: [requisitoMock],
  dataCriacao: '2024-01-01', dataUltimaAtualizacao: '2024-01-01',
};

// ============================================================
// Helpers de mock
// ============================================================

function criarItemServiceMock(
  itens: ItemConfigResumo[] = [itemResumoMock, itemResumoMock2],
  temJogo = true,
) {
  const jogoAtual = temJogo ? { id: 10, nome: 'Campanha Teste', ativo: true } : null;
  return {
    loadItems:      vi.fn().mockReturnValue(of(itens)),
    createItem:     vi.fn().mockReturnValue(of(itemResumoMock)),
    updateItem:     vi.fn().mockReturnValue(of(itemFullMock)),
    deleteItem:     vi.fn().mockReturnValue(of(void 0)),
    getItem:        vi.fn().mockReturnValue(of(itemFullMock)),
    currentGameId:  () => (temJogo ? 10 : null),
    hasCurrentGame: () => temJogo,
    currentGame:    () => jogoAtual,
  };
}

function criarConfigApiMock() {
  return {
    listRaridadesItem:   vi.fn().mockReturnValue(of([raridadeMock])),
    listTiposItem:       vi.fn().mockReturnValue(of([tipoMock])),
    listAtributos:       vi.fn().mockReturnValue(of([])),
    listAptidoes:        vi.fn().mockReturnValue(of([])),
    listMoedas: vi.fn().mockReturnValue(of([])),
    listBonus:           vi.fn().mockReturnValue(of([])),
    listRacas:           vi.fn().mockReturnValue(of([])),
    listClasses:         vi.fn().mockReturnValue(of([])),
    listVantagens:       vi.fn().mockReturnValue(of([])),
    listCondicoes:       vi.fn().mockReturnValue(of([])),
    listHabilidades:     vi.fn().mockReturnValue(of([])),
    updateItemEfeito:    vi.fn().mockReturnValue(of(efeitoMock)),
    updateItemRequisito: vi.fn().mockReturnValue(of(requisitoMock)),
    addItemEfeito:       vi.fn().mockReturnValue(of(efeitoMock)),
    removeItemEfeito:    vi.fn().mockReturnValue(of(void 0)),
    addItemRequisito:    vi.fn().mockReturnValue(of(requisitoMock)),
    removeItemRequisito: vi.fn().mockReturnValue(of(void 0)),
  };
}

function criarCurrentGameServiceMock(temJogo = true) {
  const jogoAtual = temJogo ? { id: 10, nome: 'Campanha Teste', ativo: true } : null;
  return {
    currentGameId:  () => (temJogo ? 10 : null),
    hasCurrentGame: () => temJogo,
    currentGame:    () => jogoAtual,
    availableGames: signal([]).asReadonly(),
    selectGame:     vi.fn(),
    clearGame:      vi.fn(),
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

const TEMPLATE_STUB = `
  <div id="itens-config-stub">
    @if (hasGame()) {
      <span id="jogo-ativo">{{ currentGameName() }}</span>
    }
    @if (!hasGame()) {
      <p id="sem-jogo">Nenhum jogo selecionado</p>
    }
    @for (item of itensFiltrados(); track item.id) {
      <span class="item-nome">{{ item.nome }}</span>
      <span class="item-categoria">{{ item.categoria }}</span>
    }
    @if (dialogVisible()) {
      <div id="dialog-visible">Dialog aberto</div>
    }
    @if (editMode()) {
      <div id="edit-mode">Modo edição</div>
    }
    @for (e of efeitos(); track e.id) {
      <span class="efeito-tipo">{{ e.tipoEfeito }}</span>
    }
    @for (r of requisitos(); track r.id) {
      <span class="requisito-tipo">{{ r.tipo }}</span>
    }
    @if (filtroAtivo()) {
      <span id="filtro-ativo">Filtro ativo</span>
    }
  </div>
`;

async function renderItens(temJogo = true) {
  const itemServiceMock        = criarItemServiceMock(undefined, temJogo);
  const configApiMock          = criarConfigApiMock();
  const currentGameServiceMock = criarCurrentGameServiceMock(temJogo);
  const toastServiceMock       = criarToastServiceMock();

  const result = await render(ItensConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideTemplate(ItensConfigComponent, TEMPLATE_STUB);
    },
    providers: [
      { provide: ItemConfigService,   useValue: itemServiceMock },
      { provide: ConfigApiService,    useValue: configApiMock },
      { provide: CurrentGameService,  useValue: currentGameServiceMock },
      { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
      { provide: ToastService,        useValue: toastServiceMock },
      ConfirmationService,
    ],
  });

  const confirmationService = result.fixture.componentRef.injector.get(ConfirmationService);
  return { ...result, itemServiceMock, configApiMock, toastServiceMock, confirmationService };
}

// ============================================================
// Testes
// ============================================================

describe('ItensConfigComponent', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // 1. Carregamento de dados
  // ----------------------------------------------------------

  describe('carregamento de dados', () => {
    it('deve carregar itens ao inicializar quando há jogo selecionado', async () => {
      const { itemServiceMock } = await renderItens();

      expect(itemServiceMock.loadItems).toHaveBeenCalled();
    });

    it('deve carregar dados de apoio ao inicializar', async () => {
      const { configApiMock } = await renderItens();

      expect(configApiMock.listRaridadesItem).toHaveBeenCalledWith(10);
      expect(configApiMock.listTiposItem).toHaveBeenCalledWith(10);
      expect(configApiMock.listAtributos).toHaveBeenCalledWith(10);
      expect(configApiMock.listAptidoes).toHaveBeenCalledWith(10);
      expect(configApiMock.listBonus).toHaveBeenCalledWith(10);
    });

    it('deve exibir itens carregados', async () => {
      await renderItens();

      expect(screen.getByText('Espada Longa')).toBeTruthy();
      expect(screen.getByText('Poção de Cura')).toBeTruthy();
    });

    it('não deve carregar quando não há jogo selecionado', async () => {
      const { itemServiceMock } = await renderItens(false);

      expect(itemServiceMock.loadItems).not.toHaveBeenCalled();
    });

    it('deve exibir aviso de sem jogo', async () => {
      await renderItens(false);

      expect(screen.getByText('Nenhum jogo selecionado')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 2. Sinais de estado
  // ----------------------------------------------------------

  describe('sinais de estado', () => {
    it('items deve ter 2 itens após carregamento', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.items().length).toBe(2);
    });

    it('loadingTable deve ser false após carregar', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.loadingTable()).toBe(false);
    });

    it('dialogVisible deve inicializar como false', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.dialogVisible()).toBe(false);
    });

    it('raridades deve ser carregado', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.raridades().length).toBe(1);
    });
  });

  // ----------------------------------------------------------
  // 3. openDialog
  // ----------------------------------------------------------

  describe('openDialog', () => {
    it('deve abrir dialog em modo criação', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDialog();
      fixture.detectChanges();

      expect(comp.dialogVisible()).toBe(true);
      expect(comp.editMode()).toBe(false);
    });

    it('deve resetar efeitos e requisitos ao abrir novo dialog', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDialog();
      fixture.detectChanges();

      expect(comp.efeitos().length).toBe(0);
      expect(comp.requisitos().length).toBe(0);
    });

    it('deve fechar dialog ao chamar closeDialog', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDialog();
      comp.closeDialog();
      fixture.detectChanges();

      expect(comp.dialogVisible()).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // 4. editItem — carrega item completo
  // ----------------------------------------------------------

  describe('editItem', () => {
    it('deve carregar item completo e abrir dialog em modo edição', async () => {
      const { fixture, itemServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(itemServiceMock.getItem).toHaveBeenCalledWith(1);
      expect(comp.editMode()).toBe(true);
      expect(comp.currentEditId()).toBe(1);
      expect(comp.efeitos().length).toBe(1);
      expect(comp.requisitos().length).toBe(1);
    });

    it('deve preencher formulário com dados do item', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(comp.form.get('nome')?.value).toBe('Espada Longa');
      expect(comp.form.get('raridadeId')?.value).toBe(1);
      expect(comp.form.get('peso')?.value).toBe(1.5);
    });
  });

  // ----------------------------------------------------------
  // 5. save
  // ----------------------------------------------------------

  describe('save', () => {
    it('deve chamar service.createItem ao salvar novo item', async () => {
      const { fixture, itemServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDialog();
      comp.form.patchValue({
        nome: 'Adaga', raridadeId: 1, tipoId: 1,
        peso: 0.5, nivelMinimo: 1, ordemExibicao: 1,
      });
      comp.save();

      expect(itemServiceMock.createItem).toHaveBeenCalledWith(
        expect.objectContaining({ nome: 'Adaga', jogoId: 10 })
      );
    });

    it('deve chamar service.updateItem ao salvar item existente', async () => {
      const { fixture, itemServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      comp.form.patchValue({ nome: 'Espada Bastarda' });
      comp.save();

      expect(itemServiceMock.updateItem).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ nome: 'Espada Bastarda' })
      );
    });

    it('editar o nome mantém o ícone', async () => {
      const { fixture, itemServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      itemServiceMock.getItem.mockReturnValue(of({ ...itemFullMock, icone: 'lorc/broadsword' }));

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      comp.form.patchValue({ nome: 'Espada Bastarda' });
      comp.save();

      expect(itemServiceMock.updateItem).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ nome: 'Espada Bastarda', icone: 'lorc/broadsword' }),
      );
    });

    it('item sem ícone não manda o campo', async () => {
      const { fixture, itemServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      comp.save();

      expect(itemServiceMock.updateItem.mock.calls[0][1]).not.toHaveProperty('icone');
    });

    it('com peso e desgaste desligados, os campos somem e o gravado continua no salvar', async () => {
      localStorage.setItem('regras:10', JSON.stringify({ desligadas: ['PESO_CARGA', 'DURABILIDADE'], afetaVida: true }));
      const { fixture, itemServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(document.querySelector('#item-peso')).toBeNull();
      expect(document.querySelector('#item-duracaoPadrao')).toBeNull();
      comp.save();

      expect(itemServiceMock.updateItem).toHaveBeenCalledWith(1, expect.objectContaining({
        peso: itemFullMock.peso, duracaoPadrao: itemFullMock.duracaoPadrao,
      }));
      localStorage.clear();
    });

    it('deve exibir warning ao salvar formulário inválido', async () => {
      const { fixture, toastServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDialog();
      comp.form.patchValue({ nome: '' });
      comp.save();

      expect(toastServiceMock.warning).toHaveBeenCalled();
    });

    it('deve exibir toast de sucesso após criar item', async () => {
      const { fixture, toastServiceMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDialog();
      comp.form.patchValue({
        nome: 'Adaga', raridadeId: 1, tipoId: 1,
        peso: 0.5, nivelMinimo: 1, ordemExibicao: 1,
      });
      comp.save();

      expect(toastServiceMock.success).toHaveBeenCalledWith(
        expect.stringContaining('criado'),
        'Sucesso'
      );
    });
  });

  // ----------------------------------------------------------
  // 6. Filtros
  // ----------------------------------------------------------

  describe('filtros', () => {
    it('itensFiltrados deve retornar todos os itens sem filtros', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.itensFiltrados().length).toBe(2);
    });

    it('deve filtrar por nome', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.filtroBusca = 'espada';
      comp.aplicarFiltros();
      fixture.detectChanges();

      expect(comp.itensFiltrados().length).toBe(1);
      expect(comp.itensFiltrados()[0].nome).toBe('Espada Longa');
    });

    it('deve filtrar por raridade', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.filtroRaridadeId = 1;
      comp.aplicarFiltros();
      fixture.detectChanges();

      expect(comp.itensFiltrados().length).toBe(2); // ambos são raridade 1
    });

    it('deve filtrar por categoria', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.filtroCategoria = 'ARMA';
      comp.aplicarFiltros();
      fixture.detectChanges();

      expect(comp.itensFiltrados().length).toBe(1);
      expect(comp.itensFiltrados()[0].nome).toBe('Espada Longa');
    });

    it('filtroAtivo deve ser true quando há filtro aplicado', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.filtroBusca = 'teste';
      comp.aplicarFiltros();
      fixture.detectChanges();

      expect(comp.filtroAtivo()).toBe(true);
    });

    it('limparFiltros deve resetar todos os filtros', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.filtroBusca = 'teste';
      comp.aplicarFiltros();
      comp.limparFiltros();
      fixture.detectChanges();

      expect(comp.filtroAtivo()).toBe(false);
      expect(comp.itensFiltrados().length).toBe(2);
    });
  });

  // ----------------------------------------------------------
  // 7. Efeitos
  // ----------------------------------------------------------

  describe('efeitos', () => {
    it('deve chamar configApi.addItemEfeito ao adicionar efeito', async () => {
      const { fixture, configApiMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();

      comp.novoEfeitoTipo.set('BONUS_ATRIBUTO');
      comp.novoEfeitoAtributoId.set(1);
      comp.novoEfeitoValorFixo.set(2);
      comp.adicionarEfeito();

      expect(configApiMock.addItemEfeito).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoId: 1, valorFixo: 2 })
      );
    });

    it('podeAdicionarEfeito deve ser false sem tipo selecionado', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.podeAdicionarEfeito()).toBe(false);
    });

    it('podeAdicionarEfeito deve ser false para BONUS_ATRIBUTO sem atributo', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoEfeitoTipo.set('BONUS_ATRIBUTO');
      comp.novoEfeitoValorFixo.set(2);
      fixture.detectChanges();

      expect(comp.podeAdicionarEfeito()).toBe(false);
    });

    it('deve chamar configApi.removeItemEfeito ao remover efeito', async () => {
      const { fixture, configApiMock, confirmationService } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      vi.spyOn(confirmationService, 'confirm').mockImplementation(({ accept }) => {
        accept?.();
        return confirmationService;
      });

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      comp.confirmRemoveEfeito(1);

      expect(configApiMock.removeItemEfeito).toHaveBeenCalledWith(1, 1);
    });
  });

  // ----------------------------------------------------------
  // 8. Requisitos
  // ----------------------------------------------------------

  describe('requisitos', () => {
    it('deve chamar configApi.addItemRequisito ao adicionar requisito', async () => {
      const { fixture, configApiMock } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.editItem(itemResumoMock);
      await fixture.whenStable();

      comp.novoRequisitoTipo.set('NIVEL');
      comp.novoRequisitoValorMinimo.set(5);
      comp.adicionarRequisito();

      expect(configApiMock.addItemRequisito).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ tipo: 'NIVEL', valorMinimo: 5 })
      );
    });

    it('deve chamar configApi.removeItemRequisito ao remover requisito', async () => {
      const { fixture, configApiMock, confirmationService } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      vi.spyOn(confirmationService, 'confirm').mockImplementation(({ accept }) => {
        accept?.();
        return confirmationService;
      });

      comp.editItem(itemResumoMock);
      await fixture.whenStable();
      comp.confirmRemoveRequisito(1);

      expect(configApiMock.removeItemRequisito).toHaveBeenCalledWith(1, 1);
    });
  });

  // ----------------------------------------------------------
  // 9. Exclusão
  // ----------------------------------------------------------

  describe('exclusão', () => {
    it('deve chamar service.deleteItem ao confirmar exclusão', async () => {
      const { fixture, itemServiceMock, confirmationService } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      vi.spyOn(confirmationService, 'confirm').mockImplementation((pedido: Confirmation) => {
        pedido.accept?.();
        return confirmationService;
      });

      comp.confirmDelete(1);

      expect(itemServiceMock.deleteItem).toHaveBeenCalledWith(1);
    });

    it('não promete que a exclusão é definitiva: o item do padrão volta (FE-175)', async () => {
      const { fixture, confirmationService } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const confirm = vi.spyOn(confirmationService, 'confirm').mockImplementation(() => confirmationService);

      comp.confirmDelete(1);

      expect(confirm.mock.calls[0][0].message).toBe('Tem certeza que deseja excluir este Item?');
    });

    it('deve recarregar lista após exclusão', async () => {
      const { fixture, itemServiceMock, confirmationService } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const callCountBefore = itemServiceMock.loadItems.mock.calls.length;

      vi.spyOn(confirmationService, 'confirm').mockImplementation((pedido: Confirmation) => {
        pedido.accept?.();
        return confirmationService;
      });

      comp.confirmDelete(1);

      expect(itemServiceMock.loadItems.mock.calls.length).toBeGreaterThan(callCountBefore);
    });
  });

  // ----------------------------------------------------------
  // 10. Helpers de display
  // ----------------------------------------------------------

  describe('helpers', () => {
    it('getCategoriaLabel deve retornar label correto', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.getCategoriaLabel('ARMA')).toBe('Arma');
      expect(comp.getCategoriaLabel('CONSUMIVEL')).toBe('Consumível');
    });

    it('getTipoEfeitoLabel deve retornar label correto', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.getTipoEfeitoLabel('BONUS_ATRIBUTO')).toBe('Bônus em Atributo');
      expect(comp.getTipoEfeitoLabel('BONUS_VIDA')).toBe('Bônus de Vida');
    });

    it('descreverEfeito deve formatar corretamente', async () => {
      const { fixture } = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const result = comp.descreverEfeito({ tipoEfeito: 'BONUS_ATRIBUTO', valorFixo: 2 });
      expect(result).toContain('+2');
    });
  });

  // ----------------------------------------------------------
  // FE-11
  // ----------------------------------------------------------

  describe('FE-11', () => {
    const comp = async () => {
      const r = await renderItens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { ...r, c: r.fixture.componentInstance as any };
    };

    it('FM-08: a cor da raridade aparece depois de escolhida', async () => {
      const { c } = await comp();
      c.openDialog();
      expect(c.raridadeSelecionadaCor()).toBeNull();

      c.raridadeSelecionadaId.set(1);

      expect(c.raridadeSelecionadaCor()).toBe('#9d9d9d');
    });

    it('FM-08: editar um item já mostra a cor', async () => {
      const { c } = await comp();
      c.editItem(itemResumoMock);

      expect(c.raridadeSelecionadaCor()).toBe('#9d9d9d');
    });

    it('FM-10: fórmula customizada vazia não pode ser adicionada', async () => {
      const { c } = await comp();
      c.novoEfeitoTipo.set('FORMULA_CUSTOMIZADA');
      c.novoEfeitoFormula.set('   ');
      expect(c.podeAdicionarEfeito()).toBe(false);

      c.novoEfeitoFormula.set('FOR * 2');
      c.novoEfeitoOndeSoma.set('alvoFormula:VIDA'); // a fórmula agora exige onde soma
      expect(c.podeAdicionarEfeito()).toBe(true);
    });

    it('FM-11: remover efeito e requisito pede confirmação', async () => {
      const { c, configApiMock, confirmationService } = await comp();
      const confirmar = vi.spyOn(confirmationService, 'confirm').mockImplementation(() => confirmationService);
      c.editItem(itemResumoMock);

      c.confirmRemoveEfeito(1);
      c.confirmRemoveRequisito(1);

      expect(confirmar).toHaveBeenCalledTimes(2);
      expect(configApiMock.removeItemEfeito).not.toHaveBeenCalled();
      expect(configApiMock.removeItemRequisito).not.toHaveBeenCalled();
    });

    it('QA-88: item novo já vem com a próxima ordem', async () => {
      const { c } = await comp();
      c.openDialog();

      expect(c.form.get('ordemExibicao').value).toBe(3);
    });

    it('QA-88: ordem apagada é preenchida ao salvar', async () => {
      const { c, itemServiceMock } = await comp();
      c.openDialog();
      c.form.patchValue({ nome: 'Adaga', raridadeId: 1, tipoId: 1, ordemExibicao: null });

      c.save();

      expect(itemServiceMock.createItem).toHaveBeenCalledWith(expect.objectContaining({ ordemExibicao: 3 }));
    });

    it('FM-52: sabe dizer o que falta, só depois de carregar', async () => {
      const { c } = await comp();
      expect(c.faltaCadastrar()).toEqual([]);

      c.raridades.set([]);
      c.tipos.set([]);

      expect(c.faltaCadastrar().map((f: { rota: string }) => f.rota))
        .toEqual(['/mestre/config/raridades-item', '/mestre/config/tipos-item']);

      c.limparDadosDeApoio();
      expect(c.faltaCadastrar()).toEqual([]);
    });

    it('troca de jogo limpa filtros e sub-recursos', async () => {
      const { c } = await comp();
      c.filtroRaridadeId = 1;
      c.aplicarFiltros();
      c.editItem(itemResumoMock);

      c.limparDadosDeApoio();

      expect(c.filtroAtivo()).toBe(false);
      expect(c.efeitos()).toEqual([]);
      expect(c.raridades()).toEqual([]);
    });
  });
});

describe('ItensConfigComponent — fórmula e dado no efeito', () => {
  async function editando() {
    const r = await renderItens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = r.fixture.componentInstance as any;
    comp.editItem(itemResumoMock);
    await r.fixture.whenStable();
    return { ...r, comp };
  }
  const tipo = (comp: any, t: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    comp.novoEfeitoTipo.set(t);
    comp.onTipoEfeitoChange();
  };

  it('fórmula sem "Onde soma" não habilita; o payload leva só o alvo escolhido', async () => {
    const { comp, configApiMock } = await editando();
    tipo(comp, 'FORMULA_CUSTOMIZADA');
    comp.novoEfeitoFormula.set('nivel');
    expect(comp.podeAdicionarEfeito()).toBe(false);
    comp.novoEfeitoOndeSoma.set('bonusAlvoId:3');
    expect(comp.podeAdicionarEfeito()).toBe(true);
    comp.adicionarEfeito();
    expect(configApiMock.addItemEfeito.mock.calls[0][1]).toStrictEqual(
      { tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel', descricaoEfeito: null, bonusAlvoId: 3 });
  });

  it('Vida manda "alvoFormula"', async () => {
    const { comp, configApiMock } = await editando();
    tipo(comp, 'FORMULA_CUSTOMIZADA');
    comp.novoEfeitoFormula.set('nivel * 2');
    comp.novoEfeitoOndeSoma.set('alvoFormula:VIDA');
    comp.adicionarEfeito();
    expect(configApiMock.addItemEfeito.mock.calls[0][1]).toStrictEqual(
      { tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel * 2', descricaoEfeito: null, alvoFormula: 'VIDA' });
  });

  it('dado manda faces, quantidade (padrão 1) e nome, sem valor fixo', async () => {
    const { comp, configApiMock } = await editando();
    tipo(comp, 'EFEITO_DADO');
    expect(comp.podeAdicionarEfeito()).toBe(false);
    comp.novoDadoFaces.set(101);
    expect(comp.podeAdicionarEfeito()).toBe(false);
    comp.novoDadoFaces.set(6);
    comp.novoDadoNome.set(' Fogo ');
    expect(comp.previaDado()).toBe('1D6 Fogo');
    comp.adicionarEfeito();
    expect(configApiMock.addItemEfeito.mock.calls[0][1]).toStrictEqual(
      { tipoEfeito: 'EFEITO_DADO', dadoFaces: 6, dadoQuantidade: 1, dadoNome: 'Fogo', descricaoEfeito: null });
  });

  it('422 mostra o motivo e mantém o digitado', async () => {
    const { comp, configApiMock } = await editando();
    configApiMock.addItemEfeito.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Sigla XYZ não existe.' } })));
    tipo(comp, 'FORMULA_CUSTOMIZADA');
    comp.novoEfeitoFormula.set('XYZ');
    comp.novoEfeitoOndeSoma.set('alvoFormula:VIDA');
    comp.adicionarEfeito();
    expect(comp.erroEfeito()).toBe('Sigla XYZ não existe.');
    expect(comp.novoEfeitoFormula()).toBe('XYZ');
    expect(comp.novoEfeitoOndeSoma()).toBe('alvoFormula:VIDA');
  });

  it('a lista diz onde soma e que dado é', async () => {
    const { comp } = await editando();
    expect(comp.descreverEfeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'FOR / 2', alvoFormula: 'VIDA' }))
      .toBe('Vida: FOR / 2');
    expect(comp.descreverEfeito({ tipoEfeito: 'EFEITO_DADO', dadoFaces: 6, dadoQuantidade: 2, dadoNome: 'Fogo' }))
      .toBe('Dado: 2D6 Fogo');
  });
});

describe('ItensConfigComponent — toque duplo', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('com envio em curso, o segundo toque não manda outro', async () => {
    const r = await renderItens();
    const resposta = new Subject<never>();
    r.itemServiceMock.createItem.mockReturnValue(resposta);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = r.fixture.componentInstance as any;
    comp.openDialog();
    comp.form.patchValue({ nome: 'Adaga', raridadeId: 1, tipoId: 1, peso: 1 });

    comp.save();
    comp.save();
    expect(r.itemServiceMock.createItem).toHaveBeenCalledTimes(1);
    expect(comp.salvando()).toBe(true);

    resposta.error(new Error('recusa'));
    expect(comp.salvando()).toBe(false);
  });
});

describe('ItensConfigComponent — formulário recusado', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('manda conferir os campos marcados, sem dizer que falta preencher', async () => {
    const r = await renderItens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = r.fixture.componentInstance as any;
    comp.openDialog();
    comp.form.patchValue({ nome: '' });
    comp.save();
    expect(r.toastServiceMock.warning).toHaveBeenCalledWith('Confira os campos marcados', 'Atenção');
  });
});

describe('ItensConfigComponent — partes desligadas no jogo', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  async function montar(desligadas: string[]) {
    localStorage.setItem('regras:10', JSON.stringify({ desligadas, afetaVida: true }));
    const r = await renderItens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = r.fixture.componentInstance as any;
    comp.aptidoes.set([{ id: 5, nome: 'Escalar' }]);
    const tipos = () => comp.tipoEfeitoOptions().map((o: { value: string }) => o.value);
    const grupos = () => comp.ondeSomaOptions().map((g: { label: string }) => g.label);
    return { comp, tipos, grupos };
  }

  it('com tudo ligado, oferece aptidão e essência', async () => {
    const { tipos, grupos } = await montar([]);
    expect(tipos()).toEqual(expect.arrayContaining(['BONUS_APTIDAO', 'BONUS_ESSENCIA']));
    expect(grupos()).toEqual(expect.arrayContaining(['Aptidões', 'Essência']));
  });

  it('carga máxima só é oferecida com peso e carga ligados, e pede só o valor', async () => {
    const { comp, tipos } = await montar([]);
    expect(tipos()).toContain('BONUS_CARGA');
    comp.novoEfeitoTipo.set('BONUS_CARGA');
    expect(comp.podeAdicionarEfeito()).toBe(false);
    comp.novoEfeitoValorFixo.set(20);
    expect(comp.podeAdicionarEfeito()).toBe(true);
    expect(comp.pedidoDoEfeito()).toMatchObject({ tipoEfeito: 'BONUS_CARGA', valorFixo: 20 });
    TestBed.resetTestingModule();
    expect((await montar(['PESO_CARGA'])).tipos()).not.toContain('BONUS_CARGA');
  });

  it('desligadas, não oferece esses alvos', async () => {
    const { tipos, grupos } = await montar(['APTIDOES', 'ESSENCIA']);
    expect(tipos()).not.toContain('BONUS_APTIDAO');
    expect(tipos()).not.toContain('BONUS_ESSENCIA');
    expect(tipos()).toContain('BONUS_ATRIBUTO');
    expect(grupos()).not.toContain('Aptidões');
    expect(grupos()).not.toContain('Essência');
    expect(grupos()).toContain('Vida');
  });

  it.each([
    [{ tipoEfeito: 'BONUS_APTIDAO', aptidaoAlvoId: 5, valorFixo: 2 }, '+2 · sem efeito: aptidões desligadas'],
    [{ tipoEfeito: 'BONUS_ESSENCIA', valorFixo: 3 }, '+3 · sem efeito: essência desligada'],
    [{ tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel', alvoFormula: 'ESSENCIA' }, 'Essência: nivel · sem efeito: essência desligada'],
    [{ tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel', aptidaoAlvoId: 5 }, 'Escalar: nivel · sem efeito: aptidões desligadas'],
    [{ tipoEfeito: 'BONUS_VIDA', valorFixo: 1 }, '+1'],
    [{ tipoEfeito: 'BONUS_CARGA', valorFixo: 20 }, '+20 kg de carga máxima'],
  ])('efeito já gravado diz por que não vale (%#)', async (efeito, texto) => {
    const { comp } = await montar(['APTIDOES', 'ESSENCIA']);
    expect(comp.descreverEfeito(efeito)).toBe(texto);
  });
});


describe('ItensConfigComponent: depois de trazer itens do padrão', () => {
  it('avisa sucesso, que é o que faz o menu recontar', async () => {
    const { fixture, toastServiceMock } = await renderItens();

    (fixture.componentInstance as any).aoTrazerItens();

    expect(toastServiceMock.success).toHaveBeenCalledWith('Catálogo atualizado.');
  });
});

registrarPreco();

describe('ItensConfigComponent: página válida (FE-178)', () => {
  const muitos = (quantos: number) =>
    Array.from({ length: quantos }, (_, i) => ({ ...itemResumoMock, id: i + 1, nome: `Corda ${String(i + 1).padStart(2, '0')}` }));
  // jsdom não tem ResizeObserver, que a barra de rolagem de um filho pede
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); }));
  afterEach(() => vi.unstubAllGlobals());

  const montar = async (quantos: number) => {
    const servico = criarItemServiceMock(muitos(quantos));
    const jogo = signal(10);
    Object.assign(servico, { currentGameId: jogo });
    const { fixture } = await render(ItensConfigComponent, {
      // Os filhos usam input(), que o JIT não liga; a tabela e o paginador são de verdade
      configureTestBed: (tb) => {
        tb.overrideComponent(ItensConfigComponent, {
          remove: { imports: [AvisoNaoSalvoComponent, DetalheGavetaComponent, AjudaComponent, BarraAcoesComponent, CampoImagemComponent, IconeItemComponent, TrazerItensPadraoComponent, FiltroTagsComponent, CabecalhoGrupoComponent] },
          add: { schemas: [NO_ERRORS_SCHEMA] },
        });
      },
      providers: [
        { provide: ItemConfigService,  useValue: servico },
        { provide: ConfigApiService,   useValue: criarConfigApiMock() },
        { provide: CurrentGameService, useValue: criarCurrentGameServiceMock() },
        { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
        { provide: ToastService,       useValue: criarToastServiceMock() },
        ConfirmationService,
      ],
    });
    const t = paginador(fixture);
    await t.assentar();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    return { ...t, comp, jogo, ver: () => t.linhas(/Corda \d\d/), buscar: (q: string) => t.digitar('input[aria-label="Buscar item por nome ou tag"]', q) };
  };

  it('buscar na página 3 volta à primeira, e limpar também', async () => {
    const t = await montar(40);
    await t.irPara(3);
    await t.buscar('corda 0');
    expect(t.ver()[0]).toBe('Corda 01');
    await t.buscar('corda');
    await t.irPara(3);
    t.comp.limparFiltros();
    await t.assentar();
    expect(t.atual()).toBe('1');
    expect(t.ver()[0]).toBe('Corda 01');
  });

  it('a lista encolheu várias páginas: vai para a última que existe', async () => {
    const t = await montar(40);
    await t.irPara(4);
    t.comp.items.set(muitos(12));
    await t.assentar();
    expect(t.atual()).toBe('2');
    expect(t.ver()).toEqual(['Corda 11', 'Corda 12']);
  });

  it('salvar um item na página 2 permanece', async () => {
    const t = await montar(30);
    await t.irPara(2);
    t.comp.items.set(muitos(30));
    await t.assentar();
    expect(t.atual()).toBe('2');
    expect(t.ver()[0]).toBe('Corda 11');
  });

  it('trocar de jogo com a lista aberta volta à primeira', async () => {
    const t = await montar(30);
    await t.irPara(3);

    t.jogo.set(11);
    await t.assentar();

    expect(t.atual()).toBe('1');
    expect(t.ver()[0]).toBe('Corda 01');
  });
});

describe('ItensConfigComponent — tudo de uma vez', () => {
  async function montar(cadastros: { racas?: unknown[]; vantagens?: unknown[]; atributos?: unknown[] } = {}) {
    const r = await renderItens();
    const c = r.fixture.componentInstance as any;
    c.racas.set(cadastros.racas ?? [{ nome: 'Elfo' }, { nome: 'Anão' }]);
    c.vantagens.set(cadastros.vantagens ?? []);
    c.atributos.set(cadastros.atributos ?? [{ id: 1, nome: 'Força', abreviacao: 'FOR' }]);
    return { ...r, c };
  }

  const preencherEfeito = (c: any, valor = 2) => {
    c.novoEfeitoTipo.set('BONUS_ATRIBUTO');
    c.novoEfeitoAtributoId.set(1);
    c.novoEfeitoValorFixo.set(valor);
  };

  it('requisito: a lista é a do tipo, e Adicionar diz o que falta', async () => {
    const { c } = await montar();
    c.openDialog();
    c.mudarTipoRequisito('RACA');

    expect(c.opcoesDoRequisito().map((o: any) => o.value)).toEqual(['Elfo', 'Anão']);
    expect(c.faltaNoRequisito()).toBe('Escolha a raça.');
    c.novoRequisitoAlvo.set('Elfo');
    expect(c.faltaNoRequisito()).toBe('');

    c.mudarTipoRequisito('ATRIBUTO');
    expect(c.novoRequisitoAlvo()).toBe('');
    c.novoRequisitoAlvo.set('Força');
    expect(c.faltaNoRequisito()).toContain('valor mínimo');
  });

  it('raça vai sem valor mínimo; vantagem de nome longo vai pela sigla ou fica desligada', async () => {
    const longo = 'x'.repeat(51);
    const { c } = await montar({ vantagens: [{ nome: longo, sigla: 'VXL' }, { nome: longo + 'y' }] });
    c.openDialog();
    c.mudarTipoRequisito('VANTAGEM');
    expect(c.opcoesDoRequisito()[0]).toMatchObject({ value: 'VXL', disabled: false });
    expect(c.opcoesDoRequisito()[1].disabled).toBe(true);
    expect(c.opcoesDoRequisito()[1].label).toContain('sem sigla');

    c.mudarTipoRequisito('RACA');
    c.novoRequisitoAlvo.set('Elfo');
    c.adicionarRequisito();
    expect(c.requisitos()[0]).toMatchObject({ tipo: 'RACA', alvo: 'Elfo', valorMinimo: null });
  });

  it('item novo: efeito e requisito vão junto no Salvar, sem id', async () => {
    const { c, itemServiceMock, configApiMock } = await montar();
    c.openDialog();
    preencherEfeito(c);
    c.adicionarEfeito();
    c.mudarTipoRequisito('NIVEL');
    c.novoRequisitoValorMinimo.set(3);
    c.adicionarRequisito();
    c.form.patchValue({ nome: 'Anel', raridadeId: 1, tipoId: 1 });
    c.save();

    expect(configApiMock.addItemEfeito).not.toHaveBeenCalled();
    const [pedido] = itemServiceMock.createItem.mock.calls[0] as any[];
    expect(pedido.efeitos).toEqual([expect.objectContaining({ tipoEfeito: 'BONUS_ATRIBUTO', valorFixo: 2 })]);
    expect(pedido.efeitos[0].id).toBeUndefined();
    expect(pedido.requisitos).toEqual([{ tipo: 'NIVEL', alvo: null, valorMinimo: 3 }]);
  });

  it('item novo: recusa do servidor mantém o que foi posto e mostra o motivo', async () => {
    const { c, itemServiceMock } = await montar();
    itemServiceMock.createItem.mockReturnValue(throwError(() => ({ error: { message: 'Fórmula inválida.' } })));
    c.openDialog();
    preencherEfeito(c);
    c.adicionarEfeito();
    c.form.patchValue({ nome: 'Anel', raridadeId: 1, tipoId: 1 });
    c.save();

    expect(c.erroSalvar()).toBe('Fórmula inválida.');
    expect(c.dialogVisible()).toBe(true);
    expect(c.efeitos().length).toBe(1);
  });

  it('item novo: efeito começado e não adicionado não se perde no Salvar', async () => {
    const { c, itemServiceMock } = await montar();
    c.openDialog();
    preencherEfeito(c);
    c.form.patchValue({ nome: 'Anel', raridadeId: 1, tipoId: 1 });
    c.save();

    expect(itemServiceMock.createItem).not.toHaveBeenCalled();
    expect(c.activeTab()).toBe('efeitos');
  });

  it('fechar item novo com efeito pergunta antes; vazio fecha direto', async () => {
    const { c, fixture } = await montar();
    const confirmar = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');
    c.openDialog();
    c.pedirParaFechar();
    expect(confirmar).not.toHaveBeenCalled();

    c.openDialog();
    preencherEfeito(c);
    c.adicionarEfeito();
    c.pedirParaFechar();
    expect(confirmar).toHaveBeenCalled();
    expect(c.dialogVisible()).toBe(true);
  });

  it('fechar item em edição com o formulário mexido pergunta antes', async () => {
    const { c, fixture } = await montar();
    const confirmar = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');
    c.openDialog();
    c.editMode.set(true);
    c.pedirParaFechar();
    expect(confirmar).not.toHaveBeenCalled();

    c.openDialog();
    c.editMode.set(true);
    c.form.get('nome').markAsDirty();
    c.pedirParaFechar();
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(c.dialogVisible()).toBe(true);
  });

  it('item novo: editar preenche os mesmos campos e Salvar troca o da lista', async () => {
    const { c } = await montar();
    c.openDialog();
    preencherEfeito(c);
    c.adicionarEfeito();

    c.editarEfeito(c.efeitos()[0]);
    expect(c.novoEfeitoValorFixo()).toBe(2);
    c.novoEfeitoValorFixo.set(5);
    c.adicionarEfeito();

    expect(c.efeitos().length).toBe(1);
    expect(c.efeitos()[0].valorFixo).toBe(5);
    expect(c.editandoEfeito()).toBeNull();
  });

  it('item salvo: editar efeito e requisito grava com PUT', async () => {
    const { c, configApiMock } = await montar();
    c.editItem(itemResumoMock);

    c.editarEfeito(efeitoMock);
    c.novoEfeitoValorFixo.set(4);
    c.adicionarEfeito();
    expect(configApiMock.updateItemEfeito).toHaveBeenCalledWith(1, efeitoMock.id,
      expect.objectContaining({ valorFixo: 4 }));

    c.editarRequisito({ id: 9, tipo: 'RACA', alvo: 'anao', valorMinimo: null });
    expect(c.novoRequisitoAlvo()).toBe('Anão');
    c.adicionarRequisito();
    expect(configApiMock.updateItemRequisito).toHaveBeenCalledWith(1, 9, { tipo: 'RACA', alvo: 'Anão', valorMinimo: null });
  });

  it('alvo que não existe mais aparece como excluído e pede troca', async () => {
    const { c } = await montar();
    c.editItem(itemResumoMock);
    c.apoioCarregado.set(true);
    const req = { id: 9, tipo: 'RACA', alvo: 'Orc', valorMinimo: null };

    expect(c.alvoExcluido(req)).toBe(true);
    c.editarRequisito(req);
    expect(c.alvoDoRequisitoSumiu()).toBe('Orc');
    expect(c.faltaNoRequisito()).toBe('Escolha a raça.');

    c.editarEfeito({ id: 3, tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoId: 99, valorFixo: 1 });
    expect(c.alvoDoEfeitoSumiu()).toBe(true);
    expect(c.podeAdicionarEfeito()).toBe(false);
  });

  // ----------------------------------------------------------
  // Item que dá vantagem, condição ou habilidade (FE-189)
  // ----------------------------------------------------------

  describe('dá vantagem, condição ou habilidade', () => {
    const forcaBruta = { id: 31, nome: 'Força Bruta', nivelMaximo: 5, tipoVantagem: 'VANTAGEM' };

    async function itemNovo() {
      const r = await renderItens();
      const c = r.fixture.componentInstance as any;
      c.openDialog();
      c.vantagens.set([forcaBruta]);
      c.form.patchValue({ nome: 'Anel de teste', raridadeId: 1, tipoId: 1 });
      return { ...r, c };
    }

    function escolher(c: any, tipo: string, campos: Record<string, unknown>) {
      c.novoEfeitoTipo.set(tipo);
      c.onTipoEfeitoChange();
      c.novaDadiva.update((d: object) => ({ ...d, ...campos }));
    }

    it('leva a vantagem e o nível no pedido do item novo', async () => {
      const { c, itemServiceMock } = await itemNovo();

      escolher(c, 'DA_VANTAGEM', { vantagemId: 31, nivel: 2 });
      c.adicionarEfeito();
      c.save();

      expect(itemServiceMock.createItem).toHaveBeenCalledWith(expect.objectContaining({
        efeitos: [{ tipoEfeito: 'DA_VANTAGEM', vantagemAlvoId: 31, vantagemNivel: 2, descricaoEfeito: null }],
      }));
    });

    it('não leva sobra do tipo anterior ao trocar para habilidade', async () => {
      const { c } = await itemNovo();

      escolher(c, 'DA_VANTAGEM', { vantagemId: 31, nivel: 2 });
      escolher(c, 'DA_HABILIDADE', { origem: 'ITEM', nome: ' Punho de Pedra ', dano: '2D8 de dano', custo: 3 });
      c.adicionarEfeito();

      expect(c.efeitos()).toEqual([expect.not.objectContaining({ vantagemAlvoId: 31 })]);
      expect(c.efeitos()[0]).toEqual(expect.objectContaining({
        habilidadeNome: 'Punho de Pedra', habilidadeDano: '2D8 de dano', habilidadeCusto: 3,
      }));
      expect(c.descreverEfeito(c.efeitos()[0])).toBe('Dá a habilidade Punho de Pedra: 2D8 de dano, 3 de essência');
    });

    it('sem nome na habilidade só do item, mostra o erro no campo e não adiciona nada', async () => {
      const { c, configApiMock } = await itemNovo();

      escolher(c, 'DA_HABILIDADE', { origem: 'ITEM', nome: '  ' });
      c.adicionarEfeito();

      expect(c.erroDaDadiva()).toEqual({
        campo: 'alvo', mensagem: 'Escolha uma habilidade da lista ou escreva uma só deste item.',
      });
      expect(c.efeitos()).toEqual([]);
      expect(configApiMock.addItemEfeito).not.toHaveBeenCalled();
    });

    it('tira o erro do campo assim que ele é mexido', async () => {
      const { c } = await itemNovo();
      escolher(c, 'DA_HABILIDADE', { origem: 'ITEM' });
      c.adicionarEfeito();

      c.mudarDadiva({ ...c.novaDadiva(), nome: 'Punho de Pedra' });

      expect(c.erroDaDadiva()).toBeNull();
    });

    it('recusa o que o item já dá e o nível acima do máximo', async () => {
      const { c } = await itemNovo();
      escolher(c, 'DA_VANTAGEM', { vantagemId: 31, nivel: 2 });
      c.adicionarEfeito();

      escolher(c, 'DA_VANTAGEM', { vantagemId: 31, nivel: 3 });
      c.adicionarEfeito();
      expect(c.erroDaDadiva()).toEqual({ campo: 'alvo', mensagem: 'Este item já dá isso.' });

      escolher(c, 'DA_VANTAGEM', { vantagemId: 31, nivel: 9 });
      c.adicionarEfeito();
      expect(c.erroDaDadiva()).toEqual({ campo: 'nivel', mensagem: 'O nível vai de 1 a 5.' });
      expect(c.efeitos()).toHaveLength(1);
    });

    it('com "Itens que dão algo" desligado, os três somem do seletor e o salvo continua', async () => {
      const { c } = await itemNovo();
      escolher(c, 'DA_VANTAGEM', { vantagemId: 31, nivel: 2 });
      c.adicionarEfeito();

      TestBed.inject(PartesJogoService).aplicar(10, { partes: { ITENS_QUE_DAO: false } });
      const tipos = () => c.tipoEfeitoOptions().map((o: { value: string }) => o.value);

      expect(tipos()).not.toEqual(expect.arrayContaining(['DA_VANTAGEM']));
      expect(tipos()).not.toEqual(expect.arrayContaining(['DA_HABILIDADE']));
      expect(c.descreverEfeito(c.efeitos()[0]))
        .toBe('Dá a vantagem Força Bruta, nível 2 · sem efeito: itens que dão algo desligados');

      c.editarEfeito(c.efeitos()[0]);
      expect(tipos()).toContain('DA_VANTAGEM');
    });
  });
});
