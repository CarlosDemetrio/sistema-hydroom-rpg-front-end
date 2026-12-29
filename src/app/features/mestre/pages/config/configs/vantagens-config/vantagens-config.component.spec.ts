/**
 * VantagensConfigComponent — Spec (Spec 023)
 *
 * Foco: aba de pré-requisitos polimórficos.
 * Cobre: chips de exibição por tipo, hint OR/AND, campos condicionais por tipo,
 * CTA no estado vazio, submissão de cada tipo, badge INSÓLITUS na listagem.
 *
 * Padrão JIT: overrideTemplate + Subject para Observables.
 */

import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { signal } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from 'primeng/api';

import { VantagensConfigComponent } from './vantagens-config.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import {
  VantagemConfig,
  VantagemPreRequisito,
  AddPreRequisitoDto,
} from '@core/models/vantagem-config.model';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { ClassePersonagem, Raca } from '@core/models/config.models';

// ============================================================
// Dados de teste
// ============================================================

const atributoForcaMock: AtributoConfig = {
  id: 1,
  jogoId: 10,
  nome: 'Força',
  abreviacao: 'FOR',
  descricao: null,
  formulaImpeto: null,
  descricaoImpeto: null,
  valorMinimo: 1,
  valorMaximo: 20,
  ordemExibicao: 1,
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const aptidaoMock: AptidaoConfig = {
  id: 2,
  jogoId: 10,
  tipoAptidaoId: 1,
  tipoAptidaoNome: 'Combate',
  nome: 'Atletismo',
  descricao: null,
  ordemExibicao: 1,
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const racaElfoMock: Raca = {
  id: 3,
  jogoId: 10,
  nome: 'Elfo',
  descricao: null,
  ordemExibicao: 1,
  bonusAtributos: [],
  classesPermitidas: [],
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const classeMagoMock: ClassePersonagem = {
  id: 4,
  jogoId: 10,
  nome: 'Mago',
  descricao: null,
  ordemExibicao: 1,
  bonusConfig: [],
  aptidaoBonus: [],
  pontosConfig: [],
  vantagensPreDefinidas: [],
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const vantagemTCOMock: VantagemConfig = {
  id: 10,
  jogoId: 10,
  nome: 'Treinamento em Combate Ofensivo',
  sigla: 'TCO',
  descricao: null,
  categoriaVantagemId: 1,
  categoriaNome: 'Combate',
  nivelMaximo: 3,
  formulaCusto: 'nivel * 2',
  descricaoEfeito: '+1 BBA',
  ordemExibicao: 1,
  tipoVantagem: 'VANTAGEM',
  preRequisitos: [],
  efeitos: [],
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const vantagemInsolitusMock: VantagemConfig = {
  id: 11,
  jogoId: 10,
  nome: 'Chama Sagrada',
  sigla: null,
  descricao: null,
  categoriaVantagemId: 1,
  categoriaNome: 'Divino',
  nivelMaximo: 1,
  formulaCusto: null,
  descricaoEfeito: null,
  ordemExibicao: 2,
  tipoVantagem: 'INSOLITUS',
  preRequisitos: [],
  efeitos: [],
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

// Pré-requisitos de cada tipo
const prVantagem: VantagemPreRequisito = {
  id: 1, vantagemId: 10, tipo: 'VANTAGEM',
  requisitoId: 11, requisitoNome: 'Chama Sagrada', nivelMinimo: 2,
};

const prRaca: VantagemPreRequisito = {
  id: 2, vantagemId: 10, tipo: 'RACA',
  racaId: 3, racaNome: 'Elfo',
};

const prClasse: VantagemPreRequisito = {
  id: 3, vantagemId: 10, tipo: 'CLASSE',
  classeId: 4, classeNome: 'Mago',
};

const prAtributo: VantagemPreRequisito = {
  id: 4, vantagemId: 10, tipo: 'ATRIBUTO',
  atributoId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', valorMinimo: 14,
};

const prNivel: VantagemPreRequisito = {
  id: 5, vantagemId: 10, tipo: 'NIVEL',
  valorMinimo: 5,
};

const prAptidao: VantagemPreRequisito = {
  id: 6, vantagemId: 10, tipo: 'APTIDAO',
  aptidaoId: 2, aptidaoNome: 'Atletismo', valorMinimo: 3,
};

// ============================================================
// Template stub para testes de lógica de componente
// (Evita NG0950 em modo JIT para componentes filhos com input.required())
// ============================================================

const TEMPLATE_STUB = `
  <div id="vantagens-config-stub">
    <!-- Indicador de jogo -->
    @if (hasGame()) {
      <span id="jogo-ativo">{{ currentGameName() }}</span>
    } @else {
      <span id="sem-jogo">Nenhum jogo selecionado</span>
    }

    <!-- Itens da lista principal -->
    @for (v of filteredItems(); track v.id) {
      <span class="vantagem-nome">{{ v.nome }}</span>
    }

    <!-- Dialog visível -->
    @if (drawerVisible()) {
      <div id="drawer-aberto">Dialog</div>

      <!-- Aba pré-requisitos -->
      <div id="aba-prerequisitos">

        <!-- Hint OR/AND -->
        <div data-testid="hint-or-and">
          Pré-requisitos do <strong>mesmo tipo</strong> são alternativos (OU).
        </div>

        <!-- Lista de pré-requisitos -->
        @if (selectedVantagem()?.preRequisitos?.length) {
          <div data-testid="lista-prerequisitos">
            @for (pr of selectedVantagem()!.preRequisitos; track pr.id) {
              <span class="chip-label">{{ labelPreRequisito(pr) }}</span>
              <button
                class="btn-remover-pr"
                [attr.data-pr-id]="pr.id"
                (click)="removePreRequisito(pr.id)"
              >Remover</button>
            }
          </div>
        } @else {
          <div data-testid="estado-vazio-prerequisitos">
            <button
              data-testid="btn-adicionar-primeiro-prerequisito"
              (click)="mostrarFormAdicionarPreRequisito.set(true)"
            >Adicionar primeiro pré-requisito</button>
          </div>
        }

        <!-- Formulário de adição -->
        @if (mostrarFormAdicionarPreRequisito()) {
          <div data-testid="form-adicionar-prerequisito">
            <select
              data-testid="select-tipo-prerequisito"
              (change)="onTipoPreRequisitoChange()"
            ></select>

            @if (novoPreRequisitoTipo() === 'VANTAGEM') {
              <div data-testid="campos-tipo-VANTAGEM">
                @for (v of vantagensDisponiveis(); track v.id) {
                  @if (v.tipoVantagem === 'INSOLITUS') {
                    <span class="badge-insolitus" [attr.data-vid]="v.id">INSÓLITUS</span>
                  }
                  <span class="opcao-vantagem" [attr.data-vid]="v.id">{{ v.nome }}</span>
                }
              </div>
            }
            @if (novoPreRequisitoTipo() === 'RACA') {
              <div data-testid="campos-tipo-RACA"></div>
            }
            @if (novoPreRequisitoTipo() === 'CLASSE') {
              <div data-testid="campos-tipo-CLASSE"></div>
            }
            @if (novoPreRequisitoTipo() === 'ATRIBUTO') {
              <div data-testid="campos-tipo-ATRIBUTO"></div>
            }
            @if (novoPreRequisitoTipo() === 'NIVEL') {
              <div data-testid="campos-tipo-NIVEL"></div>
            }
            @if (novoPreRequisitoTipo() === 'APTIDAO') {
              <div data-testid="campos-tipo-APTIDAO"></div>
            }

            <button
              data-testid="btn-confirmar-adicionar-prerequisito"
              [disabled]="!preRequisitoFormValido()"
              (click)="addPreRequisito()"
            >Adicionar</button>
          </div>
        }

        @if (!mostrarFormAdicionarPreRequisito() && selectedVantagem()?.preRequisitos?.length) {
          <button
            data-testid="btn-adicionar-prerequisito"
            (click)="mostrarFormAdicionarPreRequisito.set(true)"
          >Adicionar pré-requisito</button>
        }
      </div>

      <!-- Abas -->
      @if (editMode()) {
        <span id="edit-mode">edit</span>
      }
    }
  </div>
`;

// ============================================================
// Helpers de mock
// ============================================================

function criarConfigApiMock(opts: {
  vantagens?: VantagemConfig[];
  vantagemDetalhada?: VantagemConfig;
  addPreRequisitoSubject?: Subject<VantagemPreRequisito>;
} = {}) {
  const vantagens = opts.vantagens ?? [vantagemTCOMock, vantagemInsolitusMock];
  const addSubj   = opts.addPreRequisitoSubject ?? new Subject<VantagemPreRequisito>();

  return {
    listVantagens:            vi.fn().mockReturnValue(of(vantagens)),
    getVantagem:              vi.fn().mockReturnValue(of(opts.vantagemDetalhada ?? vantagemTCOMock)),
    addVantagemPreRequisito:  vi.fn().mockReturnValue(addSubj.asObservable()),
    removeVantagemPreRequisito: vi.fn().mockReturnValue(of(undefined)),
    listCategoriasVantagem:   vi.fn().mockReturnValue(of([])),
    listAtributos:            vi.fn().mockReturnValue(of([atributoForcaMock])),
    listAptidoes:             vi.fn().mockReturnValue(of([aptidaoMock])),
    listBonus:                vi.fn().mockReturnValue(of([])),
    listMembrosCorpo:         vi.fn().mockReturnValue(of([])),
    listDadosProspeccao:      vi.fn().mockReturnValue(of([])),
    listRacas:                vi.fn().mockReturnValue(of([racaElfoMock])),
    listClasses:              vi.fn().mockReturnValue(of([classeMagoMock])),
    listVantagemEfeitos:      vi.fn().mockReturnValue(of([])),
    reordenarVantagens:       vi.fn().mockReturnValue(of(undefined)),
  };
}

function criarCurrentGameServiceMock(temJogo = true) {
  const jogoAtual = temJogo ? { id: 10, nome: 'Campanha Teste', ativo: true } : null;
  return {
    currentGameId:  signal<number | null>(temJogo ? 10 : null),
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

// ============================================================
// Helper de render
// ============================================================

async function renderVantagens(opts: {
  vantagens?: VantagemConfig[];
  vantagemDetalhada?: VantagemConfig;
  addPreRequisitoSubject?: Subject<VantagemPreRequisito>;
  temJogo?: boolean;
} = {}) {
  const configApiMock          = criarConfigApiMock(opts);
  const currentGameServiceMock = criarCurrentGameServiceMock(opts.temJogo ?? true);
  const toastServiceMock       = criarToastServiceMock();

  const result = await render(VantagensConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideTemplate(VantagensConfigComponent, TEMPLATE_STUB);
      tb.overrideProvider(ConfirmationService, { useValue: { confirm: vi.fn() } });
    },
    providers: [
      { provide: ConfigApiService,   useValue: configApiMock },
      { provide: CurrentGameService, useValue: currentGameServiceMock },
      { provide: ToastService,       useValue: toastServiceMock },
    ],
  });

  return { ...result, configApiMock, toastServiceMock, currentGameServiceMock };
}

// ============================================================
// Testes
// ============================================================

describe('VantagensConfigComponent — aba pré-requisitos', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // 1. labelPreRequisito — labels legíveis por tipo
  // ----------------------------------------------------------

  describe('labelPreRequisito()', () => {
    let comp: VantagensConfigComponent;

    beforeEach(async () => {
      const { fixture } = await renderVantagens();
      comp = fixture.componentInstance;
    });

    it('deve retornar label correto para tipo VANTAGEM', () => {
      expect(comp.labelPreRequisito(prVantagem)).toBe('Vantagem: Chama Sagrada (nível 2)');
    });



    it('deve retornar label correto para tipo ATRIBUTO usando abreviação', () => {
      expect(comp.labelPreRequisito(prAtributo)).toBe('FOR \u2265 14');
    });

    it('deve retornar label correto para tipo NIVEL', () => {
      expect(comp.labelPreRequisito(prNivel)).toBe('Nível \u2265 5');
    });

    it('deve retornar label correto para tipo APTIDAO', () => {
      expect(comp.labelPreRequisito(prAptidao)).toBe('Aptidão: Atletismo \u2265 3');
    });

    it('deve usar atributoNome quando abreviacao não está disponível', () => {
      const pr: VantagemPreRequisito = {
        id: 99, vantagemId: 10, tipo: 'ATRIBUTO',
        atributoId: 1, atributoNome: 'Força', valorMinimo: 10,
      };
      expect(comp.labelPreRequisito(pr)).toBe('Força \u2265 10');
    });
  });

  // ----------------------------------------------------------
  // 2. Hint de lógica OR/AND — sempre visível na aba
  // ----------------------------------------------------------

  describe('hint OR/AND', () => {
    it('deve exibir hint de lógica OR/AND quando o drawer está aberto', async () => {
      const { fixture } = await renderVantagens({
        vantagemDetalhada: { ...vantagemTCOMock, preRequisitos: [prVantagem] },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      expect(screen.getByTestId('hint-or-and')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 3. Estado vazio — exibir CTA
  // ----------------------------------------------------------

  describe('estado vazio', () => {
    it('deve exibir estado vazio quando não há pré-requisitos', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer({ ...vantagemTCOMock, preRequisitos: [] });
      fixture.detectChanges();

      expect(screen.getByTestId('estado-vazio-prerequisitos')).toBeTruthy();
    });

    it('deve exibir botão CTA no estado vazio', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer({ ...vantagemTCOMock, preRequisitos: [] });
      fixture.detectChanges();

      expect(screen.getByTestId('btn-adicionar-primeiro-prerequisito')).toBeTruthy();
    });

    it('CTA no estado vazio deve abrir formulário de adição ao clicar', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer({ ...vantagemTCOMock, preRequisitos: [] });
      fixture.detectChanges();

      const btn = screen.getByTestId('btn-adicionar-primeiro-prerequisito');
      btn.click();
      fixture.detectChanges();

      expect(screen.getByTestId('form-adicionar-prerequisito')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 4. Lista de chips de pré-requisitos
  // ----------------------------------------------------------

  describe('lista de chips de pré-requisitos', () => {
    it('deve exibir chip com label para tipo VANTAGEM', async () => {
      const { fixture } = await renderVantagens({
        vantagemDetalhada: { ...vantagemTCOMock, preRequisitos: [prVantagem] },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prVantagem] });
      comp.drawerVisible.set(true);
      fixture.detectChanges();

      expect(screen.getByText('Vantagem: Chama Sagrada (nível 2)')).toBeTruthy();
    });


    it('deve exibir chip com label para tipo ATRIBUTO com abreviação', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prAtributo] });
      comp.drawerVisible.set(true);
      fixture.detectChanges();

      expect(screen.getByText('FOR \u2265 14')).toBeTruthy();
    });

    it('deve exibir chip com label para tipo NIVEL', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prNivel] });
      comp.drawerVisible.set(true);
      fixture.detectChanges();

      expect(screen.getByText('Nível \u2265 5')).toBeTruthy();
    });

    it('deve exibir chip com label para tipo APTIDAO', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prAptidao] });
      comp.drawerVisible.set(true);
      fixture.detectChanges();

      expect(screen.getByText('Aptidão: Atletismo \u2265 3')).toBeTruthy();
    });

    it('deve exibir múltiplos chips quando há vários pré-requisitos', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prVantagem, prAtributo, prNivel] });
      comp.drawerVisible.set(true);
      fixture.detectChanges();

      expect(screen.getByText('Vantagem: Chama Sagrada (nível 2)')).toBeTruthy();
      expect(screen.getByText('FOR \u2265 14')).toBeTruthy();
      expect(screen.getByText('Nível \u2265 5')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 5. Formulário de adição — campos condicionais por tipo
  // ----------------------------------------------------------

  describe('campos condicionais por tipo', () => {
    it('deve exibir campos de VANTAGEM quando tipo selecionado é VANTAGEM', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('VANTAGEM');
      fixture.detectChanges();

      expect(screen.getByTestId('campos-tipo-VANTAGEM')).toBeTruthy();
    });



    it('deve exibir campos de ATRIBUTO quando tipo selecionado é ATRIBUTO', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('ATRIBUTO');
      fixture.detectChanges();

      expect(screen.getByTestId('campos-tipo-ATRIBUTO')).toBeTruthy();
    });

    it('deve exibir campos de NIVEL quando tipo selecionado é NIVEL', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('NIVEL');
      fixture.detectChanges();

      expect(screen.getByTestId('campos-tipo-NIVEL')).toBeTruthy();
    });

    it('deve exibir campos de APTIDAO quando tipo selecionado é APTIDAO', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('APTIDAO');
      fixture.detectChanges();

      expect(screen.getByTestId('campos-tipo-APTIDAO')).toBeTruthy();
    });

    it('deve ocultar campos de outros tipos quando VANTAGEM está selecionado', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('VANTAGEM');
      fixture.detectChanges();

      expect(document.querySelector('[data-testid="campos-tipo-RACA"]')).toBeNull();
      expect(document.querySelector('[data-testid="campos-tipo-CLASSE"]')).toBeNull();
      expect(document.querySelector('[data-testid="campos-tipo-NIVEL"]')).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 6. preRequisitoFormValido() — computed de validação
  // ----------------------------------------------------------

  describe('preRequisitoFormValido()', () => {
    it('deve ser false quando tipo não está selecionado', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set(null);

      expect(comp.preRequisitoFormValido()).toBe(false);
    });

    it('deve ser false para VANTAGEM sem vantagem selecionada', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('VANTAGEM');
      comp.novoPreRequisitoVantagemId.set(null);

      expect(comp.preRequisitoFormValido()).toBe(false);
    });

    it('deve ser true para VANTAGEM com vantagem selecionada', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('VANTAGEM');
      comp.novoPreRequisitoVantagemId.set(11);

      expect(comp.preRequisitoFormValido()).toBe(true);
    });



    it('deve ser false para ATRIBUTO sem valorMinimo', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('ATRIBUTO');
      comp.novoPreRequisitoAtributoId.set(1);
      comp.novoPreRequisitoValorMinimo.set(null);

      expect(comp.preRequisitoFormValido()).toBe(false);
    });

    it('deve ser true para ATRIBUTO com atributo e valorMinimo preenchidos', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('ATRIBUTO');
      comp.novoPreRequisitoAtributoId.set(1);
      comp.novoPreRequisitoValorMinimo.set(14);

      expect(comp.preRequisitoFormValido()).toBe(true);
    });

    it('deve ser true para NIVEL com valorMinimo preenchido', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(5);

      expect(comp.preRequisitoFormValido()).toBe(true);
    });

    it('deve ser false para NIVEL sem valorMinimo', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(null);

      expect(comp.preRequisitoFormValido()).toBe(false);
    });

    it('deve ser true para APTIDAO com aptidão e valorMinimo preenchidos', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.novoPreRequisitoTipo.set('APTIDAO');
      comp.novoPreRequisitoAptidaoId.set(2);
      comp.novoPreRequisitoValorMinimo.set(3);

      expect(comp.preRequisitoFormValido()).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // 7. addPreRequisito() — submissão com cada tipo
  // ----------------------------------------------------------

  describe('addPreRequisito()', () => {

    it('deve chamar addVantagemPreRequisito com dto correto para tipo VANTAGEM', async () => {
      const addSubj = new Subject<VantagemPreRequisito>();
      const { fixture, configApiMock } = await renderVantagens({ addPreRequisitoSubject: addSubj });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      comp.novoPreRequisitoTipo.set('VANTAGEM');
      comp.novoPreRequisitoVantagemId.set(11);
      comp.novoPreRequisitoNivelMinimo.set(2);

      comp.addPreRequisito();

      const esperado: AddPreRequisitoDto = { tipo: 'VANTAGEM', requisitoId: 11, nivelMinimo: 2 };
      expect(configApiMock.addVantagemPreRequisito).toHaveBeenCalledWith(10, esperado);
    });



    it('deve chamar addVantagemPreRequisito com dto correto para tipo ATRIBUTO', async () => {
      const addSubj = new Subject<VantagemPreRequisito>();
      const { fixture, configApiMock } = await renderVantagens({ addPreRequisitoSubject: addSubj });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      comp.novoPreRequisitoTipo.set('ATRIBUTO');
      comp.novoPreRequisitoAtributoId.set(1);
      comp.novoPreRequisitoValorMinimo.set(14);

      comp.addPreRequisito();

      const esperado: AddPreRequisitoDto = { tipo: 'ATRIBUTO', atributoId: 1, valorMinimo: 14 };
      expect(configApiMock.addVantagemPreRequisito).toHaveBeenCalledWith(10, esperado);
    });

    it('deve oferecer o tipo "Bônus" e chamar o servidor com bonusId e valorMinimo', async () => {
      const { fixture, configApiMock } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.tiposPreRequisito).toContainEqual({ label: 'Bônus', value: 'BONUS' });
      comp.selectedVantagem.set(vantagemTCOMock);
      comp.novoPreRequisitoTipo.set('BONUS');
      comp.onTipoPreRequisitoChange();
      expect(comp.pedeValor()).toBe(true);
      comp.novoPreRequisitoValorMinimo.set(5);
      expect(comp.preRequisitoFormValido()).toBe(false);
      comp.novoPreRequisitoBonusId.set(8);
      expect(comp.preRequisitoFormValido()).toBe(true);

      comp.addPreRequisito();

      const esperado: AddPreRequisitoDto = { tipo: 'BONUS', bonusId: 8, valorMinimo: 5 };
      expect(configApiMock.addVantagemPreRequisito).toHaveBeenCalledWith(10, esperado);
    });

    it('deve chamar addVantagemPreRequisito com dto correto para tipo NIVEL', async () => {
      const addSubj = new Subject<VantagemPreRequisito>();
      const { fixture, configApiMock } = await renderVantagens({ addPreRequisitoSubject: addSubj });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(5);

      comp.addPreRequisito();

      const esperado: AddPreRequisitoDto = { tipo: 'NIVEL', valorMinimo: 5 };
      expect(configApiMock.addVantagemPreRequisito).toHaveBeenCalledWith(10, esperado);
    });

    it('deve chamar addVantagemPreRequisito com dto correto para tipo APTIDAO', async () => {
      const addSubj = new Subject<VantagemPreRequisito>();
      const { fixture, configApiMock } = await renderVantagens({ addPreRequisitoSubject: addSubj });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      comp.novoPreRequisitoTipo.set('APTIDAO');
      comp.novoPreRequisitoAptidaoId.set(2);
      comp.novoPreRequisitoValorMinimo.set(3);

      comp.addPreRequisito();

      const esperado: AddPreRequisitoDto = { tipo: 'APTIDAO', aptidaoId: 2, valorMinimo: 3 };
      expect(configApiMock.addVantagemPreRequisito).toHaveBeenCalledWith(10, esperado);
    });

    it('deve fechar formulário e emitir toast de sucesso após adicionar', async () => {
      const addSubj = new Subject<VantagemPreRequisito>();
      const { fixture, configApiMock, toastServiceMock } = await renderVantagens({ addPreRequisitoSubject: addSubj });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(5);

      comp.addPreRequisito();

      // Resolve o observable
      addSubj.next({ id: 99, vantagemId: 10, tipo: 'NIVEL', valorMinimo: 5 });
      addSubj.complete();
      fixture.detectChanges();

      expect(toastServiceMock.success).toHaveBeenCalledWith('Pré-requisito adicionado', 'Sucesso');
      expect(comp.mostrarFormAdicionarPreRequisito()).toBe(false);
      expect(configApiMock.getVantagem).toHaveBeenCalledWith(10);
    });

    it('não deve chamar API se não há vantagem selecionada', async () => {
      const { fixture, configApiMock } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(null);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(5);

      comp.addPreRequisito();

      expect(configApiMock.addVantagemPreRequisito).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // 8. removePreRequisito()
  // ----------------------------------------------------------

  describe('removePreRequisito()', () => {
    it('deve chamar removeVantagemPreRequisito com ids corretos', async () => {
      const { fixture, configApiMock, toastServiceMock } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prNivel] });
      comp.drawerVisible.set(true);
      fixture.detectChanges();

      comp.removePreRequisito(prNivel.id);
      fixture.detectChanges();

      expect(configApiMock.removeVantagemPreRequisito).toHaveBeenCalledWith(10, prNivel.id);
      expect(toastServiceMock.success).toHaveBeenCalledWith('Pré-requisito removido', 'Sucesso');
    });
  });

  // ----------------------------------------------------------
  // 9. Badge INSÓLITUS na lista de vantagens disponíveis
  // ----------------------------------------------------------

  describe('badge INSÓLITUS', () => {
    it('deve exibir badge INSÓLITUS para vantagens do tipo INSOLITUS nas opções', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('VANTAGEM');
      fixture.detectChanges();

      // O stub exibe badge para vantagens INSOLITUS em vantagensDisponiveis()
      const badges = document.querySelectorAll('.badge-insolitus');
      expect(badges.length).toBeGreaterThan(0);

      // Verifica que o badge está associado à vantagem INSOLITUS
      const badgeEl = document.querySelector(`.badge-insolitus[data-vid="${vantagemInsolitusMock.id}"]`);
      expect(badgeEl).toBeTruthy();
    });

    it('não deve exibir badge para vantagens do tipo VANTAGEM normal', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('VANTAGEM');
      fixture.detectChanges();

      // TCO tem id=10 e tipoVantagem='VANTAGEM' (não INSOLITUS)
      // Mas TCO é a vantagem sendo editada, então não aparece em vantagensDisponiveis()
      // Apenas vantagemInsolitusMock está disponível — logo somente 1 badge
      const badges = document.querySelectorAll('.badge-insolitus');
      expect(badges.length).toBe(1); // somente Chama Sagrada
    });
  });

  // ----------------------------------------------------------
  // 10. onTipoPreRequisitoChange() — limpa campos ao trocar tipo
  // ----------------------------------------------------------

  describe('onTipoPreRequisitoChange()', () => {
    it('deve limpar campos de outros tipos ao mudar o tipo', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      // Preenche campos de ATRIBUTO
      comp.novoPreRequisitoAtributoId.set(1);
      comp.novoPreRequisitoValorMinimo.set(14);

      // Troca para RACA
      comp.novoPreRequisitoTipo.set('RACA');
      comp.onTipoPreRequisitoChange();

      expect(comp.novoPreRequisitoAtributoId()).toBeNull();
      expect(comp.novoPreRequisitoValorMinimo()).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 11. vantagensDisponiveis() — exclui a própria vantagem e já-requisitos
  // ----------------------------------------------------------

  describe('vantagensDisponiveis()', () => {
    it('deve excluir a vantagem sendo editada das opções', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      fixture.detectChanges();

      const disponiveisIds = comp.vantagensDisponiveis().map((v: VantagemConfig) => v.id);
      expect(disponiveisIds).not.toContain(vantagemTCOMock.id);
    });

    it('deve incluir vantagens INSOLITUS nas opções', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set(vantagemTCOMock);
      fixture.detectChanges();

      const disponiveisIds = comp.vantagensDisponiveis().map((v: VantagemConfig) => v.id);
      expect(disponiveisIds).toContain(vantagemInsolitusMock.id);
    });

    it('deve excluir vantagens já adicionadas como pré-requisito VANTAGEM', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({
        ...vantagemTCOMock,
        preRequisitos: [prVantagem], // requisitoId=11 (Chama Sagrada)
      });
      fixture.detectChanges();

      const disponiveisIds = comp.vantagensDisponiveis().map((v: VantagemConfig) => v.id);
      expect(disponiveisIds).not.toContain(vantagemInsolitusMock.id); // id=11 já é pré-requisito
    });
  });

  // ----------------------------------------------------------
  // 12. cancelarAdicionarPreRequisito() — reseta estado
  // ----------------------------------------------------------

  describe('cancelarAdicionarPreRequisito()', () => {
    it('deve fechar o formulário e limpar campos ao cancelar', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(5);

      comp.cancelarAdicionarPreRequisito();
      fixture.detectChanges();

      expect(comp.mostrarFormAdicionarPreRequisito()).toBe(false);
      expect(comp.novoPreRequisitoTipo()).toBeNull();
      expect(comp.novoPreRequisitoValorMinimo()).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 13. Botão "Adicionar pré-requisito" — quando lista não está vazia
  // ----------------------------------------------------------

  describe('botão adicionar (com pré-requisitos existentes)', () => {
    it('deve exibir botão de adicionar quando há pré-requisitos e form está fechado', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prNivel] });
      comp.drawerVisible.set(true);
      comp.mostrarFormAdicionarPreRequisito.set(false);
      fixture.detectChanges();

      expect(screen.getByTestId('btn-adicionar-prerequisito')).toBeTruthy();
    });

    it('deve ocultar botão de adicionar quando formulário está aberto', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [prNivel] });
      comp.drawerVisible.set(true);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      fixture.detectChanges();

      expect(document.querySelector('[data-testid="btn-adicionar-prerequisito"]')).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 14. Carregamento inicial — racas e classes carregadas
  // ----------------------------------------------------------

  describe('carregamento de dados para dropdowns', () => {
    it('deve carregar raças ao inicializar', async () => {
      const { configApiMock } = await renderVantagens();

      expect(configApiMock.listRacas).toHaveBeenCalledWith(10);
    });

    it('deve carregar classes ao inicializar', async () => {
      const { configApiMock } = await renderVantagens();

      expect(configApiMock.listClasses).toHaveBeenCalledWith(10);
    });

    it('deve armazenar raças no signal', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.racas().length).toBe(1);
      expect(comp.racas()[0].nome).toBe('Elfo');
    });

    it('deve armazenar classes no signal', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.classes().length).toBe(1);
      expect(comp.classes()[0].nome).toBe('Mago');
    });
  });

  // ----------------------------------------------------------
  // 15. tipoVantagem — checkbox Insólitus no formulário
  // ----------------------------------------------------------

  describe('tipoVantagem — isInsolitus e formulário', () => {

    it('deve iniciar isInsolitus como false por padrão (nova vantagem)', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(); // sem item = nova vantagem
      fixture.detectChanges();

      expect(comp.tipo()).toBe('VANTAGEM');
    });

    it('deve setar isInsolitus=true ao abrir edição de item INSOLITUS', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemInsolitusMock);
      fixture.detectChanges();

      expect(comp.tipo()).toBe('INSOLITUS');
    });

    it('deve setar isInsolitus=false ao abrir edição de item VANTAGEM normal', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      expect(comp.tipo()).toBe('VANTAGEM');
    });

    it('deve atualizar tipoVantagem no form para INSOLITUS ao marcar checkbox', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      comp.tipo.set('INSOLITUS');
      fixture.detectChanges();

      expect(comp.form.get('tipoVantagem').value).toBe('INSOLITUS');
    });

    it('deve atualizar tipoVantagem no form para VANTAGEM ao desmarcar checkbox', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemInsolitusMock);
      fixture.detectChanges();

      comp.tipo.set('VANTAGEM');
      fixture.detectChanges();

      expect(comp.form.get('tipoVantagem').value).toBe('VANTAGEM');
    });

    it('deve desabilitar formulaCusto ao marcar isInsolitus=true', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      comp.tipo.set('INSOLITUS');
      fixture.detectChanges();

      expect(comp.form.get('formulaCusto').disabled).toBe(true);
    });

    it('marcar e desmarcar Insólitus não apaga a fórmula', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      comp.definirFormula('nivel * 3');
      comp.tipo.set('INSOLITUS');
      TestBed.tick();
      comp.tipo.set('VANTAGEM');
      TestBed.tick();

      expect(comp.form.get('formulaCusto').value).toBe('nivel * 3');
      expect(comp.formulaCusto()).toBe('nivel * 3');
    });

    it('deve reabilitar formulaCusto ao desmarcar isInsolitus', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemInsolitusMock);
      fixture.detectChanges();

      // Garante que está desabilitado (INSOLITUS)
      expect(comp.form.get('formulaCusto').disabled).toBe(true);

      comp.tipo.set('VANTAGEM');
      fixture.detectChanges();

      expect(comp.form.get('formulaCusto').enabled).toBe(true);
    });

    it('deve ter campo tipoVantagem definido no formulário', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      // O form deve ter o controle tipoVantagem
      expect(comp.form.get('tipoVantagem')).not.toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 16. tipoVantagemLabel — campo virtual em filteredItems()
  // ----------------------------------------------------------

  describe('tipoVantagemLabel — campo virtual na tabela', () => {

    it('deve mapear tipoVantagem INSOLITUS para "Insólitus" na coluna', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      fixture.detectChanges();

      const items = comp.filteredItems();
      const insolitus = items.find((v: { id: number }) => v.id === vantagemInsolitusMock.id);
      expect(insolitus).toBeTruthy();
      expect(insolitus.tipoVantagemLabel).toBe('Insólitus');
    });

    it('deve mapear tipoVantagem VANTAGEM para "—" na coluna', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      fixture.detectChanges();

      const items = comp.filteredItems();
      const vantagem = items.find((v: { id: number }) => v.id === vantagemTCOMock.id);
      expect(vantagem).toBeTruthy();
      expect(vantagem.tipoVantagemLabel).toBe('—');
    });

    it('deve mapear tipoVantagem undefined como "—" na coluna', async () => {
      const vantagemSemTipo: VantagemConfig = {
        ...vantagemTCOMock,
        id: 99,
        tipoVantagem: undefined,
      };
      const { fixture } = await renderVantagens({ vantagens: [vantagemSemTipo] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      fixture.detectChanges();

      const items = comp.filteredItems();
      expect(items[0].tipoVantagemLabel).toBe('—');
    });

    it('deve incluir tipoVantagemLabel em resultados filtrados por nome', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.searchQuery.set('chama');
      fixture.detectChanges();

      const items = comp.filteredItems();
      expect(items.length).toBe(1);
      expect(items[0].tipoVantagemLabel).toBe('Insólitus');
    });
  });

  // ----------------------------------------------------------
  // BUG-005 — p-checkbox Insólitus não deve causar NG01350
  // ----------------------------------------------------------

  describe('BUG-005 — ngModel standalone no p-checkbox Insólitus', () => {
    it('deve renderizar sem RuntimeError NG01350', async () => {
      await expect(renderVantagens()).resolves.toBeDefined();
    });

    it('openDrawer deve setar isInsolitus corretamente para vantagem INSOLITUS', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemInsolitusMock);
      fixture.detectChanges();

      expect(comp.tipo()).toBe('INSOLITUS');
    });

    it('openDrawer deve setar isInsolitus como false para vantagem normal', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      expect(comp.tipo()).toBe('VANTAGEM');
    });

    it('isInsolitus signal deve poder ser alterado sem conflito com formGroup', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      // Simula toggle do checkbox (que usa ngModel standalone)
      expect(() => comp.tipo.set('INSOLITUS')).not.toThrow();
      fixture.detectChanges();

      expect(comp.tipo()).toBe('INSOLITUS');
    });
  });

  // ----------------------------------------------------------
  // BUG-009 — effect() setupInsolitusEffect sem allowSignalWrites
  // ----------------------------------------------------------

  describe('BUG-009 — effect sem allowSignalWrites deprecado', () => {
    it('effect de isInsolitus deve atualizar tipoVantagem no form sem warnings', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      // Seta isInsolitus para true — o effect deve patchear o form
      comp.tipo.set('INSOLITUS');
      fixture.detectChanges();

      expect(comp.form.get('tipoVantagem')?.value).toBe('INSOLITUS');
    });

    it('effect deve desabilitar formulaCusto quando isInsolitus = true', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemTCOMock);
      fixture.detectChanges();

      comp.tipo.set('INSOLITUS');
      fixture.detectChanges();

      expect(comp.form.get('formulaCusto')?.disabled).toBe(true);
    });

    it('effect deve reabilitar formulaCusto quando isInsolitus = false', async () => {
      const { fixture } = await renderVantagens();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(vantagemInsolitusMock);
      fixture.detectChanges();

      comp.tipo.set('VANTAGEM');
      fixture.detectChanges();

      expect(comp.form.get('formulaCusto')?.enabled).toBe(true);
    });
  });


  // ----------------------------------------------------------
  // FE-9: quem pode ter, lista, gravação
  // ----------------------------------------------------------

  describe('quem pode ter e gravação', () => {
    const exclusiva: VantagemConfig = {
      ...vantagemTCOMock,
      formulaCusto: 'nivel_vantagem * 2',
      preRequisitos: [prRaca, prClasse, prNivel],
    };

    async function abrir(item?: VantagemConfig) {
      const tela = await renderVantagens({ vantagens: [exclusiva, vantagemInsolitusMock] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = tela.fixture.componentInstance as any;
      const api = tela.configApiMock as typeof tela.configApiMock & Record<string, ReturnType<typeof vi.fn>>;
      api['createVantagem'] = vi.fn().mockReturnValue(of({ ...vantagemTCOMock, id: 50, preRequisitos: [] }));
      api['updateVantagem'] = vi.fn().mockReturnValue(of(vantagemTCOMock));
      api['addVantagemPreRequisito'].mockReturnValue(of(prRaca));
      comp.openDrawer(item);
      tela.fixture.detectChanges();
      return { ...tela, comp, api };
    }

    it('a lista etiqueta a exclusividade, resume o custo e filtra por raça e classe', async () => {
      const { comp } = await abrir();
      const linha = comp.filteredItems()[0];
      expect(linha.quemPode).toBe('Elfo + Mago');
      expect(linha.resumo).toContain('custo por nível 2, 4, 6');

      comp.filtroRaca.set(3);
      expect(comp.filteredItems().map((v: VantagemConfig) => v.id)).toEqual([10]);
      comp.filtroClasse.set(999);
      expect(comp.filteredItems()).toEqual([]);
    });

    it('por nível é o padrão; no jogo pelo total, o resumo e a ajuda dizem isso', async () => {
      localStorage.setItem('regras:10', JSON.stringify({ desligadas: [], afetaVida: true, porNivel: false }));
      const antes = await abrir();
      expect(antes.comp.chaveDaFormula()).toBe('config.vantagem.formulaCusto');
      expect(antes.comp.filteredItems()[0].resumo).toContain('custo 2, 4, 6');
      TestBed.resetTestingModule();
      localStorage.clear();
      const { comp } = await abrir();
      expect(comp.filteredItems()[0].resumo).toContain('custo por nível 2, 4, 6');
      expect(comp.chaveDaFormula()).toBe('config.vantagem.formulaCusto.porNivel');
      localStorage.clear();
    });

    it('abre com as raças e classes marcadas e fora dos outros pré-requisitos', async () => {
      const { comp } = await abrir(exclusiva);
      expect(comp.quemRacas()).toEqual([3]);
      expect(comp.quemClasses()).toEqual([4]);
      expect(comp.outrosPreRequisitos()).toEqual([prNivel]);
      expect(comp.tiposPreRequisito.map((t: { value: string }) => t.value)).not.toContain('RACA');
    });

    it('nova vantagem: cria, depois grava quem pode ter e fica aberta para os efeitos', async () => {
      const { comp, api } = await abrir();
      comp.form.patchValue({ nome: 'Visão', categoriaVantagemId: 1, sigla: 'vis' });
      comp.definirFormula('2');
      comp.quemRacas.set([3]);

      comp.save();

      expect(api['createVantagem']).toHaveBeenCalledWith(
        expect.objectContaining({ sigla: 'VIS', formulaCusto: '2', tipoVantagem: 'VANTAGEM', jogoId: 10 }),
      );
      expect(api['addVantagemPreRequisito']).toHaveBeenCalledWith(50, { tipo: 'RACA', racaId: 3 });
      expect(comp.drawerVisible()).toBe(true);
      expect(comp.editMode()).toBe(true);
      expect(comp.efeitosFechado()).toBe(false);
    });

    it('"Só por item" vai no pedido e não acompanha quem já é só do Mestre', async () => {
      const { comp, api } = await abrir();
      comp.form.patchValue({ nome: 'Visão', categoriaVantagemId: 1, soDeItem: true });
      comp.definirFormula('2');
      comp.save(true);
      expect(api['createVantagem']).toHaveBeenLastCalledWith(expect.objectContaining({ soDeItem: true }));

      comp.form.patchValue({ nome: 'Dom', categoriaVantagemId: 1, soDeItem: true });
      comp.tipo.set('INSOLITUS');
      comp.save(true);
      expect(api['createVantagem']).toHaveBeenLastCalledWith(expect.objectContaining({ soDeItem: false }));
    });

    it('"Salvar e criar outro" limpa o formulário e mantém a categoria', async () => {
      const { comp } = await abrir();
      comp.form.patchValue({ nome: 'Visão', categoriaVantagemId: 1 });
      comp.definirFormula('2');

      comp.save(true);

      expect(comp.editMode()).toBe(false);
      expect(comp.form.get('nome').value).toBe('');
      expect(comp.form.get('categoriaVantagemId').value).toBe(1);
      expect(comp.formulaCusto()).toBe('');
    });

    it('edição: grava a diferença e fecha', async () => {
      const { comp, api } = await abrir(exclusiva);
      comp.quemClasses.set([]);

      comp.save();

      expect(api['removeVantagemPreRequisito']).toHaveBeenCalledWith(10, prClasse.id);
      expect(api['addVantagemPreRequisito']).not.toHaveBeenCalled();
      expect(comp.drawerVisible()).toBe(false);
    });

    it('sem fórmula não salva e diz o porquê; Insólitus vai sem custo e sem sigla vazia', async () => {
      const { comp, api } = await abrir();
      comp.form.patchValue({ nome: 'Dom', categoriaVantagemId: 1 });
      expect(comp.motivoSalvar()).toContain('Escreva a fórmula');
      comp.save();
      expect(api['createVantagem']).not.toHaveBeenCalled();

      comp.tipo.set('INSOLITUS');
      TestBed.tick();
      comp.save();

      expect(api['createVantagem']).toHaveBeenCalledWith(
        expect.objectContaining({ formulaCusto: '0', sigla: null, tipoVantagem: 'INSOLITUS' }),
      );
    });

    it('recusa do servidor mostra o erro de cada campo sem repetir o aviso', async () => {
      const { comp, api, toastServiceMock } = await abrir();
      api['createVantagem'] = vi.fn().mockReturnValue(
        throwError(() => ({ error: { errors: { nome: 'Nome muito longo' } } })),
      );
      comp.form.patchValue({ nome: 'Dom', categoriaVantagemId: 1 });
      comp.definirFormula('2');

      comp.save();

      expect(comp.errosApi()).toEqual(['Nome muito longo']);
      expect(toastServiceMock.error).not.toHaveBeenCalled();
    });

    it('não salva por cima de um pré-requisito preenchido e não adicionado', async () => {
      const { comp, api } = await abrir(exclusiva);
      api['updateVantagem'] = vi.fn().mockReturnValue(of(vantagemTCOMock));
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('NIVEL');

      comp.save();

      expect(api['updateVantagem']).not.toHaveBeenCalled();
      expect(comp.errosApi()[0]).toContain('Adicionar');
      expect(comp.requisitosFechado()).toBe(false);
      expect(comp.drawerVisible()).toBe(true);
    });

    it.each([true, false])(
      'fechar enquanto grava não reabre nem mexe no que veio depois (criar outro: %s)',
      async (criarOutro) => {
        const { comp, api } = await abrir();
        const resposta = new Subject<VantagemConfig>();
        api['createVantagem'] = vi.fn().mockReturnValue(resposta);
        comp.form.patchValue({ nome: 'Dom', categoriaVantagemId: 1 });
        comp.definirFormula('2');
        comp.quemRacas.set([3]);
        comp.save(criarOutro);

        comp.closeDrawer();
        resposta.next({ ...vantagemTCOMock, id: 50, preRequisitos: [] });
        resposta.complete();

        expect(comp.drawerVisible()).toBe(false);
        expect(comp.editMode()).toBe(false);
        expect(comp.selectedVantagem()).toBeNull();
        // o que foi mandado salvar é gravado inteiro
        expect(api['addVantagemPreRequisito']).toHaveBeenCalledWith(50, { tipo: 'RACA', racaId: 3 });
      },
    );
  });

  // ----------------------------------------------------------
  // FE-9, revisão: respostas atrasadas, pendências e gravação parcial
  // ----------------------------------------------------------

  describe('revisão: respostas atrasadas, pendências e gravação parcial', () => {
    const vantagemA: VantagemConfig = { ...vantagemTCOMock, preRequisitos: [] };
    const vantagemB: VantagemConfig = {
      ...vantagemTCOMock,
      id: 77,
      nome: 'Outra',
      preRequisitos: [{ ...prRaca, id: 900, vantagemId: 77 }],
    };

    async function preparar() {
      const tela = await renderVantagens({ vantagens: [vantagemA, vantagemB] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = tela.fixture.componentInstance as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const api = tela.configApiMock as any;
      api.updateVantagem = vi.fn().mockReturnValue(of(vantagemA));
      api.createVantagem = vi.fn().mockReturnValue(of({ ...vantagemA, id: 50 }));
      api.criarVantagemEfeito = vi.fn().mockReturnValue(of({}));
      api.addVantagemPreRequisito.mockReturnValue(of(prRaca));
      return { ...tela, comp, api };
    }

    it('A1: salvar A, fechar e abrir B não apaga os pré-requisitos de B', async () => {
      const { comp, api } = await preparar();
      const resposta = new Subject<VantagemConfig>();
      api.updateVantagem.mockReturnValue(resposta);
      comp.openDrawer(vantagemA);
      comp.quemRacas.set([3]);
      comp.save();

      comp.closeDrawer();
      comp.openDrawer(vantagemB);
      resposta.next(vantagemA);
      resposta.complete();

      expect(api.removeVantagemPreRequisito).not.toHaveBeenCalled();
      expect(comp.drawerVisible()).toBe(true);
      expect(comp.selectedVantagem().id).toBe(77);
      expect(comp.selectedVantagem().preRequisitos.map((p: VantagemPreRequisito) => p.id)).toEqual([900]);
    });

    it('A2: "criar outro" não reabre o diálogo depois de trocar de jogo', async () => {
      const { comp, api, currentGameServiceMock } = await preparar();
      const resposta = new Subject<VantagemConfig>();
      api.createVantagem.mockReturnValue(resposta);
      comp.openDrawer();
      comp.form.patchValue({ nome: 'Dom', categoriaVantagemId: 1 });
      comp.definirFormula('2');
      comp.save(true);

      currentGameServiceMock.currentGameId.set(11);
      TestBed.tick();
      resposta.next({ ...vantagemA, id: 50 });
      resposta.complete();

      expect(comp.drawerVisible()).toBe(false);
    });

    it('A2: pré-requisito, efeito e lista de efeitos atrasados não mexem no diálogo seguinte', async () => {
      const { comp, api } = await preparar();
      const requisito = new Subject<VantagemPreRequisito>();
      const efeito = new Subject<unknown>();
      const lista = new Subject<unknown[]>();
      api.addVantagemPreRequisito.mockReturnValue(requisito);
      api.criarVantagemEfeito.mockReturnValue(efeito);
      api.listVantagemEfeitos.mockReturnValueOnce(lista);
      comp.openDrawer(vantagemA);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(2);
      comp.addPreRequisito();
      comp.onEfeitoSalvo({ tipoEfeito: 'DADO_UP' });

      comp.closeDrawer();
      comp.openDrawer(vantagemB);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.mostrarFormAdicionarEfeito.set(true);
      requisito.next(prNivel);
      efeito.next({});
      lista.next([{ id: 1, tipoEfeito: 'DADO_UP' }]);

      expect(comp.mostrarFormAdicionarPreRequisito()).toBe(true);
      expect(comp.mostrarFormAdicionarEfeito()).toBe(true);
      expect(comp.efeitos()).toEqual([]);
      expect(api.getVantagem).not.toHaveBeenCalled();
    });

    it('A3: Fechar, X e Esc avisam e mantêm o que foi preenchido', async () => {
      const { comp } = await preparar();
      comp.openDrawer(vantagemA);
      comp.mostrarFormAdicionarPreRequisito.set(true);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(4);

      comp.pedirFechar();
      comp.onDrawerVisibleChange(false);

      expect(comp.drawerVisible()).toBe(true);
      expect(comp.novoPreRequisitoValorMinimo()).toBe(4);
      expect(comp.errosApi()[0]).toContain('salvar ou fechar');

      comp.cancelarAdicionarPreRequisito();
      expect(comp.errosApi()).toEqual([]);
      comp.pedirFechar();
      expect(comp.drawerVisible()).toBe(false);
    });

    it('M1 e M2: falha no meio mantém a marcação e o reenvio não repete o que já gravou', async () => {
      const { comp, api } = await preparar();
      api.getVantagem.mockReturnValue(new Subject());
      api.addVantagemPreRequisito
        .mockReturnValueOnce(of({ id: 601, vantagemId: 10, tipo: 'RACA', racaId: 3 }))
        .mockReturnValueOnce(throwError(() => ({ error: {} })))
        .mockReturnValue(of({ id: 602, vantagemId: 10, tipo: 'CLASSE', classeId: 4 }));
      comp.openDrawer(vantagemA);
      comp.quemRacas.set([3]);
      comp.quemClasses.set([4]);

      comp.save();

      expect(comp.drawerVisible()).toBe(true);
      expect(comp.quemRacas()).toEqual([3]);
      expect(comp.quemClasses()).toEqual([4]);
      expect(comp.errosApi()).toContain('Quem pode ter não foi gravado por completo: toque em Salvar de novo.');

      api.addVantagemPreRequisito.mockClear();
      comp.save();

      expect(api.addVantagemPreRequisito.mock.calls).toEqual([[10, { tipo: 'CLASSE', classeId: 4 }]]);
      expect(comp.drawerVisible()).toBe(false);
    });

    it('B4: toque duplo em Adicionar e em Salvar efeito manda um pedido só', async () => {
      const { comp, api } = await preparar();
      api.addVantagemPreRequisito.mockReturnValue(new Subject());
      api.criarVantagemEfeito.mockReturnValue(new Subject());
      comp.openDrawer(vantagemA);
      comp.novoPreRequisitoTipo.set('NIVEL');
      comp.novoPreRequisitoValorMinimo.set(2);

      comp.addPreRequisito();
      comp.addPreRequisito();
      comp.onEfeitoSalvo({ tipoEfeito: 'DADO_UP' });
      comp.onEfeitoSalvo({ tipoEfeito: 'DADO_UP' });

      expect(api.addVantagemPreRequisito).toHaveBeenCalledTimes(1);
      expect(api.criarVantagemEfeito).toHaveBeenCalledTimes(1);
    });
  });
});

describe('mínimo do nome, igual ao do servidor', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('aceita nome de 1 letra', async () => {
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    comp.openDialog();
    const nome = comp.form.get('nome');
    nome.setValue('X');
    expect(nome.valid).toBe(true);
  });
});

describe('efeito gravado de parte desligada', () => {
  afterEach(() => { localStorage.clear(); TestBed.resetTestingModule(); });

  it('continua listado e avisa que não tem efeito', async () => {
    localStorage.setItem('regras:10', JSON.stringify({ desligadas: ['APTIDOES', 'ESSENCIA', 'DANO_MEMBRO'], afetaVida: true }));
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    const nota = (tipoEfeito: string) => comp.detalheEfeito({ tipoEfeito, valorFixo: 2 });
    expect(nota('BONUS_APTIDAO')).toBe('fixo 2 · sem efeito: aptidões desligadas');
    expect(nota('BONUS_ESSENCIA')).toBe('fixo 2 · sem efeito: essência desligada');
    expect(nota('BONUS_VIDA_MEMBRO')).toBe('fixo 2 · sem efeito: dano por membro desligado');
    expect(nota('BONUS_VIDA')).toBe('fixo 2');
  });
});

describe('FE-77: efeito só de descrição', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sem alvo mostra o selo; com alvo ou de outro tipo, não', async () => {
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    const formula = { tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel * 2' };
    expect(comp.soDescricao(formula)).toBe(true);
    expect(comp.soDescricao({ ...formula, atributoAlvoNome: 'Força' })).toBe(false);
    expect(comp.soDescricao({ ...formula, bonusAlvoNome: 'BBA' })).toBe(false);
    expect(comp.soDescricao({ tipoEfeito: 'BONUS_VIDA' })).toBe(false);
  });
});

