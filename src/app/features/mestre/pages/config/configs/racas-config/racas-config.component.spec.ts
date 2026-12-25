/**
 * RacasConfigComponent — Spec
 *
 * NOTA JIT: Usa overrideTemplate para evitar NG0950 dos componentes filhos com
 * input.required() (BaseConfigTableComponent) em modo JIT no Vitest.
 *
 * Foco: indicador de penalidade, resumo da lista,
 * filtros, abertura de drawer, pontos por nível (T7), vantagens pré-definidas (T7).
 */
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { signal } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { RacasConfigComponent } from './racas-config.component';
import { RacaConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  Raca,
  RacaBonusAtributo,
  RacaClassePermitida,
  RacaPontosConfig,
  RacaVantagemPreDefinida,
  VantagemConfig,
} from '@core/models';
import { ToastService } from '@services/toast.service';
import { CurrentGameService } from '@core/services/current-game.service';

// ============================================================
// Dados de teste
// ============================================================

const bonusPositivo: RacaBonusAtributo = {
  id: 30,
  atributoId: 3,
  atributoNome: 'Vigor',
  bonus: 2,
};

const bonusNegativo: RacaBonusAtributo = {
  id: 31,
  atributoId: 4,
  atributoNome: 'Força',
  bonus: -1,
};

const classePermitida: RacaClassePermitida = {
  id: 40,
  classeId: 7,
  classeNome: 'Mago',
};

const outraClassePermitida: RacaClassePermitida = {
  id: 41,
  classeId: 8,
  classeNome: 'Arqueiro',
};