describe('desvantagem no cadastro', () => {
  afterEach(() => TestBed.resetTestingModule());

  const desvantagem: VantagemConfig = {
    ...vantagemTCOMock,
    id: 12,
    nome: 'Manco',
    tipoVantagem: 'DESVANTAGEM',
    formulaCusto: '0',
    permiteEscolhaJogador: true,
    pontosDevolvidos: 2,
  };

  async function abrir(item?: VantagemConfig) {
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    comp.openDrawer(item);
    fixture.detectChanges();
    return comp;
  }

  it('escolher Desvantagem dispensa a fórmula', async () => {
    const comp = await abrir();
    comp.definirFormula('');
    comp.tipo.set('DESVANTAGEM');

    expect(comp.motivoSalvar()).toBe('');
  });

  it('envia custo "0" com os dois campos', async () => {
    const comp = await abrir();
    const criar = vi.spyOn(comp.service, 'createItem').mockReturnValue(of(desvantagem));
    comp.form.patchValue({ nome: 'Manco', categoriaVantagemId: 1, permiteEscolhaJogador: true, pontosDevolvidos: 2 });
    comp.tipo.set('DESVANTAGEM');
    TestBed.tick();
    comp.save();

    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoVantagem: 'DESVANTAGEM',
        formulaCusto: '0',
        permiteEscolhaJogador: true,
        pontosDevolvidos: 2,
      }),
    );
  });

  it('editar reabre igual, e a lista diz "Desvantagem"', async () => {
    const comp = await abrir(desvantagem);

    expect(comp.tipo()).toBe('DESVANTAGEM');
    expect(comp.form.get('permiteEscolhaJogador').value).toBe(true);
    expect(comp.form.get('pontosDevolvidos').value).toBe(2);
    expect(comp.formulaCusto()).toBe('');
  });
});

describe('título no cadastro', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function abrir() {
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    comp.openDrawer();
    fixture.detectChanges();
    return comp;
  }

  it('oferece o tipo Título e dispensa a fórmula', async () => {
    const comp = await abrir();
    expect(comp.tipos.map((t: { value: string }) => t.value)).toContain('TITULO');
    comp.definirFormula('');
    comp.tipo.set('TITULO');
    expect(comp.motivoSalvar()).toBe('');
  });

  it('envia custo "0" e nível máximo 1', async () => {
    const comp = await abrir();
    const criar = vi.spyOn(comp.service, 'createItem').mockReturnValue(of({ id: 99 }));
    comp.form.patchValue({ nome: 'o Justo', categoriaVantagemId: 1, nivelMaximo: 5 });
    comp.tipo.set('TITULO');
    TestBed.tick();
    comp.save();
    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({ tipoVantagem: 'TITULO', formulaCusto: '0', nivelMaximo: 1 }),
    );
  });
});

describe('o tipo nunca muda sozinho', () => {
  afterEach(() => TestBed.resetTestingModule());

  const registro = (id: number, tipoVantagem: VantagemConfig['tipoVantagem']): VantagemConfig => ({
    ...vantagemTCOMock,
    id,
    nome: `Registro ${id}`,
    sigla: null,
    tipoVantagem,
    nivelMaximo: 1,
    formulaCusto: tipoVantagem === 'VANTAGEM' ? 'nivel * 2' : '0',
  });
  const titulo = registro(21, 'TITULO');
  const insolitus = registro(22, 'INSOLITUS');
  const desvantagem = registro(23, 'DESVANTAGEM');
  const vantagem = registro(24, 'VANTAGEM');

  it.each([
    ['Insólitus e depois título', [insolitus, titulo]],
    ['desvantagem, título e vantagem', [desvantagem, titulo, vantagem, titulo]],
    ['título depois de título', [titulo, insolitus, titulo]],
  ])('abrir e trocar entre registros: %s', async (_caso, ordem) => {
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    const salvar = vi.spyOn(comp.service, 'updateItem').mockReturnValue(of(titulo));

    for (const item of ordem as VantagemConfig[]) {
      comp.openDrawer(item);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(comp.tipo()).toBe(item.tipoVantagem);
      expect(comp.form.get('tipoVantagem').value).toBe(item.tipoVantagem);
      comp.save();
      expect(salvar).toHaveBeenLastCalledWith(item.id, expect.objectContaining({ tipoVantagem: item.tipoVantagem }));
      comp.closeDrawer();
      fixture.detectChanges();
    }
  });

  it('salvar no mesmo instante em que abre, sem esperar os efeitos, mantém Título', async () => {
    const { fixture } = await renderVantagens();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    const salvar = vi.spyOn(comp.service, 'updateItem').mockReturnValue(of(titulo));
    comp.openDrawer(insolitus);
    TestBed.tick();
    comp.closeDrawer();
    comp.openDrawer(titulo);
    comp.save();
    expect(salvar).toHaveBeenLastCalledWith(21, expect.objectContaining({ tipoVantagem: 'TITULO', formulaCusto: '0' }));
  });
});