const racaSemRestricao: Raca = {
  id: 1,
  jogoId: 10,
  nome: 'Humano',
  descricao: 'Raça versátil',
  ordemExibicao: 1,
  bonusAtributos: [bonusPositivo],
  classesPermitidas: [],
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const racaComRestricao: Raca = {
  id: 2,
  jogoId: 10,
  nome: 'Elfo',
  descricao: 'Raça élfica',
  ordemExibicao: 2,
  bonusAtributos: [bonusNegativo],
  classesPermitidas: [classePermitida, outraClassePermitida],
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

// ─── Dados T7 ──────────────────────────────────────────────────────────────────

const pontosNivel1: RacaPontosConfig = {
  id: 100,
  racaId: 1,
  nivel: 1,
  pontosAtributo: 2,
  pontosVantagem: 1,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const pontosNivel5: RacaPontosConfig = {
  id: 101,
  racaId: 1,
  nivel: 5,
  pontosAtributo: 3,
  pontosVantagem: 2,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const vantagemVisaoNoturna: VantagemConfig = {
  id: 50,
  jogoId: 10,
  nome: 'Visão Noturna',
  sigla: null,
  descricao: 'Enxerga no escuro',
  categoriaVantagemId: 1,
  categoriaNome: 'Racial',
  nivelMaximo: 1,
  formulaCusto: null,
  descricaoEfeito: null,
  ordemExibicao: 1,
  preRequisitos: [],
  efeitos: [],
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const vantagemPreDefinida: RacaVantagemPreDefinida = {
  id: 200,
  racaId: 1,
  nivel: 1,
  vantagemConfigId: 50,
  vantagemConfigNome: 'Visão Noturna',
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

// ============================================================
// Helpers de mock
// ============================================================

function criarRacaServiceMock(racas: Raca[] = [], temJogo = true) {
  const jogoAtual = temJogo ? { id: 10, nome: 'Campanha Teste', ativo: true } : null;
  return {
    loadItems:      vi.fn().mockReturnValue(of(racas)),
    createItem:     vi.fn().mockReturnValue(of(racaSemRestricao)),
    updateItem:     vi.fn().mockReturnValue(of(racaSemRestricao)),
    deleteItem:     vi.fn().mockReturnValue(of(void 0)),
    currentGameId:  () => (temJogo ? 10 : null),
    hasCurrentGame: () => temJogo,
    currentGame:    () => jogoAtual,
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

function criarConfigApiMock(
  pontosConfigList: RacaPontosConfig[] = [],
  vantagensPreDefList: RacaVantagemPreDefinida[] = [],
) {
  return {
    listAtributos:                  vi.fn().mockReturnValue(of([])),
    listClasses:                    vi.fn().mockReturnValue(of([])),
    listVantagens:                  vi.fn().mockReturnValue(of([vantagemVisaoNoturna])),
    addRacaBonusAtributo:           vi.fn().mockReturnValue(of(bonusPositivo)),
    removeRacaBonusAtributo:        vi.fn().mockReturnValue(of(void 0)),
    addRacaClassePermitida:         vi.fn().mockReturnValue(of(classePermitida)),
    removeRacaClassePermitida:      vi.fn().mockReturnValue(of(void 0)),
    getRaca:                        vi.fn().mockReturnValue(of(racaSemRestricao)),
    salvarAparenciaRaca:            vi.fn().mockReturnValue(of(racaSemRestricao)),
    reordenarRacas:                 vi.fn().mockReturnValue(of(void 0)),
    // T7 — Pontos por Nível
    listRacaPontosConfig:           vi.fn().mockReturnValue(of(pontosConfigList)),
    createRacaPontosConfig:         vi.fn().mockReturnValue(of(pontosNivel1)),
    updateRacaPontosConfig:         vi.fn().mockReturnValue(of(pontosNivel1)),
    deleteRacaPontosConfig:         vi.fn().mockReturnValue(of(void 0)),
    // T7 — Vantagens Pré-definidas
    listEquipamentosIniciais:       vi.fn().mockReturnValue(of([])),
    listRacaVantagensPreDefinidas:  vi.fn().mockReturnValue(of(vantagensPreDefList)),
    createRacaVantagemPreDefinida:  vi.fn().mockReturnValue(of(vantagemPreDefinida)),
    deleteRacaVantagemPreDefinida:  vi.fn().mockReturnValue(of(void 0)),
  };
}

// Template stub: renderiza elementos necessários para os testes
const TEMPLATE_STUB = `
  <div id="racas-config-stub">
    @if (hasGame()) {
      <span id="jogo-ativo">{{ currentGameName() }}</span>
    }
    @if (!hasGame()) {
      <p id="sem-jogo">Nenhum jogo selecionado</p>
    }
    @for (raca of racasComInfo(); track raca.id) {
      <span class="resumo">{{ raca.resumo }}</span>
    }
    @if (selectedRaca()?.bonusAtributos?.length) {
      @for (bonus of selectedRaca()!.bonusAtributos; track bonus.id) {
        <span class="bonus-valor" [attr.data-bonus]="bonus.bonus">
          {{ bonus.bonus > 0 ? '+' : '' }}{{ bonus.bonus }}
        </span>
        @if (bonus.bonus < 0) {
          <span class="penalidade-label">(penalidade)</span>
        }
      }
    }
    @if (selectedRaca()?.classesPermitidas?.length === 0) {
      <span id="sem-restricao">Todas as classes são permitidas</span>
    }
    <!-- T7: pontos por nível -->
    @for (p of pontosConfig(); track p.id) {
      <span class="pontos-row" [attr.data-nivel]="p.nivel">
        Nível {{ p.nivel }}: Atributo={{ p.pontosAtributo }}, Vantagem={{ p.pontosVantagem }}
      </span>
    }
    @if (!pontosConfig().length) {
      <span id="sem-pontos">Nenhum nível configurado</span>
    }
    <!-- T7: vantagens pré-definidas -->
    @for (v of vantagensPreDefinidas(); track v.id) {
      <span class="vantagem-predefinida-row" [attr.data-id]="v.id">
        {{ v.vantagemConfigNome }}
      </span>
    }
    @if (!vantagensPreDefinidas().length) {
      <span id="sem-vantagens-predefinidas">Nenhuma vantagem pré-definida</span>
    }
  </div>
`;

async function renderRacas(
  racas: Raca[] = [racaSemRestricao, racaComRestricao],
  temJogo = true,
  pontosConfigList: RacaPontosConfig[] = [],
  vantagensPreDefList: RacaVantagemPreDefinida[] = [],
) {
  const racaServiceMock        = criarRacaServiceMock(racas, temJogo);
  const currentGameServiceMock = criarCurrentGameServiceMock(temJogo);
  const toastServiceMock       = criarToastServiceMock();
  const configApiMock          = criarConfigApiMock(pontosConfigList, vantagensPreDefList);

  const result = await render(RacasConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideTemplate(RacasConfigComponent, TEMPLATE_STUB);
    },
    providers: [
      { provide: RacaConfigService,    useValue: racaServiceMock },
      { provide: CurrentGameService,   useValue: currentGameServiceMock },
      { provide: ToastService,         useValue: toastServiceMock },
      { provide: ConfigApiService,     useValue: configApiMock },
      ConfirmationService,
    ],
  });

  const confirmationService = result.fixture.componentRef.injector.get(ConfirmationService);

  return { ...result, racaServiceMock, toastServiceMock, configApiMock, confirmationService };
}

// ============================================================
// Testes
// ============================================================

describe('RacasConfigComponent', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // 1. Carregamento e inicialização
  // ----------------------------------------------------------

  describe('carregamento de dados', () => {
    it('deve chamar loadItems ao inicializar quando há jogo selecionado', async () => {
      const { racaServiceMock } = await renderRacas();

      expect(racaServiceMock.loadItems).toHaveBeenCalledTimes(1);
    });

    it('deve exibir aviso de sem jogo quando hasGame é false', async () => {
      await renderRacas([], false);

      expect(screen.getByText('Nenhum jogo selecionado')).toBeTruthy();
    });

    it('não deve chamar loadItems quando não há jogo selecionado', async () => {
      const { racaServiceMock } = await renderRacas([], false);

      expect(racaServiceMock.loadItems).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // 2. Computed racasComInfo — coluna de restrição
  // ----------------------------------------------------------

  describe('racasComInfo — computed de restrição de classes', () => {
    it('o resumo diz "todas as classes" para raça sem classesPermitidas', async () => {
      const { fixture } = await renderRacas([racaSemRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const info = comp.racasComInfo();
      expect(info[0].resumo).toContain('todas as classes');
    });

    it('o resumo conta "2 classes" para raça com 2 classesPermitidas', async () => {
      const { fixture } = await renderRacas([racaComRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const info = comp.racasComInfo();
      expect(info[0].resumo).toContain('2 classes');
    });

    it('deve exibir "todas as classes" na tabela para raça sem classesPermitidas', async () => {
      await renderRacas([racaSemRestricao]);

      expect(screen.getByText(/todas as classes/)).toBeTruthy();
    });

    it('deve exibir "2 classes" na tabela para raça com 2 classesPermitidas', async () => {
      await renderRacas([racaComRestricao]);

      expect(screen.getByText(/2 classes/)).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 3. Indicador textual de penalidade
  // ----------------------------------------------------------

  describe('indicador de penalidade em RacaBonusAtributo', () => {
    it('deve exibir "(penalidade)" para bonus com valor negativo', async () => {
      const { fixture } = await renderRacas([racaComRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaComRestricao);
      fixture.detectChanges();

      expect(screen.getByText('(penalidade)')).toBeTruthy();
    });

    it('não deve exibir "(penalidade)" para bonus com valor positivo', async () => {
      const { fixture } = await renderRacas([racaSemRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      fixture.detectChanges();

      expect(screen.queryByText('(penalidade)')).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 4. Classes permitidas — estado vazio
  // ----------------------------------------------------------

  describe('estado vazio de classesPermitidas', () => {
    it('deve exibir "Todas as classes são permitidas" quando classesPermitidas é vazio', async () => {
      const { fixture } = await renderRacas([racaSemRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      fixture.detectChanges();

      expect(screen.getByText('Todas as classes são permitidas')).toBeTruthy();
    });

    it('não deve exibir "Todas as classes são permitidas" quando há restrições', async () => {
      const { fixture } = await renderRacas([racaComRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaComRestricao);
      fixture.detectChanges();

      expect(screen.queryByText('Todas as classes são permitidas')).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 5. Abertura de drawer
  // ----------------------------------------------------------

  describe('abertura do drawer', () => {
    it('deve abrir o drawer ao chamar openDrawer()', async () => {
      const { fixture } = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      fixture.detectChanges();

      expect(comp.drawerVisible()).toBe(true);
    });

    it('deve colocar editMode = false ao abrir para nova raça', async () => {
      const { fixture } = await renderRacas();

      fixture.componentInstance.openDrawer();
      fixture.detectChanges();

      expect(fixture.componentInstance.editMode()).toBe(false);
    });

    it('deve colocar editMode = true ao abrir para editar raça existente', async () => {
      const { fixture } = await renderRacas();

      fixture.componentInstance.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      expect(fixture.componentInstance.editMode()).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // 6. Filtro de busca
  // ----------------------------------------------------------

  describe('filtro de busca (filteredItems)', () => {
    it('deve retornar todos os items quando busca está vazia', async () => {
      const { fixture } = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.searchQuery.set('');
      fixture.detectChanges();

      expect(comp.filteredItems().length).toBe(2);
    });

    it('deve filtrar raças pelo nome (case-insensitive)', async () => {
      const { fixture } = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.searchQuery.set('humano');
      fixture.detectChanges();

      const filtered = comp.filteredItems();
      expect(filtered.length).toBe(1);
      expect(filtered[0].nome).toBe('Humano');
    });

    it('deve manter racasComInfo sincronizado com filteredItems', async () => {
      const { fixture } = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.searchQuery.set('elfo');
      fixture.detectChanges();

      const racasInfo = comp.racasComInfo();
      expect(racasInfo.length).toBe(1);
      expect(racasInfo[0].nome).toBe('Elfo');
      expect(racasInfo[0].resumo).toContain('2 classes');
    });
  });

  // ----------------------------------------------------------
  // 7. T7 — Cenário T7-01: Listar Pontos por Nível da Raça
  // ----------------------------------------------------------

  describe('T7 — Pontos por Nível', () => {
    it('deve exibir pontos config quando openDrawer é chamado com raça existente', async () => {
      const { fixture, configApiMock } = await renderRacas(
        [racaSemRestricao],
        true,
        [pontosNivel1],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      expect(configApiMock.listRacaPontosConfig).toHaveBeenCalledWith(racaSemRestricao.id);
    });

    it('deve carregar e exibir linhas de pontos config na aba', async () => {
      const { fixture } = await renderRacas(
        [racaSemRestricao],
        true,
        [pontosNivel1],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      // O sinal pontosConfig deve estar populado após o load
      const lista = comp.pontosConfig();
      expect(lista.length).toBe(1);
      expect(lista[0].nivel).toBe(1);
      expect(lista[0].pontosAtributo).toBe(2);
      expect(lista[0].pontosVantagem).toBe(1);
    });

    it('deve exibir "Nenhum nível configurado" quando pontos config está vazio', async () => {
      const { fixture } = await renderRacas([racaSemRestricao], true, []);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      expect(screen.getByText('Nenhum nível configurado')).toBeTruthy();
    });

    it('deve chamar createRacaPontosConfig ao salvar formulário de novo nível', async () => {
      const { fixture, configApiMock } = await renderRacas([racaSemRestricao], true, []);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp.salvarPontos({ id: null, dto: { nivel: 3, pontosAtributo: 2, pontosVantagem: 1 } });
      fixture.detectChanges();

      expect(configApiMock.createRacaPontosConfig).toHaveBeenCalledWith(
        racaSemRestricao.id,
        { nivel: 3, pontosAtributo: 2, pontosVantagem: 1 },
      );
    });

    it('deve chamar updateRacaPontosConfig ao salvar edição de nível existente', async () => {
      const { fixture, configApiMock } = await renderRacas(
        [racaSemRestricao], true, [pontosNivel1],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp.salvarPontos({
        id: pontosNivel1.id,
        dto: { nivel: pontosNivel1.nivel, pontosAtributo: 5, pontosVantagem: pontosNivel1.pontosVantagem },
      });
      fixture.detectChanges();

      expect(configApiMock.updateRacaPontosConfig).toHaveBeenCalledWith(
        racaSemRestricao.id,
        pontosNivel1.id,
        { nivel: pontosNivel1.nivel, pontosAtributo: 5, pontosVantagem: pontosNivel1.pontosVantagem },
      );
    });

    it('não duplica o toast do interceptor quando o nível já existe (409)', async () => {
      const { fixture, configApiMock, toastServiceMock } = await renderRacas(
        [racaSemRestricao], true, [],
      );
      configApiMock.createRacaPontosConfig.mockReturnValue(
        throwError(() => ({ status: 409 })),
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp.salvarPontos({ id: null, dto: { nivel: 1, pontosAtributo: 0, pontosVantagem: 0 } });
      fixture.detectChanges();

      expect(toastServiceMock.error).not.toHaveBeenCalled();
    });

    it('deve chamar deleteRacaPontosConfig e recarregar após confirmação', async () => {
      const { fixture, configApiMock } = await renderRacas(
        [racaSemRestricao], true, [pontosNivel5],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      // Simula deletar diretamente (sem confirmação)
      comp['deletePontosConfig'](pontosNivel5.id);
      fixture.detectChanges();

      expect(configApiMock.deleteRacaPontosConfig).toHaveBeenCalledWith(
        racaSemRestricao.id,
        pontosNivel5.id,
      );
      expect(configApiMock.listRacaPontosConfig).toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // 8. T7 — Cenário T7-02: Adicionar Vantagem Pré-definida
  // ----------------------------------------------------------

  describe('T7 — Vantagens Pré-definidas', () => {
    it('deve carregar vantagens pré-definidas ao abrir drawer com raça existente', async () => {
      const { fixture, configApiMock } = await renderRacas(
        [racaSemRestricao], true, [], [vantagemPreDefinida],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      expect(configApiMock.listRacaVantagensPreDefinidas).toHaveBeenCalledWith(racaSemRestricao.id);
    });

    it('deve exibir vantagem pré-definida carregada', async () => {
      const { fixture } = await renderRacas(
        [racaSemRestricao], true, [], [vantagemPreDefinida],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      const lista = comp.vantagensPreDefinidas();
      expect(lista.length).toBe(1);
      expect(lista[0].vantagemConfigNome).toBe('Visão Noturna');
    });

    it('deve exibir "Nenhuma vantagem pré-definida" quando lista está vazia', async () => {
      const { fixture } = await renderRacas([racaSemRestricao], true, [], []);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(racaSemRestricao);
      fixture.detectChanges();

      expect(screen.getByText('Nenhuma vantagem pré-definida')).toBeTruthy();
    });

    it('deve chamar createRacaVantagemPreDefinida ao adicionar vantagem', async () => {
      const { fixture, configApiMock } = await renderRacas([racaSemRestricao], true, [], []);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp.vantagemFormNivel.set(1);
      comp.selectedVantagemId.set(vantagemVisaoNoturna.id);
      comp.addVantagemPreDefinida();
      fixture.detectChanges();

      expect(configApiMock.createRacaVantagemPreDefinida).toHaveBeenCalledWith(
        racaSemRestricao.id,
        { nivel: 1, vantagemConfigId: vantagemVisaoNoturna.id },
      );
    });

    it('deve resetar formulário após adicionar vantagem com sucesso', async () => {
      const { fixture } = await renderRacas([racaSemRestricao], true, [], []);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp.vantagemFormNivel.set(3);
      comp.selectedVantagemId.set(vantagemVisaoNoturna.id);
      comp.addVantagemPreDefinida();
      fixture.detectChanges();

      expect(comp.selectedVantagemId()).toBeNull();
      expect(comp.vantagemFormNivel()).toBe(1);
    });

    it('deve chamar deleteRacaVantagemPreDefinida ao deletar vantagem pré-definida', async () => {
      const { fixture, configApiMock } = await renderRacas(
        [racaSemRestricao], true, [], [vantagemPreDefinida],
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp['deleteVantagemPreDefinida'](vantagemPreDefinida.id);
      fixture.detectChanges();

      expect(configApiMock.deleteRacaVantagemPreDefinida).toHaveBeenCalledWith(
        racaSemRestricao.id,
        vantagemPreDefinida.id,
      );
    });

    it('não duplica o toast do interceptor quando a vantagem é recusada', async () => {
      const { fixture, configApiMock, toastServiceMock } = await renderRacas(
        [racaSemRestricao], true, [], [],
      );
      configApiMock.createRacaVantagemPreDefinida.mockReturnValue(
        throwError(() => ({ status: 500 })),
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedRaca.set(racaSemRestricao);
      comp.vantagemFormNivel.set(1);
      comp.selectedVantagemId.set(vantagemVisaoNoturna.id);
      comp.addVantagemPreDefinida();
      fixture.detectChanges();

      expect(toastServiceMock.error).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // Reabrir e reordenar (FM-50, FM-03)
  // ----------------------------------------------------------

  describe('dados de cada raça', () => {
    async function tela() {
      const t = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { ...t, comp: t.fixture.componentInstance as any };
    }

    it('reabrir a raça mostra a classe recém-permitida, também na coluna', async () => {
      const { comp, configApiMock } = await tela();
      configApiMock.getRaca.mockReturnValue(
        of({ ...racaSemRestricao, classesPermitidas: [classePermitida] }),
      );

      comp.openDrawer(racaSemRestricao);
      comp.selectedClasseId.set(7);
      comp.addRacaClasse();
      comp.closeDrawer();
      const linha = comp.racasComInfo()[0];
      comp.openDrawer(racaSemRestricao);

      expect(linha.resumo).toContain('1 classe');
      expect(comp.selectedRaca().classesPermitidas).toEqual([classePermitida]);
    });

    it.each([
      ['aceita', of(void 0)],
      ['recusada', throwError(() => ({ status: 500 }))],
    ])('recarrega a lista depois da reordenação %s', async (_caso, resposta) => {
      const { comp, configApiMock, racaServiceMock, toastServiceMock } = await tela();
      configApiMock.reordenarRacas.mockReturnValue(resposta);
      racaServiceMock.loadItems.mockClear();

      comp.handleReorder([{ itemId: 1, novaOrdem: 1 }]);

      expect(racaServiceMock.loadItems).toHaveBeenCalledTimes(1);
      // A recusa já é avisada pelo interceptor
      expect(toastServiceMock.error).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // Respostas lentas
  // ----------------------------------------------------------

  describe('respostas lentas', () => {
    it.each([
      ['listRacaPontosConfig', 'loadingPontosConfig', 'erroPontos'],
      ['listRacaVantagensPreDefinidas', 'loadingVantagens', 'erroVantagens'],
    ] as const)('%s: falha atrasada de uma raça não marca a outra', async (chamada, carregando, erro) => {
      const { fixture, configApiMock } = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const daPrimeira = new Subject<never[]>();
      const daSegunda = new Subject<never[]>();
      configApiMock[chamada].mockReturnValueOnce(daPrimeira).mockReturnValueOnce(daSegunda);

      comp.openDrawer(racaSemRestricao);
      comp.closeDrawer();
      comp.openDrawer(racaComRestricao);
      daPrimeira.error({ status: 500 });

      expect(comp[erro]()).toBe(false);
      expect(comp[carregando]()).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // Resposta atrasada de uma seção de A com B aberto
  // ----------------------------------------------------------

  describe('seção de uma raça respondendo com outra aberta', () => {
    async function tela() {
      const t = await renderRacas();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = t.fixture.componentInstance as any;
      vi.spyOn(t.confirmationService, 'confirm').mockImplementation((c) => {
        c.accept?.();
        return t.confirmationService;
      });
      return { ...t, comp };
    }

    const preencherBonus = (c: any) => { c.selectedAtributoId.set(9); c.addRacaBonus(); };
    const preencherClasse = (c: any) => { c.selectedClasseId.set(9); c.addRacaClasse(); };
    const preencherVantagem = (c: any) => { c.selectedVantagemId.set(9); c.addVantagemPreDefinida(); };

    it('salvar pontos de A não deixa os pontos de B carregando', async () => {
      const { comp, configApiMock, toastServiceMock } = await tela();
      const resposta = new Subject<unknown>();
      configApiMock.createRacaPontosConfig.mockReturnValue(resposta);

      comp.openDrawer(racaSemRestricao);
      comp.salvarPontos({ id: null, dto: { nivel: 2, pontosAtributo: 1, pontosVantagem: 1 } });
      comp.closeDrawer();
      comp.openDrawer(racaComRestricao);
      configApiMock.listRacaPontosConfig.mockClear().mockReturnValue(new Subject());
      resposta.next({});

      expect(comp.loadingPontosConfig()).toBe(false);
      expect(configApiMock.listRacaPontosConfig).not.toHaveBeenCalled();
      expect(toastServiceMock.success).toHaveBeenCalledWith(expect.stringContaining('Humano'), 'Sucesso');
    });

    it.each([
      ['bônus', 'addRacaBonusAtributo', preencherBonus, 'selectedAtributoId'],
      ['classe', 'addRacaClassePermitida', preencherClasse, 'selectedClasseId'],
      ['vantagem', 'createRacaVantagemPreDefinida', preencherVantagem, 'selectedVantagemId'],
    ] as const)('adicionar %s em A não apaga a escolha feita em B', async (_nome, chamada, enviar, campo) => {
      const { comp, configApiMock, toastServiceMock } = await tela();
      const resposta = new Subject<unknown>();
      configApiMock[chamada].mockReturnValue(resposta);

      comp.openDrawer(racaSemRestricao);
      enviar(comp);
      comp.closeDrawer();
      comp.openDrawer(racaComRestricao);
      comp[campo].set(7);
      resposta.next({});

      expect(comp[campo]()).toBe(7);
      expect(toastServiceMock.success).toHaveBeenCalledWith(expect.stringContaining('Humano'), 'Sucesso');
    });

    it.each([
      ['deleteRacaPontosConfig', 'listRacaPontosConfig', 'confirmDeletePontosConfig'],
      ['deleteRacaVantagemPreDefinida', 'listRacaVantagensPreDefinidas', 'confirmDeleteVantagemPreDefinida'],
    ] as const)('%s atrasado não recarrega nada em B', async (chamada, lista, acao) => {
      const { comp, configApiMock } = await tela();
      const resposta = new Subject<unknown>();
      configApiMock[chamada].mockReturnValue(resposta);

      comp.openDrawer(racaSemRestricao);
      comp[acao](100);
      comp.closeDrawer();
      comp.openDrawer(racaComRestricao);
      configApiMock[lista].mockClear();
      resposta.next(undefined);

      expect(configApiMock[lista]).not.toHaveBeenCalled();
    });

    it('reabrir o mesmo registro antes da resposta pede a lista de novo', async () => {
      const { comp, configApiMock } = await tela();
      const resposta = new Subject<unknown>();
      configApiMock.createRacaPontosConfig.mockReturnValue(resposta);

      comp.openDrawer(racaSemRestricao);
      comp.salvarPontos({ id: null, dto: { nivel: 2, pontosAtributo: 1, pontosVantagem: 1 } });
      comp.closeDrawer();
      comp.openDrawer(racaSemRestricao);
      configApiMock.listRacaPontosConfig.mockClear();
      resposta.next({});

      expect(configApiMock.listRacaPontosConfig).toHaveBeenCalledWith(racaSemRestricao.id);
    });

    it('reabrir o mesmo registro recarrega as vantagens sem apagar a escolha nova', async () => {
      const { comp, configApiMock } = await tela();
      const resposta = new Subject<unknown>();
      configApiMock.createRacaVantagemPreDefinida.mockReturnValue(resposta);

      comp.openDrawer(racaSemRestricao);
      comp.selectedVantagemId.set(9);
      comp.addVantagemPreDefinida();
      comp.closeDrawer();
      comp.openDrawer(racaSemRestricao);
      comp.selectedVantagemId.set(7);
      configApiMock.listRacaVantagensPreDefinidas.mockClear();
      resposta.next({});

      expect(configApiMock.listRacaVantagensPreDefinidas).toHaveBeenCalledWith(racaSemRestricao.id);
      expect(comp.selectedVantagemId()).toBe(7);
    });

    it('lista atrasada da abertura anterior não vale na reabertura da mesma raça', async () => {
      const { comp, configApiMock } = await tela();
      const antiga = new Subject<never[]>();
      configApiMock.listRacaPontosConfig.mockReturnValueOnce(antiga).mockReturnValue(new Subject());

      comp.openDrawer(racaSemRestricao);
      comp.closeDrawer();
      comp.openDrawer(racaSemRestricao);
      antiga.next([]);

      expect(comp.loadingPontosConfig()).toBe(true);
    });

    it('o aviso do salvar diz o que foi enviado, não o que o diálogo atual faz', async () => {
      const { comp, racaServiceMock, toastServiceMock } = await tela();
      const resposta = new Subject<Raca>();
      racaServiceMock.updateItem.mockReturnValue(resposta);

      comp.openDrawer(racaSemRestricao);
      comp.save();
      comp.closeDrawer();
      comp.openDrawer();
      resposta.next(racaSemRestricao);

      expect(toastServiceMock.success).toHaveBeenCalledWith('Raça atualizada com sucesso', 'Sucesso');
    });
  });

  describe('aparência da raça (FE-33)', () => {
    const comLimites: Raca = { ...racaSemRestricao, alturaMin: 100, alturaMax: 140, coresOlhos: ['violeta'] };

    async function tela() {
      const t = await renderRacas([comLimites, racaComRestricao]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = t.fixture.componentInstance as any;
      return { ...t, comp };
    }

    it('altura aparece em metros e volta em centímetros', async () => {
      const { comp } = await tela();
      comp.openDrawer(comLimites);

      expect(comp.limite('alturaMin')).toBe(1);
      comp.mudarLimite('alturaMax', 1.55);
      expect(comp.aparencia().alturaMax).toBe(155);
    });

    it('salvar limpa um limite mandando o estado inteiro', async () => {
      const { comp, configApiMock } = await tela();
      configApiMock.salvarAparenciaRaca.mockReturnValue(of({ ...comLimites, alturaMin: null }));
      comp.openDrawer(comLimites);
      expect(comp.aparenciaMudou()).toBe(false);

      comp.mudarLimite('alturaMin', null);
      comp.salvarAparencia();

      expect(configApiMock.salvarAparenciaRaca).toHaveBeenCalledWith(1, {
        alturaMin: null, alturaMax: 140, idadeMin: null, idadeMax: null, pesoMin: null, pesoMax: null,
        coresOlhos: ['violeta'], coresCabelo: [], coresPele: [],
      });
      expect(comp.aparenciaMudou()).toBe(false);
    });

    it('resposta atrasada de um diálogo fechado não mexe no que está aberto', async () => {
      const { comp, configApiMock } = await tela();
      const resposta = new Subject<Raca>();
      configApiMock.salvarAparenciaRaca.mockReturnValue(resposta);
      comp.openDrawer(comLimites);
      comp.mudarLimite('alturaMin', 1.1);
      comp.salvarAparencia();

      comp.closeDrawer();
      comp.openDrawer(racaComRestricao);
      resposta.next({ ...comLimites, alturaMin: 110 });

      expect(comp.selectedRaca().id).toBe(2);
      expect(comp.aparencia().alturaMin).toBeNull();
    });

    it('não salva sozinho: fechar com mudança pergunta antes', async () => {
      const { comp, confirmationService } = await tela();
      const perguntar = vi.spyOn(confirmationService, 'confirm').mockReturnValue(confirmationService);
      comp.openDrawer(comLimites);
      comp.mudarCores('coresPele', ['azulada']);

      comp.pedirFechar();

      expect(perguntar.mock.calls[0][0].message).toContain('Aparência');
    });

    it('"o mínimo não pode passar do máximo" some quando o valor é corrigido', async () => {
      const { comp, configApiMock } = await tela();
      const erro = 'O mínimo não pode passar do máximo';
      configApiMock.salvarAparenciaRaca.mockReturnValue(
        throwError(() => ({ error: { errors: { alturaMin: erro, idadeMin: erro } } })),
      );
      comp.openDrawer(comLimites);
      comp.mudarLimite('alturaMin', 1.6);
      comp.mudarLimite('idadeMin', 30);
      comp.mudarLimite('idadeMax', 20);
      comp.salvarAparencia();

      comp.mudarLimite('alturaMin', 1.5);
      expect(comp.errosAparencia()).toEqual({ alturaMin: erro, idadeMin: erro });

      // Corrigido pelo outro campo do par
      comp.mudarLimite('idadeMax', 40);
      expect(comp.errosAparencia()).toEqual({ alturaMin: erro });
      comp.mudarLimite('alturaMin', 1.2);
      expect(comp.errosAparencia()).toEqual({});
    });
  });
});