describe('requisito de renascimento e ascensão', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  async function abrir() {
    const tela = await renderVantagens({ addPreRequisitoSubject: new Subject<VantagemPreRequisito>() });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = tela.fixture.componentInstance as any;
    comp.selectedVantagem.set(vantagemTCOMock);
    return { ...tela, comp };
  }
  const escolher = (comp: any, tipo: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    comp.novoPreRequisitoTipo.set(tipo);
    comp.onTipoPreRequisitoChange();
  };
  const pr = (tipo: 'RENASCIMENTO' | 'ASCENSAO', valorMinimo: number): VantagemPreRequisito =>
    ({ id: 9, vantagemId: 10, tipo, valorMinimo });

  it('Renascimento e 2 envia valorMinimo 2 e mostra "2 renascimentos"', async () => {
    const { comp, configApiMock } = await abrir();
    expect(comp.tiposPreRequisito.map((t: { label: string }) => t.label)).toEqual(
      expect.arrayContaining(['Renascimento', 'Ascensão']));
    escolher(comp, 'RENASCIMENTO');
    expect(comp.novoPreRequisitoValorMinimo()).toBe(1);
    comp.novoPreRequisitoValorMinimo.set(2);
    comp.addPreRequisito();
    expect(configApiMock.addVantagemPreRequisito).toHaveBeenCalledWith(10, { tipo: 'RENASCIMENTO', valorMinimo: 2 });
    expect(comp.labelPreRequisito(pr('RENASCIMENTO', 2))).toBe('2 renascimentos');
  });

  it('os dois tipos, no singular e no plural', async () => {
    const { comp } = await abrir();
    expect(comp.labelPreRequisito(pr('RENASCIMENTO', 1))).toBe('1 renascimento');
    expect(comp.labelPreRequisito(pr('ASCENSAO', 1))).toBe('1 ascensão');
    expect(comp.labelPreRequisito(pr('ASCENSAO', 3))).toBe('3 ascensões');
  });

  it('quantos vai de 1 a 20', async () => {
    const { comp } = await abrir();
    escolher(comp, 'ASCENSAO');
    for (const [valor, vale] of [[1, true], [20, true], [0, false], [21, false], [null, false]] as const) {
      comp.novoPreRequisitoValorMinimo.set(valor);
      expect(comp.preRequisitoFormValido(), String(valor)).toBe(vale);
    }
  });

  it('parte desligada: não se oferecem, e o que já existe continua à vista', async () => {
    localStorage.setItem('regras:10', JSON.stringify({ desligadas: ['RENASCIMENTO'], afetaVida: true }));
    const { comp } = await abrir();
    const tipos = comp.tiposPreRequisito.map((t: { value: string }) => t.value);
    expect(tipos).not.toContain('RENASCIMENTO');
    expect(tipos).not.toContain('ASCENSAO');
    comp.selectedVantagem.set({ ...vantagemTCOMock, preRequisitos: [pr('RENASCIMENTO', 1)] });
    expect(comp.outrosPreRequisitos()).toHaveLength(1);
  });
});

describe('Fechar a vantagem', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sem mexer fecha direto; com "quem pode ter" marcado pergunta antes', async () => {
    const { fixture } = await renderVantagens();
    const comp = fixture.componentInstance as any;
    const pergunta = fixture.debugElement.injector.get(ConfirmationService).confirm as ReturnType<typeof vi.fn>;

    comp.openDrawer(vantagemTCOMock);
    expect(comp.pedirFechar()).toBe(true);
    expect(pergunta).not.toHaveBeenCalled();

    comp.openDrawer(vantagemTCOMock);
    comp.quemClasses.set([4]);
    expect(comp.pedirFechar()).toBe(false);
    expect(pergunta).toHaveBeenCalledTimes(1);
    expect(comp.drawerVisible()).toBe(true);
  });
});
