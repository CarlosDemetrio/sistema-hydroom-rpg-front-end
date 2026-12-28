import { Output } from '@angular/core';
import { paginador } from '@shared/paginacao/paginador.testing';
import { Component, Input } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { render, screen, fireEvent } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { provideRouter } from '@angular/router';
import { ConfirmationService } from 'primeng/api';

import { registrarTags } from '@shared/tags/tags.testing';
import { PainelLeituraService } from '../dashboard/painel-leitura.service';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { BonusDaFichaComponent } from '@shared/components/parcelas/bonus-da-ficha.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EfeitosEscolhaComponent } from '../../../jogador/pages/ficha-form/steps/efeitos-escolha/efeitos-escolha.component';
import { NpcsComponent } from './npcs.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { NpcTabelaApiService, ValoresNpc, nomeDaEtapa } from '@core/services/api/npc-tabela-api.service';
import { Router } from '@angular/router';
import { Ficha } from '@core/models/ficha.model';
import { NpcDificuldadeConfig } from '@core/models/npc-dificuldade-config.model';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AuthService } from '@services/auth.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';

import { By } from '@angular/platform-browser';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { PontosDaFicha } from '@core/models/ficha.model';
import { EscolhaNpc } from '@core/services/api/npc-tabela-api.service';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();
registrarInputs(EmblemaComponent, ['chave', 'nome', 'foto', 'tamanho']);
registrarTags();

@Component({
  selector: 'app-page-header',
  standalone: true,
  template: '<div data-testid="page-header-stub">{{ title }}</div><ng-content />',
})
class PageHeaderStubComponent {
  @Input() title = '';
  @Input() backRoute: string | null = null;
  @Input() ajuda: string | null = null;
}

@Component({
  selector: 'app-ajuda',
  standalone: true,
  template: '',
})
class AjudaStubComponent {
  @Input() chave = '';
}

// ============================================================
// Mock data
// ============================================================

const npcMock: Ficha = {
  id: 1,
  jogoId: 10,
  nome: 'Goblin Chefe',
  jogadorId: null,
  racaId: 2,
  racaNome: 'Goblin',
  classeId: null,
  classeNome: null,
  generoId: null,
  generoNome: null,
  indoleId: null,
  indoleNome: null,
  presencaId: null,
  presencaNome: null,
  nivel: 1,
  xp: 0,
  renascimentos: 0,
  isNpc: true,
  descricao: null,
  status: 'RASCUNHO' as const,
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const npcMock2: Ficha = {
  ...npcMock,
  id: 2,
  nome: 'Dragão Ancião',
  racaNome: null,
  classeNome: 'Guerreiro',
  classeId: 3,
};

const jogoAtualMock = { id: 10, nome: 'Campanha Épica', ativo: true };

const racasMock = [
  { id: 2, nome: 'Goblin' },
  { id: 3, nome: 'Orc' },
];

const classesMock = [
  { id: 3, nome: 'Guerreiro' },
  { id: 4, nome: 'Mago' },
];

const generosMock = [{ id: 1, nome: 'Masculino' }];
const indolesMock = [{ id: 1, nome: 'Neutro' }];
const presencasMock = [{ id: 1, nome: 'Sutil' }];

const atributosMock = [
  { id: 101, nome: 'Força',       abreviacao: 'FOR', jogoId: 10, descricao: null, formulaImpeto: null, descricaoImpeto: null, valorMinimo: 1, valorMaximo: 20, ordemExibicao: 1, dataCriacao: '', dataUltimaAtualizacao: '' },
  { id: 102, nome: 'Agilidade',   abreviacao: 'AGI', jogoId: 10, descricao: null, formulaImpeto: null, descricaoImpeto: null, valorMinimo: 1, valorMaximo: 20, ordemExibicao: 2, dataCriacao: '', dataUltimaAtualizacao: '' },
  { id: 103, nome: 'Inteligência',abreviacao: 'INT', jogoId: 10, descricao: null, formulaImpeto: null, descricaoImpeto: null, valorMinimo: 1, valorMaximo: 20, ordemExibicao: 3, dataCriacao: '', dataUltimaAtualizacao: '' },
];

const dificuldadeFisicaMock: NpcDificuldadeConfig = {
  id: 1,
  jogoId: 10,
  nome: 'Fraco',
  descricao: null,
  ordemExibicao: 1,
  foco: 'FISICO',
  valoresAtributo: [
    { atributoId: 101, atributoNome: 'Força',     atributoAbreviacao: 'FOR', valorBase: 5  },
    { atributoId: 102, atributoNome: 'Agilidade', atributoAbreviacao: 'AGI', valorBase: 4  },
    { atributoId: 103, atributoNome: 'Inteligência', atributoAbreviacao: 'INT', valorBase: 2 },
  ],
};

const dificuldadeMagicaMock: NpcDificuldadeConfig = {
  id: 2,
  jogoId: 10,
  nome: 'Forte',
  descricao: null,
  ordemExibicao: 2,
  foco: 'MAGICO',
  valoresAtributo: [
    { atributoId: 101, atributoNome: 'Força',     atributoAbreviacao: 'FOR', valorBase: 3  },
    { atributoId: 102, atributoNome: 'Agilidade', atributoAbreviacao: 'AGI', valorBase: 3  },
    { atributoId: 103, atributoNome: 'Inteligência', atributoAbreviacao: 'INT', valorBase: 10 },
  ],
};

// ============================================================
// Mock factories
// ============================================================

function criarCurrentGameServiceMock(temJogo = true) {
  return {
    hasCurrentGame: () => temJogo,
    currentGameId:  () => (temJogo ? 10 : null),
    currentGame:    () => (temJogo ? jogoAtualMock : null),
  };
}

function criarFichaServiceMock(npcs: Ficha[] = [], npcRetornado: Ficha = npcMock) {
  return {
    loadNpcs:    vi.fn().mockReturnValue(of(npcs)),
    criarNpc:    vi.fn().mockReturnValue(of(npcRetornado)),
    deleteFicha: vi.fn().mockReturnValue(of(undefined)),
  };
}

function criarConfigApiServiceMock(dificuldades: NpcDificuldadeConfig[] = [dificuldadeFisicaMock, dificuldadeMagicaMock]) {
  return {
    listNpcDificuldades: vi.fn().mockReturnValue(of(dificuldades)),
    listAtributos:       vi.fn().mockReturnValue(of(atributosMock)),
    listRacas:           vi.fn().mockReturnValue(of(racasMock)),
    listClasses:         vi.fn().mockReturnValue(of(classesMock)),
    listGeneros:         vi.fn().mockReturnValue(of(generosMock)),
    listIndoles:         vi.fn().mockReturnValue(of(indolesMock)),
    listPresencas:       vi.fn().mockReturnValue(of(presencasMock)),
    // "Atlas dá:" busca o que não vem na lista
    listRacaPontosConfig: vi.fn().mockReturnValue(of([])),
    listClassePontosConfig: vi.fn().mockReturnValue(of([])),
    listRacaVantagensPreDefinidas: vi.fn().mockReturnValue(of([])),
    listClasseVantagensPreDefinidas: vi.fn().mockReturnValue(of([])),
    listVantagens: vi.fn().mockReturnValue(of([])),
  };
}

function criarToastServiceMock() {
  return {
    success: vi.fn(),
    error:   vi.fn(),
    warning: vi.fn(),
    info:    vi.fn(),
  };
}

// ============================================================
// Helpers de render
// ============================================================

async function renderNpcsComponent(overrides: {
  temJogo?: boolean;
  npcs?: Ficha[];
  npcRetornado?: Ficha;
  fichaServiceOverride?: Partial<ReturnType<typeof criarFichaServiceMock>>;
  configApiServiceOverride?: Partial<ReturnType<typeof criarConfigApiServiceMock>>;
  dificuldades?: NpcDificuldadeConfig[];
  fichasApiOverride?: Record<string, ReturnType<typeof vi.fn>>;
  /** Sem isto, o servidor é o antigo: a tabela responde 404 e a tela fica como antes */
  tabelaApi?: Record<string, ReturnType<typeof vi.fn>>;
  partesLigadas?: (parte: string) => boolean;
  cenaApi?: Record<string, ReturnType<typeof vi.fn>>;
} = {}) {
  const {
    temJogo = true,
    npcs = [],
    npcRetornado = npcMock,
    fichaServiceOverride,
    configApiServiceOverride,
    dificuldades = [dificuldadeFisicaMock, dificuldadeMagicaMock],
    fichasApiOverride,
    tabelaApi = { tabela: vi.fn(() => throwError(() => ({ status: 404 }))), valores: vi.fn() },
    partesLigadas = () => true,
  } = overrides;

  const fichaService     = { ...criarFichaServiceMock(npcs, npcRetornado), ...fichaServiceOverride };
  const configApiService = { ...criarConfigApiServiceMock(dificuldades), ...configApiServiceOverride };
  const currentGameService = criarCurrentGameServiceMock(temJogo);
  const toastService     = criarToastServiceMock();
  const fichasApi = {
    atualizarAtributos: vi.fn().mockReturnValue(of([])),
    completar: vi.fn().mockReturnValue(of(npcRetornado)),
    listCompanheiros: vi.fn().mockReturnValue(of([])),
    ...fichasApiOverride,
  };

  const cenaApi = overrides.cenaApi ?? { ler: vi.fn(() => of({ npcs: [], grupos: [] })), porNpcs: vi.fn() };
  const expirarSessao = vi.fn();
  const leitura = {
    getFichaResumo: vi.fn().mockReturnValue(of({ bonusTotais: { Bloqueio: 5 } })),
    listVantagens: vi.fn().mockReturnValue(of([])),
    listConfigVantagens: vi.fn().mockReturnValue(of([])),
  };

  const result = await render(NpcsComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(NpcsComponent, {
        remove: { imports: [PageHeaderComponent, AjudaComponent] },
        add: { imports: [PageHeaderStubComponent, AjudaStubComponent] },
      });
    },
    providers: [
      { provide: CenaApiService, useValue: cenaApi },
      provideRouter([]),
      { provide: FichaBusinessService, useValue: fichaService },
      { provide: ConfigApiService,     useValue: configApiService },
      { provide: CurrentGameService,   useValue: currentGameService },
      { provide: ToastService,         useValue: toastService },
      { provide: FichasApiService,     useValue: fichasApi },
      { provide: PainelLeituraService, useValue: leitura },
      { provide: PartesJogoService,    useValue: { reler: vi.fn(), ligada: partesLigadas, dadoDosTestes: () => 20 } },
      { provide: NpcTabelaApiService,  useValue: tabelaApi },
      { provide: AuthService, useValue: { expirarSessao, currentUser: () => ({ id: '1' }) } },
      ConfirmationService,
    ],
  });

  // ConfirmationService do injector do componente (providers: [ConfirmationService])
  const confirmationService = result.fixture.componentRef.injector.get(ConfirmationService);

  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  return { ...result, tabelaApi, leitura, fichaService, fichasApi, configApiService, toastService, confirmationService, navigate, expirarSessao };
}

// ============================================================
// Testes
// ============================================================

// JIT: as peças dos bônus usam input() e output()
for (const nome of ['resumo', 'jogoId', 'vantagens']) Input({ isSignal: true, alias: nome } as Input)(BonusDaFichaComponent.prototype, nome);
for (const nome of ['nome', 'valor', 'dado', 'compacto']) Input({ isSignal: true, alias: nome } as Input)(NumeroDeTesteComponent.prototype, nome);
for (const nome of ['abrir', 'lerVantagens']) Output()(BonusDaFichaComponent.prototype, nome);
Output()(NumeroDeTesteComponent.prototype, 'abrir');

// JIT não descobre signal inputs: sem isto "Atlas dá:" não recebe a raça
registrarInputs(EfeitosEscolhaComponent, ['raca', 'classe', 'nivelFicha']);
registrarInputs(GavetaDaContaComponent, ['conta', 'dado', 'de', 'daFicha', 'jogoId', 'comLigacao']);
registrarOutputs(GavetaDaContaComponent, ['fechar']);

describe('NpcsComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it.each([true, false])('(FE-171) a gaveta do bônus recebe se é Mestre do jogo: %s', async (mestre) => {
    const ligaNaConfiguracao = vi.fn(() => mestre);
    const t = await renderNpcsComponent({ fichaServiceOverride: { ligaNaConfiguracao } as never });
    t.fixture.componentInstance['bonus'].abrirConta(10, { id: 1, nome: 'Goblin' }, { tipo: 'BONUS', nome: 'Bloqueio', total: 5, origens: [] });
    t.fixture.detectChanges();

    const gaveta = t.fixture.debugElement.query(By.directive(GavetaDaContaComponent)).componentInstance as GavetaDaContaComponent;
    expect(gaveta.comLigacao()).toBe(mestre);
    expect(ligaNaConfiguracao).toHaveBeenCalledWith(10);
  });

  describe('renderização inicial', () => {
    it('exibe título "NPCs"', async () => {
      await renderNpcsComponent();
      expect(screen.getByText('NPCs')).toBeTruthy();
    });

    it('exibe o nome do jogo atual no subtítulo', async () => {
      await renderNpcsComponent({ temJogo: true });
      expect(screen.getByText(/Campanha Épica/)).toBeTruthy();
    });

    it('chama loadNpcs ao inicializar quando há jogo selecionado', async () => {
      const { fichaService } = await renderNpcsComponent({ npcs: [] });
      expect(fichaService.loadNpcs).toHaveBeenCalledWith(10);
    });

    it('não chama loadNpcs quando não há jogo selecionado', async () => {
      const { fichaService } = await renderNpcsComponent({ temJogo: false });
      expect(fichaService.loadNpcs).not.toHaveBeenCalled();
    });
  });

  describe('sem jogo selecionado', () => {
    it('exibe aviso de nenhum jogo selecionado', async () => {
      await renderNpcsComponent({ temJogo: false });
      expect(screen.getByText('Nenhum jogo selecionado')).toBeTruthy();
    });


  });

  describe('empty state', () => {
    // NOTA JIT: static attribute bindings (message="...") para input() signals não
    // propagam em modo JIT (Vitest sem plugin Angular). O EmptyStateComponent renderiza
    // com seus valores default em vez dos atributos passados pelo NpcsComponent.
    // Os testes verificam o comportamento do componente (npcs vazio → renderiza empty state)
    // em vez do conteúdo de texto do componente filho.

    it('exibe empty state quando não há NPCs (app-empty-state presente no DOM)', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });
      const emptyState = fixture.nativeElement.querySelector('app-empty-state');
      expect(emptyState).not.toBeNull();
    });

    it('não exibe a tabela de NPCs quando lista está vazia', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });
      const tabela = fixture.nativeElement.querySelector('p-table, [data-testid="npc-card"]');
      expect(tabela).toBeNull();
    });
  });

  describe('lista de NPCs', () => {
    it('renderiza NPCs na tabela', async () => {
      await renderNpcsComponent({ npcs: [npcMock, npcMock2] });
      expect(screen.getByText('Goblin Chefe')).toBeTruthy();
      expect(screen.getByText('Dragão Ancião')).toBeTruthy();
    });

    it('mostra a miniatura do avatar ao lado do nome, e a inicial de quem não tem', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [{ ...npcMock, avatarImagemId: 5 }, npcMock2] });
      fixture.detectChanges();
      const emblemas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-emblema'));
      expect(emblemas[0].querySelector('image')!.getAttribute('href')).toBe(
        '/api/v1/fichas/1/imagens/5/arquivo?tamanho=miniatura',
      );
      expect(emblemas[1].querySelector('text')!.textContent!.trim()).toBe('D');
    });

    it('exibe raça do NPC quando disponível', async () => {
      await renderNpcsComponent({ npcs: [npcMock] });
      expect(screen.getByText('Goblin · Nível 1')).toBeTruthy();
    });

    it('exibe classe do NPC quando disponível', async () => {
      await renderNpcsComponent({ npcs: [npcMock2] });
      expect(screen.getByText(/Guerreiro · Nível 1/)).toBeTruthy();
    });

    it('marca o NPC em rascunho', async () => {
      await renderNpcsComponent({ npcs: [npcMock] });
      expect(screen.getByText('Rascunho')).toBeTruthy();
    });
  });

  describe('carregamento de configurações para selects', () => {
    it('chama listNpcDificuldades ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listNpcDificuldades).toHaveBeenCalledWith(10);
    });

    it('não chama listNpcDificuldades quando não há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent({ temJogo: false });
      expect(configApiService.listNpcDificuldades).not.toHaveBeenCalled();
    });

    it('chama listAtributos ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listAtributos).toHaveBeenCalledWith(10);
    });

    it('chama listRacas ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listRacas).toHaveBeenCalledWith(10);
    });

    it('chama listClasses ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listClasses).toHaveBeenCalledWith(10);
    });

    it('chama listGeneros ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listGeneros).toHaveBeenCalledWith(10);
    });

    it('chama listIndoles ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listIndoles).toHaveBeenCalledWith(10);
    });

    it('chama listPresencas ao inicializar quando há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent();
      expect(configApiService.listPresencas).toHaveBeenCalledWith(10);
    });

    it('não chama listRacas/Classes/Generos quando não há jogo selecionado', async () => {
      const { configApiService } = await renderNpcsComponent({ temJogo: false });
      expect(configApiService.listRacas).not.toHaveBeenCalled();
      expect(configApiService.listClasses).not.toHaveBeenCalled();
      expect(configApiService.listGeneros).not.toHaveBeenCalled();
    });

    it('popula signal de racas com dados da API', async () => {
      const { fixture } = await renderNpcsComponent();
      const comp = fixture.componentInstance as NpcsComponent;
      expect(comp.racas()).toHaveLength(2);
      expect(comp.racas()[0].nome).toBe('Goblin');
    });

    it('popula signal de classes com dados da API', async () => {
      const { fixture } = await renderNpcsComponent();
      const comp = fixture.componentInstance as NpcsComponent;
      expect(comp.classes()).toHaveLength(2);
      expect(comp.classes()[0].nome).toBe('Guerreiro');
    });

    it('popula options de racas para o select', async () => {
      const { fixture } = await renderNpcsComponent();
      const comp = fixture.componentInstance as NpcsComponent;
      const options = comp.racasOptions();
      expect(options).toHaveLength(2);
      expect(options[0]).toEqual({ label: 'Goblin', value: 2 });
    });

    it('popula options de classes para o select', async () => {
      const { fixture } = await renderNpcsComponent();
      const comp = fixture.componentInstance as NpcsComponent;
      const options = comp.classesOptions();
      expect(options).toHaveLength(2);
      expect(options[0]).toEqual({ label: 'Guerreiro', value: 3 });
    });

    it('sem dificuldades não mostra select vazio e diz que não há nenhuma', async () => {
      const { fixture } = await renderNpcsComponent({ dificuldades: [] });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();
      expect(screen.queryByLabelText('Nível de Dificuldade do NPC')).toBeNull();
      expect(screen.getByText('Nenhuma dificuldade cadastrada.')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Cadastrar dificuldades' }).getAttribute('href'))
        .toBe('/mestre/config/npc-dificuldades');
    });
  });

  it('(FE-203) classes da raça primeiro, insólitas à vista e nunca escolhidas sozinhas', async () => {
    const listClasses = vi.fn().mockReturnValue(of([
      { id: 3, nome: 'Guerreiro' },
      { id: 4, nome: 'Xamã', racaIds: [2], insolita: true },
      { id: 5, nome: 'Bruto', racaIds: [3] },
    ]));
    const { fixture } = await renderNpcsComponent({ configApiServiceOverride: { listClasses } });
    const comp = fixture.componentInstance as NpcsComponent;
    comp.form.controls['racaId'].setValue(2);
    comp.form.controls['classeId'].setValue(null);
    comp.onRacaChange();

    expect(comp.classesOptions().map((o) => o.value)).toEqual([4, 3]);
    expect(comp['classesNaLista']().map((c) => c.id)).toEqual([4, 3]);
    expect(comp.form.controls['classeId'].value).toBe(3);
  });

  describe('drawer de criação', () => {
    it('abre o drawer ao clicar em "Novo NPC"', async () => {
      await renderNpcsComponent({ npcs: [] });
      const btn = screen.getByRole('button', { name: /Novo NPC/i });
      fireEvent.click(btn);
      // Após abrir o drawer, o campo de nome do formulário deve estar disponível.
      // getByText('Novo NPC') falha pois tanto o label do botão quanto o título
      // do drawer retornam o mesmo texto; usar getByLabelText é mais específico.
      expect(screen.getByLabelText('Nome do NPC')).toBeTruthy();
    });

    it('o título ocupa a sobra do cabeçalho e o X fica na ponta', async () => {
      await renderNpcsComponent({ npcs: [] });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));

      // Com closable=false o p-dialog deixa uma área de ações vazia como terceiro filho
      const titulo = document.querySelector('.p-dialog-header > span');
      expect(titulo?.textContent).toBe('Novo NPC');
      expect(titulo?.classList).toContain('flex-1');
    });

    it('exibe todos os campos do formulário', async () => {
      await renderNpcsComponent({ npcs: [] });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));

      expect(screen.getByLabelText('Nome do NPC')).toBeTruthy();
      expect(screen.getByLabelText('Nível de Dificuldade do NPC')).toBeTruthy();
      expect(screen.getByLabelText('Raça do NPC')).toBeTruthy();
      expect(screen.getByLabelText('Classe do NPC')).toBeTruthy();
      expect(screen.getByLabelText('Gênero do NPC')).toBeTruthy();
      expect(screen.getByLabelText('Índole do NPC')).toBeTruthy();
      expect(screen.getByLabelText('Presença do NPC')).toBeTruthy();
    });
  });

  describe('auto-preenchimento de atributos por dificuldade', () => {
    it('auto-preenche os controles de atributo ao selecionar uma dificuldade', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      const comp = fixture.componentInstance as NpcsComponent;

      // Simula seleção da dificuldade física
      comp.onDificuldadeChange(dificuldadeFisicaMock.id);
      fixture.detectChanges();

      expect(comp.form.get('atributo_101')?.value).toBe(5);
      expect(comp.form.get('atributo_102')?.value).toBe(4);
      expect(comp.form.get('atributo_103')?.value).toBe(2);
    });

    it('atualiza corretamente ao trocar de dificuldade', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      const comp = fixture.componentInstance as NpcsComponent;

      comp.onDificuldadeChange(dificuldadeFisicaMock.id);
      fixture.detectChanges();
      expect(comp.form.get('atributo_103')?.value).toBe(2);

      // Troca para dificuldade mágica
      comp.onDificuldadeChange(dificuldadeMagicaMock.id);
      fixture.detectChanges();
      expect(comp.form.get('atributo_103')?.value).toBe(10);
    });

    it('permite editar manualmente os valores após auto-preenchimento', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      const comp = fixture.componentInstance as NpcsComponent;

      // Auto-preenche via dificuldade
      comp.onDificuldadeChange(dificuldadeFisicaMock.id);
      fixture.detectChanges();
      expect(comp.form.get('atributo_101')?.value).toBe(5);

      // Sobrescreve manualmente
      comp.form.get('atributo_101')?.setValue(12);
      fixture.detectChanges();

      expect(comp.form.get('atributo_101')?.value).toBe(12);
      // Outros atributos permanecem com o valor da dificuldade
      expect(comp.form.get('atributo_102')?.value).toBe(4);
    });

    it('grava o valor alterado pelo Mestre, não o da dificuldade', async () => {
      const atualizarAtributos = vi.fn().mockReturnValue(of([]));
      const { fixture } = await renderNpcsComponent({ fichasApiOverride: { atualizarAtributos } });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      const comp = fixture.componentInstance as NpcsComponent;

      comp.onDificuldadeChange(dificuldadeFisicaMock.id);
      comp.form.get('atributo_101')?.setValue(12);
      comp.salvar();

      expect(atualizarAtributos).toHaveBeenCalledOnce();
      expect(atualizarAtributos.mock.calls[0][1]).toEqual(
        expect.arrayContaining([expect.objectContaining({ atributoConfigId: 101, base: 12 })]),
      );
    });

    it('limpa dificuldadeSelecionada ao passar null para onDificuldadeChange', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      const comp = fixture.componentInstance as NpcsComponent;

      comp.onDificuldadeChange(dificuldadeFisicaMock.id);
      fixture.detectChanges();
      expect(comp.dificuldadeSelecionada()).not.toBeNull();

      comp.onDificuldadeChange(null);
      fixture.detectChanges();
      expect(comp.dificuldadeSelecionada()).toBeNull();
    });

    it('avisa de qual dificuldade vieram os valores', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.componentInstance.onDificuldadeChange(dificuldadeFisicaMock.id);
      fixture.detectChanges();

      expect(screen.getByText('Valores de Fraco. Você pode mudar.')).toBeTruthy();
    });
  });

  describe('submit sem dificuldade selecionada', () => {
    it('submete o formulário normalmente sem dificuldade (apenas nome preenchido)', async () => {
      const { fichaService, fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      const comp = fixture.componentInstance as NpcsComponent;
      // Sem selecionar dificuldade — apenas nome
      comp.form.patchValue({ nome: 'Esqueleto Guerreiro' });
      fixture.detectChanges();

      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichaService.criarNpc).toHaveBeenCalledWith(10, expect.objectContaining({
        jogoId: 10,
        nome: 'Esqueleto Guerreiro',
      }), expect.anything());
    });
  });

  describe('criação de NPC', () => {
    it('chama criarNpc com o DTO correto ao submeter o formulário', async () => {
      const { fichaService } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));

      const nomeInput = screen.getByLabelText('Nome do NPC') as HTMLInputElement;
      fireEvent.input(nomeInput, { target: { value: 'Goblin Chefe' } });
      fireEvent.blur(nomeInput);

      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichaService.criarNpc).toHaveBeenCalledWith(10, expect.objectContaining({
        jogoId: 10,
        nome: 'Goblin Chefe',
      }), expect.anything());
    });

    it('inclui racaId e classeId no payload quando selecionados via form', async () => {
      // NOTA JIT: p-select não é interativo via fireEvent em ambiente JIT (sem browser).
      // Testamos o comportamento do form diretamente: quando racaId/classeId têm valor,
      // o DTO enviado ao serviço deve incluí-los.
      const { fichaService, fixture } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      const comp = fixture.componentInstance as any;
      comp.form.patchValue({ nome: 'Orc Guerreiro', racaId: 3, classeId: 3 });
      fixture.detectChanges();

      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichaService.criarNpc).toHaveBeenCalledWith(10, expect.objectContaining({
        jogoId:   10,
        nome:     'Orc Guerreiro',
        racaId:   3,
        classeId: 3,
      }), expect.anything());
    });

    it('já abre com todos os campos preenchidos e cria sem tocar em nada', async () => {
      const { fichaService } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichaService.criarNpc).toHaveBeenCalledWith(10, expect.objectContaining({
        nome: 'NPC 1', racaId: 2, classeId: 3, generoId: 1, indoleId: 1, presencaId: 1,
        visivelGlobalmente: false,
      }), expect.anything());
    });

    it('abrir "Novo" duas vezes mostra os mesmos padrões', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [] });
      const comp = fixture.componentInstance;

      comp.abrirDrawer();
      const primeiro = comp.form.getRawValue();
      comp.form.patchValue({ nome: 'Outro', racaId: 3, atributo_101: 9 });
      comp.fecharDrawer();
      comp.abrirDrawer();

      expect(comp.form.getRawValue()).toEqual(primeiro);
    });

    it('grava os atributos da dificuldade depois de criar (QA-38)', async () => {
      const { fixture, fichasApi } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.componentInstance.onDificuldadeChange(dificuldadeFisicaMock.id);
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichasApi.atualizarAtributos).toHaveBeenCalledWith(npcMock.id, [
        { atributoConfigId: 101, base: 5 },
        { atributoConfigId: 102, base: 4 },
        { atributoConfigId: 103, base: 2 },
      ], expect.anything());
    });

    it('com os cinco campos, chama completar depois dos atributos e abre a ficha', async () => {
      const { fichasApi, navigate } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichasApi.completar).toHaveBeenCalledWith(npcMock.id, expect.anything());
      expect(fichasApi.completar.mock.invocationCallOrder[0])
        .toBeGreaterThan(fichasApi.atualizarAtributos.mock.invocationCallOrder[0]);
      expect(navigate).toHaveBeenCalledWith(['/mestre/fichas', npcMock.id]);
    });

    it('em jogo sem raças não chama completar e explica', async () => {
      const { fixture, fichasApi, navigate } = await renderNpcsComponent({
        configApiServiceOverride: { listRacas: vi.fn().mockReturnValue(of([])) },
      });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();
      expect(screen.getByText(/Este jogo não tem raças/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(fichasApi.completar).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/mestre/fichas', npcMock.id]);
    });

    it('se os atributos falham, não repete o cadastro ao tentar novamente', async () => {
      const atualizarAtributos = vi.fn()
        .mockReturnValueOnce(throwError(() => ({ error: { message: 'excede o limitador' } })))
        .mockReturnValue(of([]));
      const { fixture, fichaService, fichasApi, navigate } = await renderNpcsComponent({
        fichasApiOverride: { atualizarAtributos },
      });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();

      expect(screen.getByText(/O NPC foi criado, mas os atributos não foram gravados/)).toBeTruthy();
      expect(screen.getByText(/excede o limitador/)).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

      expect(fichaService.criarNpc).toHaveBeenCalledTimes(1);
      expect(atualizarAtributos).toHaveBeenCalledTimes(2);
      expect(fichasApi.completar).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/mestre/fichas', npcMock.id]);
    });

    it('classe fora das permitidas pela raça sai da seleção', async () => {
      const { fixture } = await renderNpcsComponent({
        configApiServiceOverride: {
          listRacas: vi.fn().mockReturnValue(of([
            { id: 2, nome: 'Goblin', classesPermitidas: [{ id: 1, classeId: 4, classeNome: 'Mago' }] },
          ])),
        },
      });
      const comp = fixture.componentInstance;
      comp.abrirDrawer();

      expect(comp.form.value['classeId']).toBe(4);
      expect(comp.classesOptions()).toEqual([{ label: 'Mago', value: 4 }]);
    });

    it('fechar com alterações pede confirmação', async () => {
      const { fixture, confirmationService } = await renderNpcsComponent();
      const confirmar = vi.spyOn(confirmationService, 'confirm');
      const comp = fixture.componentInstance;
      comp.abrirDrawer();
      comp.form.controls['nome'].setValue('Outro');
      comp.form.markAsDirty();

      comp.tentarFechar();

      expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ header: 'Descartar as alterações?' }));
      expect(comp.drawerVisible()).toBe(true);
    });

    it('exibe toast de sucesso após criar NPC', async () => {
      const { toastService } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));

      const nomeInput = screen.getByLabelText('Nome do NPC') as HTMLInputElement;
      fireEvent.input(nomeInput, { target: { value: 'Goblin Chefe' } });
      fireEvent.blur(nomeInput);

      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(toastService.success).toHaveBeenCalledWith(expect.stringContaining('Goblin Chefe'));
    });

    it('nome vazio mostra a mensagem no campo e não chama a API', async () => {
      const { fixture, fichaService } = await renderNpcsComponent({ npcs: [] });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.componentInstance.form.controls['nome'].setValue('');
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();

      expect(screen.getByText('Campo obrigatório')).toBeTruthy();
      expect(fichaService.criarNpc).not.toHaveBeenCalled();
    });

    it('mostra a mensagem do servidor dentro do diálogo e mantém os campos', async () => {
      const { fixture } = await renderNpcsComponent({
        npcs: [],
        fichaServiceOverride: {
          criarNpc: vi.fn().mockReturnValue(throwError(() => ({ error: { message: 'Classe não permitida' } }))),
        },
      });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();

      expect(screen.getByText('Classe não permitida')).toBeTruthy();
      expect(fixture.componentInstance.drawerVisible()).toBe(true);
      expect(fixture.componentInstance.form.value['nome']).toBe('NPC 1');
    });
  });

  describe('erro ao carregar NPCs', () => {
    it('não parece lista vazia e oferece tentar novamente, sem toast duplicado', async () => {
      const loadNpcs = vi.fn()
        .mockReturnValueOnce(throwError(() => new Error('HTTP 500')))
        .mockReturnValue(of([npcMock]));
      const { fixture, toastService } = await renderNpcsComponent({ fichaServiceOverride: { loadNpcs } });

      expect(fixture.nativeElement.querySelector('app-empty-state')).toBeNull();
      expect(toastService.error).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
      fixture.detectChanges();

      expect(screen.getByText('Goblin Chefe')).toBeTruthy();
    });
  });

  describe('NPC em rascunho', () => {
    it('tem o botão "Continuar" que abre o assistente', async () => {
      const { navigate } = await renderNpcsComponent({ npcs: [npcMock] });

      fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));

      expect(navigate).toHaveBeenCalledWith(['/mestre/fichas', npcMock.id, 'edit']);
    });
  });

  describe('botão Voltar (PageHeader)', () => {
    it('exibe o botão Voltar no cabeçalho', async () => {
      const { fixture } = await renderNpcsComponent();
      const botaoVoltar = fixture.nativeElement.querySelector('app-page-header');
      expect(botaoVoltar).not.toBeNull();
    });
  });

  describe('exclusão de NPC', () => {
    it('(FE-226) não há Excluir solto na linha: cada NPC tem "Ações"', async () => {
      const { fixture } = await renderNpcsComponent({ npcs: [npcMock, npcMock2] });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[aria-label^="Excluir NPC"]')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('[aria-label^="Ações de "]')).toHaveLength(2);
    });

    it('chama confirmationService.confirm ao clicar em excluir', async () => {
      const { fixture, confirmationService } = await renderNpcsComponent({ npcs: [npcMock] });
      fixture.detectChanges();

      const confirmSpy = vi.spyOn(confirmationService, 'confirm');
      fixture.componentInstance.confirmarExclusao(npcMock);

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(confirmSpy).toHaveBeenCalledWith(expect.objectContaining({
        message: expect.stringContaining('Goblin Chefe'),
      }));
    });

    describe('NPC com companheiros (FE-141)', () => {
      async function pergunta(listCompanheiros: ReturnType<typeof vi.fn>) {
        const t = await renderNpcsComponent({ npcs: [npcMock], fichasApiOverride: { listCompanheiros } });
        t.fixture.detectChanges();
        const confirm = vi.spyOn(t.confirmationService, 'confirm').mockImplementation((() => {}) as never);
        t.fixture.componentInstance.confirmarExclusao(npcMock);
        return (confirm.mock.calls[0][0] as { message: string }).message;
      }

      it('a pergunta cita os companheiros que vão junto', async () => {
        const lista = vi.fn(() => of([{ id: 8, nome: 'Fenrir' }]));
        expect(await pergunta(lista)).toBe('Excluir Goblin Chefe e os companheiros dele (Fenrir)? Não dá para desfazer.');
        expect(lista).toHaveBeenCalledWith(10, npcMock.id);
      });

      it('sem companheiro, a pergunta continua a mesma', async () => {
        expect(await pergunta(vi.fn(() => of([])))).toBe('Excluir o NPC "Goblin Chefe"?');
      });

      it('se a lista não carrega, avisa que pode haver', async () => {
        expect(await pergunta(vi.fn(() => throwError(() => ({ status: 500 })))))
          .toBe('Excluir Goblin Chefe e os companheiros dele, se houver? Não dá para desfazer.');
      });
    });

    it('não chama deleteFicha antes da confirmação', async () => {
      const { fixture, fichaService, confirmationService } = await renderNpcsComponent({ npcs: [npcMock] });
      fixture.detectChanges();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      vi.spyOn(confirmationService, 'confirm').mockImplementation((() => {}) as any);
      fixture.componentInstance.confirmarExclusao(npcMock);

      expect(fichaService.deleteFicha).not.toHaveBeenCalled();
    });

    it('chama deleteFicha com o id correto após confirmação', async () => {
      const { fixture, fichaService, confirmationService } = await renderNpcsComponent({ npcs: [npcMock] });
      fixture.detectChanges();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      vi.spyOn(confirmationService, 'confirm').mockImplementation(((config: any) => { config.accept?.(); }) as any);
      fixture.componentInstance.confirmarExclusao(npcMock);

      expect(fichaService.deleteFicha).toHaveBeenCalledWith(npcMock.id);
    });

    it('remove o NPC da lista após exclusão com sucesso', async () => {
      const { fixture, confirmationService } = await renderNpcsComponent({ npcs: [npcMock, npcMock2] });
      fixture.detectChanges();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      vi.spyOn(confirmationService, 'confirm').mockImplementation(((config: any) => { config.accept?.(); }) as any);
      fixture.componentInstance.confirmarExclusao(npcMock);
      fixture.detectChanges();

      const npcsRestantes = fixture.componentInstance.npcs();
      expect(npcsRestantes.length).toBe(1);
      expect(npcsRestantes[0].id).toBe(npcMock2.id);
    });

    it('exibe toast de sucesso após excluir NPC', async () => {
      const { fixture, toastService, confirmationService } = await renderNpcsComponent({ npcs: [npcMock] });
      fixture.detectChanges();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      vi.spyOn(confirmationService, 'confirm').mockImplementation(((config: any) => { config.accept?.(); }) as any);
      fixture.componentInstance.confirmarExclusao(npcMock);

      expect(toastService.success).toHaveBeenCalledWith(expect.stringContaining('Goblin Chefe'));
    });
  });


  describe('configuração incompleta ou que não carregou', () => {
    const falha = () => vi.fn().mockReturnValue(throwError(() => new Error('HTTP 500')));

    it('com erro ao carregar, não cria: nasceria zerado e Ativo', async () => {
      const { fixture, fichaService } = await renderNpcsComponent({
        configApiServiceOverride: { listAtributos: falha() },
      });
      const comp = fixture.componentInstance;

      comp.abrirDrawer();
      fixture.detectChanges();
      comp.salvar();

      expect(fichaService.criarNpc).not.toHaveBeenCalled();
      expect((screen.getByRole('button', { name: /Criar NPC/i }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('"Tentar novamente" só preenche o que não foi tocado', async () => {
      const listRacas = vi.fn()
        .mockReturnValueOnce(throwError(() => new Error('HTTP 500')))
        .mockReturnValue(of(racasMock));
      const { fixture } = await renderNpcsComponent({ configApiServiceOverride: { listRacas } });
      const comp = fixture.componentInstance;
      comp.abrirDrawer();
      comp.form.controls['nome'].setValue('Chefe');
      comp.form.controls['descricao'].setValue('Manco');
      comp.form.controls['descricao'].markAsDirty();
      comp.form.controls['classeId'].setValue(4);
      comp.form.controls['classeId'].markAsDirty();

      comp.carregarDificuldadesEAtributos();

      expect(comp.form.getRawValue()).toEqual(expect.objectContaining({
        nome: 'Chefe', descricao: 'Manco', classeId: 4, racaId: 2,
      }));
    });

    it('avisa fora de "Mais detalhes" e no toast que ficará em rascunho', async () => {
      const { fixture, toastService } = await renderNpcsComponent({
        configApiServiceOverride: {
          listGeneros: vi.fn().mockReturnValue(of([])),
          listPresencas: vi.fn().mockReturnValue(of([])),
        },
      });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();
      expect(screen.getByText('Este NPC ficará em rascunho: falta gênero e presença.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(toastService.success).toHaveBeenCalledWith(
        'NPC 1 criado. Ficará em rascunho: falta gênero e presença.',
      );
    });

    it('raça sem classe disponível tem mensagem própria', async () => {
      const { fixture } = await renderNpcsComponent({
        configApiServiceOverride: {
          listRacas: vi.fn().mockReturnValue(of([
            { id: 2, nome: 'Goblin', classesPermitidas: [{ id: 1, classeId: 99, classeNome: 'Sumida' }] },
          ])),
        },
      });

      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      expect(screen.getByText(/A raça Goblin não tem nenhuma classe permitida/)).toBeTruthy();
      expect(screen.queryByText(/Este jogo não tem classes/)).toBeNull();
    });
  });

  describe('erros e envio', () => {
    const erro = (message: string, errors?: Record<string, string>) =>
      vi.fn().mockReturnValue(throwError(() => ({ error: { message, errors } })));

    it('erro do servidor vai para o campo, que rola até a vista, sem segundo aviso', async () => {
      const rolar = vi.fn();
      Element.prototype.scrollIntoView = rolar;
      const { fixture } = await renderNpcsComponent({
        fichaServiceOverride: { criarNpc: erro('Erro de validação', { nome: 'Já existe um NPC com esse nome' }) },
      });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r));

      expect(screen.getAllByText('Já existe um NPC com esse nome')).toHaveLength(1);
      expect(screen.queryByText('Erro de validação')).toBeNull();
      expect(rolar).toHaveBeenCalled();
    });

    it('erro de um atributo aparece nele, junto de um aviso só', async () => {
      const { fixture } = await renderNpcsComponent({
        fichasApiOverride: {
          atualizarAtributos: erro("Atributo 'Força': valor base 80 excede o limitador do nível 1 (10)"),
        },
      });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();

      expect(fixture.componentInstance.erroCampos()['atributo_101']).toContain('limitador');
      expect(document.querySelectorAll('p-message')).toHaveLength(1);
    });

    it('falha ao concluir: repete só o completar, sem novo POST nem PUT', async () => {
      const completar = vi.fn()
        .mockReturnValueOnce(throwError(() => ({ error: { message: 'Ficha incompleta' } })))
        .mockReturnValue(of(npcMock));
      const { fixture, fichaService, fichasApi, navigate } = await renderNpcsComponent({
        fichasApiOverride: { completar },
      });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();
      expect(screen.getByText(/não foi concluído/)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

      expect(fichaService.criarNpc).toHaveBeenCalledTimes(1);
      expect(fichasApi.atualizarAtributos).toHaveBeenCalledTimes(1);
      expect(completar).toHaveBeenCalledTimes(2);
      expect(navigate).toHaveBeenCalledWith(['/mestre/fichas', npcMock.id]);
    });

    it('trava o formulário durante o envio e destrava no erro', async () => {
      const resposta = new Subject<Ficha>();
      const { fixture } = await renderNpcsComponent({
        fichaServiceOverride: { criarNpc: vi.fn().mockReturnValue(resposta) },
      });
      const comp = fixture.componentInstance;
      comp.abrirDrawer();

      comp.salvar();
      expect(comp.form.disabled).toBe(true);

      resposta.error({ error: { message: 'falhou' } });
      expect(comp.form.enabled).toBe(true);
    });
  });

  describe('links "Cadastrar..."', () => {
    const semRacas = { listRacas: vi.fn().mockReturnValue(of([])) };

    it('com alterações, confirmam antes de sair', async () => {
      const { fixture, confirmationService, navigate } = await renderNpcsComponent({
        configApiServiceOverride: semRacas,
      });
      const confirmar = vi.spyOn(confirmationService, 'confirm').mockImplementation((() => undefined) as never);
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.componentInstance.form.markAsDirty();
      fixture.detectChanges();

      fireEvent.click(screen.getByText('Cadastrar raças'));

      expect(navigate).not.toHaveBeenCalled();
      (confirmar.mock.calls[0][0] as { accept: () => void }).accept();
      expect(navigate).toHaveBeenCalledWith(['/mestre/config/racas']);
    });

    it('sem alterações, vão direto', async () => {
      const { fixture, navigate } = await renderNpcsComponent({ configApiServiceOverride: semRacas });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      fireEvent.click(screen.getByText('Cadastrar raças'));

      expect(navigate).toHaveBeenCalledWith(['/mestre/config/racas']);
    });
  });

  describe('nome e "Mais detalhes"', () => {
    it('nome só com espaços não passa', async () => {
      const { fixture, fichaService } = await renderNpcsComponent();
      const comp = fixture.componentInstance;
      comp.abrirDrawer();
      comp.form.controls['nome'].setValue('   ');

      comp.salvar();

      expect(comp.form.controls['nome'].errors).toEqual({ required: true });
      expect(fichaService.criarNpc).not.toHaveBeenCalled();
    });

    it('o título de "Mais detalhes" diz o que há dentro', async () => {
      const { fixture } = await renderNpcsComponent();
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fixture.detectChanges();

      expect(screen.getByText('Mais detalhes: gênero, índole, presença, descrição e visibilidade')).toBeTruthy();
    });
  });

  describe('um aviso só: sem o toast do interceptor', () => {
    const semToast = (context: HttpContext) => context.get(SKIP_ERROR_INTERCEPTOR);

    it('criar, gravar atributos e concluir pedem para o interceptor não avisar', async () => {
      const { fichaService, fichasApi } = await renderNpcsComponent();
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));

      expect(semToast(fichaService.criarNpc.mock.calls[0][2])).toBe(true);
      expect(semToast(fichasApi.atualizarAtributos.mock.calls[0][2])).toBe(true);
      expect(semToast(fichasApi.completar.mock.calls[0][1])).toBe(true);
    });

    it('sem conexão, diz isso no diálogo', async () => {
      const { fixture } = await renderNpcsComponent({
        fichaServiceOverride: { criarNpc: vi.fn().mockReturnValue(throwError(() => ({ status: 0 }))) },
      });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();

      expect(screen.getByText('Sem conexão com o servidor. Verifique sua internet.')).toBeTruthy();
    });

    it('sessão expirada ainda leva ao login', async () => {
      const { fixture, navigate, expirarSessao } = await renderNpcsComponent({
        fichaServiceOverride: { criarNpc: vi.fn().mockReturnValue(throwError(() => ({ status: 401 }))) },
      });
      fireEvent.click(screen.getByRole('button', { name: /Novo NPC/i }));
      fireEvent.click(screen.getByRole('button', { name: /Criar NPC/i }));
      fixture.detectChanges();

      expect(expirarSessao).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });
  });

  describe('"Tentar novamente" com dificuldade escolhida', () => {
    const falhaUmaVez = (depois: unknown) => vi.fn()
      .mockReturnValueOnce(throwError(() => new Error('HTTP 500')))
      .mockReturnValue(of(depois));

    function escolher(comp: NpcsComponent) {
      comp.abrirDrawer();
      comp.form.controls['dificuldadeId'].setValue(dificuldadeFisicaMock.id);
      comp.form.controls['dificuldadeId'].markAsDirty();
      comp.onDificuldadeChange(dificuldadeFisicaMock.id);
    }

    it('quando falhou outra lista, os atributos continuam os da dificuldade', async () => {
      const { fixture } = await renderNpcsComponent({
        configApiServiceOverride: { listPresencas: falhaUmaVez(presencasMock) },
      });
      const comp = fixture.componentInstance;
      escolher(comp);
      comp.form.controls['atributo_102'].setValue(9);
      comp.form.controls['atributo_102'].markAsDirty();

      comp.carregarDificuldadesEAtributos();

      expect(comp.form.getRawValue()).toEqual(expect.objectContaining({
        atributo_101: 5, atributo_102: 9, atributo_103: 2,
      }));
    });

    it('quando falhou a própria lista de atributos, eles chegam com a dificuldade', async () => {
      const { fixture } = await renderNpcsComponent({
        configApiServiceOverride: { listAtributos: falhaUmaVez(atributosMock) },
      });
      const comp = fixture.componentInstance;
      escolher(comp);

      comp.carregarDificuldadesEAtributos();

      expect(comp.form.getRawValue()).toEqual(expect.objectContaining({
        atributo_101: 5, atributo_102: 4, atributo_103: 2,
      }));
      expect(comp.dificuldadeSelecionada()?.id).toBe(dificuldadeFisicaMock.id);
    });
  });
});

describe('NpcsComponent: tags', () => {
  const chefe = { ...npcMock, tags: ['Cidade X'], titulo: 'O Guarda' };
  const dragao = { ...npcMock2, tags: ['Caverna'] };
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const montar = async (o: Parameters<typeof renderNpcsComponent>[0] = {}) => {
    const r = await renderNpcsComponent({ npcs: [chefe, dragao], ...o });
    const comp = r.fixture.componentInstance as any;
    const atualizar = async () => {
      r.fixture.detectChanges();
      await r.fixture.whenStable();
      r.fixture.detectChanges();
    };
    return { ...r, comp, atualizar, el: r.fixture.nativeElement as HTMLElement };
  };
  const nomes = (comp: any) => comp.npcsFiltrados().map((n: Ficha) => n.nome);

  afterEach(() => TestBed.resetTestingModule());

  it('mostra as tags e busca "cidade x" acha o NPC com a tag "Cidade X"', async () => {
    const t = await montar();
    expect(t.el.textContent).toContain('Cidade X');
    t.comp.busca.set('cidade x');
    expect(nomes(t.comp)).toEqual(['Goblin Chefe']);
  });

  it('a busca acha nome, título, raça e classe sem acento nem caixa', async () => {
    const t = await montar();
    for (const [busca, nome] of [['dragao', 'Dragão Ancião'], ['o guarda', 'Goblin Chefe'], ['goblin', 'Goblin Chefe'], ['guerreiro', 'Dragão Ancião']]) {
      t.comp.busca.set(busca);
      expect(nomes(t.comp)).toEqual([nome]);
    }
  });

  it('filtro e busca juntos; vazio de filtro não é lista vazia; "Limpar busca" limpa os dois', async () => {
    const t = await montar();
    t.comp.busca.set('goblin');
    t.comp.tagsEscolhidas.set(['Caverna']);
    await t.atualizar();
    expect(nomes(t.comp)).toEqual([]);
    expect(t.el.querySelector('[data-testid="npc-sem-resultado"]')).not.toBeNull();
    expect(t.el.querySelector('[data-testid="npc-sem-npc"]')).toBeNull();
    t.comp.limparBusca();
    await t.atualizar();
    expect(nomes(t.comp).length).toBe(2);
    expect(t.comp.tagsEscolhidas()).toEqual([]);
  });

  it('sem nenhuma tag no jogo, uma linha diz para que servem; com a primeira, dá lugar ao filtro', async () => {
    const DICA = 'Tags ajudam a achar NPCs por cidade, clã ou família.';
    const t = await montar({ npcs: [npcMock, npcMock2] });
    expect(t.el.textContent).toContain(DICA);
    t.comp.npcs.set([chefe, npcMock2]);
    await t.atualizar();
    expect(t.el.textContent).not.toContain(DICA);
  });

  it('a busca só aparece com mais de 8 NPCs ou com texto', async () => {
    const t = await montar();
    expect(t.el.querySelector('input[type="search"]')).toBeNull();
    t.comp.npcs.set(Array.from({ length: 9 }, (_, i) => ({ ...chefe, id: i + 1 })));
    await t.atualizar();
    expect(t.el.querySelector('input[type="search"]')).not.toBeNull();
  });

  it('criar manda as tags, e um NPC novo começa sem as do anterior', async () => {
    const t = await montar();
    t.comp.abrirDrawer();
    await t.atualizar();
    expect(document.body.textContent).toContain('Ex.: Cidade de Pedravale, Clã do Norte, Família Dorn.');
    expect(document.body.textContent).toContain('Só o Mestre vê.');
    t.comp.form.controls.tags.setValue(['Cidade X']);
    t.comp.salvar();
    expect(t.fichaService.criarNpc.mock.calls[0][1].tags).toEqual(['Cidade X']);
    t.comp.abrirDrawer();
    expect(t.comp.form.controls.tags.value).toEqual([]);
  });

  it('erro 422 das tags aparece no campo', async () => {
    const t = await montar({
      fichaServiceOverride: {
        criarNpc: vi.fn().mockReturnValue(
          throwError(() => ({ status: 422, error: { message: 'Tags inválidas', errors: { tags: 'Use no máximo 20 tags.' } } })),
        ),
      },
    });
    t.comp.abrirDrawer();
    t.comp.salvar();
    await t.atualizar();
    expect(t.comp.erroCampos()['tags']).toBe('Use no máximo 20 tags.');
    expect(document.body.textContent).toContain('Use no máximo 20 tags.');
  });
});

describe('NpcsComponent: agrupar por tag', () => {
  const chefe = { ...npcMock, tags: ['Porto', 'Cidade X'] };
  const dragao = { ...npcMock2, tags: [] as string[] };
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const montar = async (npcs: Ficha[] = [chefe, dragao]) => {
    const r = await renderNpcsComponent({ npcs });
    const comp = r.fixture.componentInstance as any;
    const atualizar = async () => {
      r.fixture.detectChanges();
      await r.fixture.whenStable();
      r.fixture.detectChanges();
    };
    const el = r.fixture.nativeElement as HTMLElement;
    const grupos = () => [...el.querySelectorAll('app-cabecalho-grupo')].map((g) => g.textContent!.replace(/\s+/g, ' ').trim());
    return { ...r, comp, atualizar, el, grupos };
  };

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('fechar um grupo pelo teclado deixa o foco no cabeçalho, e a escolha é da conta e do jogo', async () => {
    const t = await montar();
    t.comp.agrupamento.ligar(true);
    await t.atualizar();
    expect(Object.keys(localStorage).find((k) => k.startsWith('agrupar-por-tag:npcs:'))).toMatch(/^agrupar-por-tag:npcs:[^:]+:\d+$/);
    const botao = t.el.querySelector<HTMLButtonElement>('app-cabecalho-grupo button')!;
    botao.focus();
    botao.click();
    await t.atualizar();
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(botao);
  });

  it('ligar mostra os grupos com quantidade e o total sem repetir; desligar volta', async () => {
    const t = await montar();
    expect(t.grupos()).toEqual([]);
    t.comp.agrupamento.ligar(true);
    await t.atualizar();
    expect(t.grupos()).toEqual(['Cidade X (1)', 'Porto (1)', 'Sem tag (1)']);
    expect(t.el.textContent).toContain('2 no total');
    t.comp.agrupamento.ligar(false);
    await t.atualizar();
    expect(t.grupos()).toEqual([]);
  });

  it('com busca agrupa só o que sobrou, e a tabela fica sem paginação', async () => {
    const muitos = Array.from({ length: 12 }, (_, i) => ({ ...chefe, id: i + 10, nome: `Guarda ${i}` }));
    const t = await montar([...muitos, dragao]);
    t.comp.agrupamento.ligar(true);
    await t.atualizar();
    expect(t.el.querySelector('p-paginator')).toBeNull();
    t.comp.busca.set('dragão');
    await t.atualizar();
    expect(t.grupos()).toEqual(['Sem tag (1)']);
  });

  it('sem nenhuma tag (como para o Jogador) não há botão nem grupo, mesmo lembrado', async () => {
    localStorage.setItem('agrupar-por-tag:npcs', '1');
    const t = await montar([{ ...chefe, tags: null as unknown as string[] }]);
    expect(t.el.querySelector('p-togglebutton')).toBeNull();
    expect(t.grupos()).toEqual([]);
  });
});

describe('NpcsComponent: bônus na linha', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('só lê ao abrir, e mostra os bônus embaixo da linha', async () => {
    const { leitura, fixture } = await renderNpcsComponent({ npcs: [npcMock] });
    expect(leitura.getFichaResumo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Bônus de ' + npcMock.nome }));
    fixture.detectChanges();

    expect(leitura.getFichaResumo).toHaveBeenCalledWith(npcMock.id);
    expect(leitura.listVantagens).toHaveBeenCalledWith(npcMock.id);
    expect(screen.getByRole('button', { name: 'Bloqueio: +5. Ver com o dado' })).toBeTruthy();
  });
});

describe('Novo NPC mostra o que a raça dá (FE-162)', () => {
  const atlas = {
    id: 8, nome: 'Atlas', classesPermitidas: [],
    bonusAtributos: [
      { id: 1, atributoId: 101, atributoNome: 'Força', bonus: 8 },
      { id: 2, atributoId: 103, atributoNome: 'Inteligência', bonus: -3 },
    ],
  };
  const anao = {
    id: 9, nome: 'Anão', classesPermitidas: [],
    bonusAtributos: [{ id: 3, atributoId: 102, atributoNome: 'Agilidade', bonus: 2 }],
  };

  async function abrir() {
    const t = await renderNpcsComponent({
      configApiServiceOverride: { listRacas: vi.fn().mockReturnValue(of([atlas, anao])) },
    });
    const comp = t.fixture.componentInstance as NpcsComponent;
    comp.abrirDrawer();
    const escolher = async (id: number | null) => {
      comp.form.controls['racaId'].setValue(id);
      t.fixture.detectChanges();
      await t.fixture.whenStable();
    };
    const contas = () =>
      [...document.querySelectorAll('[data-conta]')].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    return { ...t, comp, escolher, contas };
  }

  it('escolher a raça mostra o bônus, o total e a penalidade', async () => {
    const t = await abrir();

    await t.escolher(8);

    expect(t.contas()).toEqual(['FOR 1 · Raça +8 = 9', 'INT 1 · Raça −3 = −2']);
    expect(t.comp['resumoAtributos']()).toBe('FOR 9 · AGI 1 · INT −2');
    expect(document.body.textContent).toContain('Atlas dá:');
  });

  it('trocar de raça troca a conta, e tirar volta ao normal', async () => {
    const t = await abrir();
    await t.escolher(8);

    await t.escolher(9);
    expect(t.contas()).toEqual(['AGI 1 · Raça +2 = 3']);

    await t.escolher(null);
    expect(t.contas()).toEqual([]);
  });

  it('a conta acompanha o valor digitado e o que é gravado não leva o bônus', async () => {
    const t = await abrir();
    await t.escolher(8);

    t.comp.form.controls['atributo_101'].setValue(4);
    t.fixture.detectChanges();

    expect(t.contas()[0]).toBe('FOR 4 · Raça +8 = 12');
    expect(t.comp.form.controls['atributo_101'].value).toBe(4);
  });

  it('as opções de raça dizem o que dão', async () => {
    const t = await abrir();

    expect(t.comp['racasNaLista']()[0]).toMatchObject({
      id: 8, nome: 'Atlas', resumo: '+8 Força · −3 Inteligência', leitura: 'Atlas. +8 Força, −3 Inteligência',
    });
  });
});

describe('NpcsComponent: valores pela tabela (FE-179)', () => {
  const etapas = [
    { renascimentos: 0, ascensoes: 0 },
    { renascimentos: 1, ascensoes: 0 },
    { renascimentos: 5, ascensoes: 3 },
  ];
  const tabelaMock = {
    etapas,
    linhas: Array.from({ length: 35 }, (_, i) => ({ nivel: i + 1, celulas: [] })),
  };
  const bonusMock = [
    { id: 201, nome: 'B.B.A', ordemExibicao: 1 },
    { id: 202, nome: 'B.B.M', ordemExibicao: 2 },
    { id: 203, nome: 'Esquiva', ordemExibicao: 3 },
  ];
  const resposta = (mudanca: Partial<ValoresNpc> = {}): ValoresNpc => ({
    xpNecessaria: 5000,
    segueTabela: true,
    atributoVidaId: 102,
    atributos: [
      { atributoConfigId: 101, valor: 17 },
      { atributoConfigId: 102, valor: 16 },
      { atributoConfigId: 103, valor: 10 },
    ],
    gloria: [
      { bonusConfigId: 201, valor: 7 },
      { bonusConfigId: 202, valor: 7 },
      { bonusConfigId: 203, valor: 6 },
    ],
    ...mudanca,
  });
  const niveis = vi.fn(() => of([{ nivel: 1, xpNecessaria: 0 }, { nivel: 20, xpNecessaria: 19000 }]));

  async function abrir(o: Parameters<typeof renderNpcsComponent>[0] & { pontos?: PontosDaFicha } = {}) {
    // A comparação com o jogador é um pedido à parte, sem dificuldade: não conta como busca de valores
    const pedidosDePontos = vi.fn((..._: unknown[]) => of({ pontos: o.pontos }));
    const tabelaApi = {
      tabela: vi.fn(() => of(tabelaMock)),
      valores: vi.fn((..._: unknown[]) => of(resposta())),
      ...o.tabelaApi,
    };
    const t = await renderNpcsComponent({
      ...o,
      tabelaApi: {
        ...tabelaApi,
        valores: vi.fn((jogo: number, pedido: EscolhaNpc) =>
          (pedido.dificuldadeId ? tabelaApi.valores : pedidosDePontos)(jogo, pedido)),
      },
      configApiServiceOverride: {
        listBonus: vi.fn(() => of(bonusMock)),
        listNiveis: niveis,
        ...o.configApiServiceOverride,
      } as never,
      fichasApiOverride: {
        concederXp: vi.fn(() => of({})),
        getFicha: vi.fn(() => of({ ...npcMock, xp: 0 })),
        anotarRenascimentos: vi.fn(() => of({})),
        listarAjustes: vi.fn(() => of([])),
        criarAjuste: vi.fn(() => of({})),
        ...o.fichasApiOverride,
      },
    });
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const comp = t.fixture.componentInstance as any;
    const perguntar = vi.spyOn(t.confirmationService, 'confirm').mockImplementation((() => undefined) as never);
    comp.abrirDrawer();
    t.fixture.detectChanges();
    const ver = () => t.fixture.detectChanges();
    const valor = (campo: string) => comp.form.getRawValue()[campo];
    const atributos = () => [101, 102, 103].map((id) => valor('atributo_' + id));
    const gloria = () => [201, 202, 203].map((id) => valor('gloria_' + id));
    const escolher = (nivel: number, etapa: string, dificuldade: number | null = 1) => {
      comp.form.controls['nivel'].setValue(nivel);
      comp.form.controls['etapa'].setValue(etapa);
      comp.form.controls['dificuldadeId'].setValue(dificuldade);
      comp.onDificuldadeChange(dificuldade);
      vi.advanceTimersByTime(300);
      ver();
    };
    const mudarNivel = (nivel: number) => {
      comp.form.controls['nivel'].setValue(nivel);
      vi.advanceTimersByTime(300);
      ver();
    };
    const pergunta = () => perguntar.mock.calls.at(-1)![0] as {
      message: string; acceptLabel: string; rejectLabel: string; accept: () => void; reject?: () => void;
    };
    return { ...t, tabelaApi, pedidosDePontos, comp, perguntar, pergunta, ver, valor, atributos, gloria, escolher, mudarNivel };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    niveis.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('dá nome às etapas', () => {
    expect(nomeDaEtapa(0, 0)).toBe('Sem renascimento');
    expect(nomeDaEtapa(1, 0)).toBe('1º renascimento');
    expect(nomeDaEtapa(5, 1)).toBe('1ª ascensão');
  });

  it('nível 20, 3ª ascensão e Médio preenchem os atributos e a Glória com a resposta', async () => {
    const t = await abrir();

    t.escolher(20, '5:3');

    expect(t.tabelaApi['valores']).toHaveBeenCalledExactlyOnceWith(10, {
      nivel: 20, renascimentos: 5, ascensoes: 3, dificuldadeId: 1,
    });
    expect(t.atributos()).toEqual([17, 16, 10]);
    expect(t.gloria()).toEqual([7, 7, 6]);
    expect(document.body.textContent).toContain('Valores de Fraco no nível 20, 3ª ascensão. Você pode mudar.');
    // 20 + 5 + 3 de ameaça; vida soma Agilidade 16
    expect(document.body.textContent).toContain('Vida 44 · Ameaça 28');
    expect(document.body.textContent).toContain('Antes de vantagens e itens.');
    expect(document.body.textContent).toContain('Glória · 20 nos bônus');
    expect(t.perguntar).not.toHaveBeenCalled();
  });

  it('no computador, Atributos e Glória nascem abertos e o título é só "Atributos"', async () => {
    const t = await abrir();

    t.escolher(20, '5:3');

    expect(t.comp.atributosRecolhidos()).toBe(false);
    expect(t.comp.gloriaRecolhida()).toBe(false);
    expect(screen.getByText('Atributos', { selector: 'legend *' })).toBeTruthy();
    expect(document.querySelector('[data-resumo]')).toBeNull();
  });

  it('etapa sem Glória deixa o quadro da Glória fechado', async () => {
    const t = await abrir({ tabelaApi: { valores: vi.fn(() => of(resposta({ gloria: [] }))) } });

    t.escolher(1, '0:0');

    expect(t.comp.atributosRecolhidos()).toBe(false);
    expect(t.comp.gloriaRecolhida()).toBe(true);
  });

  it('no celular ficam fechados, com o resumo numa linha abaixo do título', async () => {
    const t = await abrir();
    t.comp.celular.set(true);

    t.escolher(20, '5:3');

    expect(t.comp.gloriaRecolhida()).toBe(true);
    const resumo = document.querySelector('[data-resumo]')!;
    expect(resumo.textContent).toContain('17');
    expect(resumo.closest('legend')).toBeNull();
  });

  it('com a parte Ameaça desligada, o resumo mostra só a vida', async () => {
    const t = await abrir({ partesLigadas: (parte) => parte !== 'AMEACA' });

    t.escolher(20, '5:3');

    expect(document.body.textContent).toContain('Vida 44');
    expect(document.body.textContent).not.toContain('Ameaça');
  });

  it('mudar Força e trocar o nível pergunta; "Manter os meus" conserva a Força', async () => {
    const t = await abrir();
    t.escolher(20, '5:3');
    t.comp.form.controls['atributo_101'].setValue(25);
    t.tabelaApi['valores'].mockReturnValue(of(resposta({
      atributos: [{ atributoConfigId: 101, valor: 19 }, { atributoConfigId: 102, valor: 18 }, { atributoConfigId: 103, valor: 11 }],
    })));

    t.mudarNivel(21);

    expect(t.pergunta()).toEqual(expect.objectContaining({
      message: 'Você mudou alguns valores. Trocar pelos da tabela?',
      rejectLabel: 'Manter os meus', acceptLabel: 'Trocar os valores',
    }));
    t.pergunta().reject?.();
    expect(t.atributos()).toEqual([25, 16, 10]);
    expect(t.valor('nivel')).toBe(21);
  });

  it('"Trocar os valores" troca', async () => {
    const t = await abrir();
    t.escolher(20, '5:3');
    t.comp.form.controls['atributo_101'].setValue(25);

    t.mudarNivel(21);
    t.pergunta().accept();

    expect(t.atributos()).toEqual([17, 16, 10]);
  });

  it('mudar só a Glória à mão também pergunta, e tirar a dificuldade pergunta antes de limpar', async () => {
    const t = await abrir();
    t.escolher(20, '5:3');
    t.comp.form.controls['gloria_201'].setValue(30);

    t.comp.onDificuldadeChange(null);

    expect(t.perguntar).toHaveBeenCalledTimes(1);
    expect(t.gloria()).toEqual([30, 7, 6]);
    t.pergunta().accept();
    expect(t.atributos()).toEqual([1, 1, 1]);
    expect(t.gloria()).toEqual([0, 0, 0]);
  });

  it('sem dificuldade, nível e etapa não buscam nem mudam os atributos', async () => {
    const t = await abrir();
    t.comp.form.controls['atributo_101'].setValue(9);

    t.mudarNivel(12);

    expect(t.tabelaApi['valores']).not.toHaveBeenCalled();
    expect(t.atributos()).toEqual([9, 1, 1]);
  });

  describe('(FE-206) trava de pontos', () => {
    const saldo = { total: 12, gastos: 0, saldo: 12, doJogador: 12, aMais: 0 };
    const pontos: PontosDaFicha = { atributo: saldo, aptidao: null, vantagem: saldo, bonusAMais: [] };
    const placar = () => document.querySelector('[data-testid="saldo"]')!.textContent!.replace(/\s+/g, ' ');
    const comPontos = async () => {
      const t = await abrir({ pontos });
      vi.advanceTimersByTime(300);
      t.ver();
      return t;
    };
    const por = (t: Awaited<ReturnType<typeof abrir>>, valor: number) => {
      t.comp.form.controls['atributo_101'].setValue(valor);
      t.ver();
    };

    it('sem dificuldade, passar do total trava a criação e diz o que fazer', async () => {
      const t = await comPontos();
      expect(t.pedidosDePontos).toHaveBeenCalledWith(10, { nivel: 1, renascimentos: 0, ascensoes: 0, racaId: 2, classeId: 3 });
      // O mínimo de cada atributo não gasta ponto que o Mestre não pôs
      expect(t.atributos()).toEqual([0, 0, 0]);
      expect(t.comp.motivoSemCriar()).toBeNull();
      por(t, 11);
      expect(placar()).toContain('Gastos 11 de 12 · Sobra 1');
      expect(t.comp.motivoSemCriar()).toBeNull();
      expect(t.comp.maximoDe({ id: 101, valorMaximo: 50 })).toBe(12);

      por(t, 15);
      expect(placar()).toContain('3 a mais');
      expect(t.comp.motivoSemCriar()).toBe('Para criar, tire os pontos a mais ou ligue "Sem limite de pontos".');
      t.comp.salvar();
      expect(t.fichaService.criarNpc).not.toHaveBeenCalled();
    });

    it('com "Sem limite de pontos", cria e manda a escolha', async () => {
      const t = await comPontos();
      t.comp.form.controls['nome'].setValue('Chefe');
      por(t, 13);
      t.comp.mudarLimite(true);
      t.ver();
      expect(t.comp.motivoSemCriar()).toBeNull();

      t.comp.salvar();
      expect(t.fichaService.criarNpc).toHaveBeenCalledWith(10, expect.objectContaining({ semLimiteDePontos: true }), expect.anything());
    });

    it('escolher a dificuldade liga o interruptor, e o quadro diz quanto passa', async () => {
      const t = await comPontos();
      t.escolher(1, '0:0');
      expect(t.comp.semLimite()).toBe(true);
      expect(document.querySelector('app-pontos-npc')!.textContent).toContain('31 a mais');

      por(t, 27);
      expect(document.querySelector('app-pontos-npc')!.textContent).toContain('41 a mais');
    });

    it('servidor sem a comparação: não limita', async () => {
      const t = await abrir();
      vi.advanceTimersByTime(300);
      por(t, 40);
      expect(document.querySelector('[data-testid="saldo"]')).toBeNull();
      expect(t.comp.motivoSemCriar()).toBeNull();
    });
  });

  it('valores fixos: diz que não muda com o nível', async () => {
    const t = await abrir({ tabelaApi: { valores: vi.fn(() => of(resposta({ segueTabela: false, gloria: [] }))) } });

    t.escolher(20, '0:0');

    expect(document.body.textContent).toContain('Fraco usa valores fixos: não muda com o nível.');
    expect(t.gloria()).toEqual([0, 0, 0]);
  });

  it('no servidor antigo, valores fixos também perguntam antes de sobrescrever', async () => {
    const t = await renderNpcsComponent();
    const comp = t.fixture.componentInstance;
    const perguntar = vi.spyOn(t.confirmationService, 'confirm').mockImplementation((() => undefined) as never);
    comp.abrirDrawer();
    comp.form.controls['atributo_101'].setValue(12);

    comp.onDificuldadeChange(dificuldadeFisicaMock.id);

    expect(perguntar).toHaveBeenCalledTimes(1);
    expect(comp.form.getRawValue()['atributo_101']).toBe(12);
  });

  it('no servidor antigo não há nível, etapa, Glória nem resumo', async () => {
    const t = await renderNpcsComponent();
    t.fixture.componentInstance.abrirDrawer();
    t.fixture.detectChanges();

    expect(screen.queryByText('Nível')).toBeNull();
    expect(screen.queryByText('Etapa')).toBeNull();
    expect(document.body.textContent).not.toContain('nos bônus');
    expect(document.body.textContent).not.toContain('Ameaça');
  });

  it('outro erro da tabela é erro de configuração, com nova tentativa', async () => {
    const t = await abrir({ tabelaApi: { tabela: vi.fn(() => throwError(() => ({ status: 500 }))) } });

    expect(t.comp.erroConfig()).toBe(true);
  });

  it('só uma etapa e parte desligada: sem Etapa e sem Glória', async () => {
    await abrir({
      tabelaApi: { tabela: vi.fn(() => of({ ...tabelaMock, etapas: [etapas[0]] })) },
      partesLigadas: (parte) => parte !== 'RENASCIMENTO',
    });

    expect(screen.queryByText('Etapa')).toBeNull();
    expect(screen.getByText('Nível')).toBeTruthy();
    expect(document.body.textContent).not.toContain('nos bônus');
  });

  it('só a última resposta vale, e criar espera a busca', async () => {
    const primeira = new Subject<ValoresNpc>();
    const segunda = new Subject<ValoresNpc>();
    const valores = vi.fn().mockReturnValueOnce(primeira).mockReturnValue(segunda);
    const t = await abrir({ tabelaApi: { valores } });
    t.escolher(10, '0:0');
    t.mudarNivel(20);

    t.comp.salvar();
    expect(t.fichaService.criarNpc).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: /Criar NPC/i }) as HTMLButtonElement).disabled).toBe(true);

    segunda.next(resposta());
    primeira.next(resposta({ atributos: [{ atributoConfigId: 101, valor: 99 }] }));
    t.ver();

    expect(t.atributos()).toEqual([17, 16, 10]);
    expect((screen.getByRole('button', { name: /Criar NPC/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('erro da busca fica no lugar, não mexe nos campos, e tenta de novo', async () => {
    const valores = vi.fn().mockReturnValueOnce(throwError(() => ({ status: 500 }))).mockReturnValue(of(resposta()));
    const t = await abrir({ tabelaApi: { valores } });

    t.escolher(20, '5:3');

    expect(t.atributos()).toEqual([1, 1, 1]);
    expect(document.body.textContent).toContain('Não foi possível buscar os valores.');
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    vi.advanceTimersByTime(300);
    expect(t.atributos()).toEqual([17, 16, 10]);
  });

  it('a vida acompanha o atributo e o bônus da raça', async () => {
    const t = await abrir({
      configApiServiceOverride: {
        listRacas: vi.fn(() => of([{ id: 2, nome: 'Anão', bonusAtributos: [{ atributoId: 102, bonus: 2 }] }])),
      } as never,
    });
    t.escolher(20, '5:3');
    expect(document.body.textContent).toContain('Vida 46 · Ameaça 28');

    t.comp.form.controls['atributo_102'].setValue(20);
    t.ver();

    expect(document.body.textContent).toContain('Vida 50 · Ameaça 28');
  });

  it('salva na ordem: criar, XP, etapa, atributos, Glória uma por vez e concluir', async () => {
    const t = await abrir();
    t.escolher(20, '5:3');
    t.comp.form.controls['gloria_203'].setValue(0);

    t.comp.salvar();

    const { concederXp, anotarRenascimentos, atualizarAtributos, criarAjuste, completar } = t.fichasApi as never as Record<string, ReturnType<typeof vi.fn>>;
    const ordem = [t.fichaService.criarNpc, concederXp, anotarRenascimentos, atualizarAtributos, criarAjuste, completar]
      .map((pedido) => pedido.mock.invocationCallOrder[0]);
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    expect(concederXp.mock.calls[0].slice(0, 2)).toEqual([1, 19000]);
    expect(anotarRenascimentos).toHaveBeenCalledWith(1, { renascimentos: 5, ascensoes: 3, passarPorCima: true });
    expect(criarAjuste.mock.calls.map((c) => c[1])).toEqual([201, 202].map((id) => ({
      alvo: 'BONUS', alvoConfigId: id, valor: 7, nome: 'Glória inicial', categoria: 'GLORIA', passarPorCima: true,
    })));
    expect(completar).toHaveBeenCalledTimes(1);
    expect(t.toastService.success).toHaveBeenCalledTimes(1);
  });

  it('nível 1 sem etapa e sem Glória salva como antes', async () => {
    const t = await abrir();

    t.comp.salvar();

    const api = t.fichasApi as never as Record<string, ReturnType<typeof vi.fn>>;
    expect(niveis).not.toHaveBeenCalled();
    expect(api['concederXp']).not.toHaveBeenCalled();
    expect(api['anotarRenascimentos']).not.toHaveBeenCalled();
    expect(api['criarAjuste']).not.toHaveBeenCalled();
    expect(api['atualizarAtributos']).toHaveBeenCalledTimes(1);
    expect(api['completar']).toHaveBeenCalledTimes(1);
  });

  it('falha na Glória do 3º bônus: a nova tentativa não repete os dois primeiros', async () => {
    const criarAjuste = vi.fn()
      .mockReturnValueOnce(of({})).mockReturnValueOnce(of({}))
      .mockReturnValueOnce(throwError(() => ({ error: { message: 'caiu' } })))
      .mockReturnValue(of({}));
    const listarAjustes = vi.fn(() => of([201, 202].map((id) => ({ nome: 'Glória inicial', alvoConfigId: id }))));
    const t = await abrir({ fichasApiOverride: { criarAjuste, listarAjustes } });
    t.escolher(20, '5:3');

    t.comp.salvar();
    t.ver();
    expect(document.body.textContent).toContain('a Glória não foi gravada');
    t.comp.salvar();

    expect(criarAjuste.mock.calls.map((c) => c[1].alvoConfigId)).toEqual([201, 202, 203, 203]);
    expect(t.fichaService.criarNpc).toHaveBeenCalledTimes(1);
    expect((t.fichasApi as never as Record<string, unknown>)['atualizarAtributos']).toHaveBeenCalledTimes(1);
    expect(t.comp.drawerVisible()).toBe(false);
  });

  it('falha no XP diz tudo o que não foi gravado, só o que se aplica', async () => {
    const concederXp = vi.fn(() => throwError(() => ({ status: 0 })));
    const t = await abrir({ fichasApiOverride: { concederXp } });
    t.escolher(20, '5:3');
    for (const [campo, id] of [['racaId', 1], ['classeId', 1], ['generoId', 1], ['indoleId', 1], ['presencaId', 1]] as const) {
      t.comp.form.controls[campo].setValue(id);
    }

    t.comp.salvar();
    t.ver();

    expect(document.body.textContent!.replace(/\s+/g, ' ')).toContain(
      'O NPC foi criado, mas não foram gravados o nível, a etapa, os atributos e a Glória. Ele também não foi concluído.',
    );
  });

  it('nível apagado volta a 1 ao sair do campo e a tabela responde', async () => {
    const t = await abrir();
    t.escolher(20, '5:3');
    const campo = document.getElementById('npc-nivel') as HTMLInputElement;

    campo.value = '';
    t.mudarNivel(null as never);
    fireEvent.blur(campo);
    vi.advanceTimersByTime(300);
    t.ver();

    expect(t.valor('nivel')).toBe(1);
    expect(campo.value).toBe('1');
    expect(t.tabelaApi['valores']).toHaveBeenLastCalledWith(10, expect.objectContaining({ nivel: 1 }));
  });

  it('com outra confirmação aberta, a pergunta de troca não toma o lugar dela', async () => {
    const t = await abrir();
    t.escolher(20, '5:3');
    t.comp.form.controls['atributo_101'].setValue(25);
    t.comp.form.markAsDirty();
    const resposta21 = new Subject<ValoresNpc>();
    t.tabelaApi['valores'].mockReturnValue(resposta21);
    t.mudarNivel(21);
    t.perguntar.mockRestore();
    const perguntar = vi.spyOn(t.confirmationService, 'confirm');
    t.comp.tentarFechar();
    t.ver();
    expect(document.querySelector('.p-dialog.p-confirmdialog')?.textContent).toContain('Descartar');

    resposta21.next(resposta());
    t.ver();

    expect(perguntar).toHaveBeenCalledTimes(1);
    expect(t.atributos()).toEqual([25, 16, 10]);
  });

  it.each([
    ['já gravado não soma de novo', 19000, []],
    ['gravado pela metade manda o que falta', 9000, [10000]],
  ])('falha no XP %s', async (_, xpNaFicha, enviado) => {
    const concederXp = vi.fn().mockReturnValueOnce(throwError(() => ({ status: 0 }))).mockReturnValue(of({}));
    const getFicha = vi.fn(() => of({ ...npcMock, xp: xpNaFicha }));
    const t = await abrir({ fichasApiOverride: { concederXp, getFicha } });
    t.escolher(20, '0:0');

    t.comp.salvar();
    t.ver();
    expect(document.body.textContent).toContain('não foram gravados o nível, os atributos e a Glória.');
    t.comp.salvar();

    expect(concederXp.mock.calls.slice(1).map((c) => c[1])).toEqual(enviado);
    expect((t.fichasApi as never as Record<string, unknown>)['completar']).toHaveBeenCalledTimes(1);
  });
});

describe('NpcsComponent: página válida (FE-178)', () => {
  const muitos = (quantos: number) =>
    Array.from({ length: quantos }, (_, i) => ({ ...npcMock, id: i + 10, nome: `Guarda ${String(i + 1).padStart(2, '0')}`, tags: ['Porto'] }));
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const montar = async (quantos: number) => {
    const r = await renderNpcsComponent({ npcs: muitos(quantos) });
    const t = paginador(r.fixture);
    await t.assentar();
    return { ...t, comp: r.fixture.componentInstance as any, ver: () => t.linhas(/Guarda \d\d/) };
  };

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('buscar na página 3 volta à primeira', async () => {
    const t = await montar(30);
    await t.irPara(3);
    await t.digitar('input[type="search"]', 'guarda 0');
    expect(t.ver()[0]).toBe('Guarda 01');
    await t.digitar('input[type="search"]', '');
    expect(t.atual()).toBe('1');
  });

  it('agrupar e desagrupar volta à primeira', async () => {
    const t = await montar(30);
    await t.irPara(3);
    t.comp.agrupamento.ligar(true);
    await t.assentar();
    t.comp.agrupamento.ligar(false);
    await t.assentar();
    expect(t.atual()).toBe('1');
    expect(t.ver()[0]).toBe('Guarda 01');
  });

  it('a lista encolheu várias páginas (outro Mestre): vai para a última que existe', async () => {
    const t = await montar(40);
    await t.irPara(4);
    t.comp.npcs.set(muitos(12));
    await t.assentar();
    expect(t.atual()).toBe('2');
    expect(t.ver()).toEqual(['Guarda 11', 'Guarda 12']);
  });

  it('recarregar os mesmos dados na página 2 permanece', async () => {
    const t = await montar(30);
    await t.irPara(2);
    t.comp.carregarNpcs();
    await t.assentar();
    expect(t.atual()).toBe('2');
    expect(t.ver()[0]).toBe('Guarda 11');
  });
});

describe('NpcsComponent — chegar à ficha e ajuda', () => {
  it('no computador, tocar no nome abre a ficha', async () => {
    const { navigate } = await renderNpcsComponent({ npcs: [npcMock] });
    fireEvent.click(await screen.findByRole('button', { name: 'Ver ficha de Goblin Chefe' }));
    expect(navigate).toHaveBeenCalledWith(['/mestre/fichas', 1]);
  });

  it('o título tem o "?" com texto próprio', async () => {
    const { fixture } = await renderNpcsComponent();
    const cabecalho = fixture.debugElement.query(By.directive(PageHeaderStubComponent)).componentInstance;
    expect(cabecalho.ajuda).toBe('npc.tela');
  });
});

describe('NpcsComponent: cena (FE-193)', () => {
  const emCena = () => ({ ler: vi.fn(() => of({ npcs: [{ fichaId: 1 }], grupos: [] })), porNpcs: vi.fn(() => of({ npcs: [], grupos: [] })) });

  it('marca quem está em cena e oferece tirar ou pôr, sem sumir ninguém', async () => {
    const api = emCena();
    const t = await renderNpcsComponent({ npcs: [npcMock, npcMock2], cenaApi: api });
    const c = t.fixture.componentInstance as any;
    expect(screen.getAllByText('Em cena')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Grupos' })).toBeTruthy();
    const menu = { toggle: vi.fn() };
    const item = (nome: string) => c.itensDoMenu().find((i: { label?: string }) => i.label === nome);
    c.abrirMenu(new Event('click'), npcMock, menu);
    expect(item('Tirar de cena')).toBeTruthy();
    c.abrirMenu(new Event('click'), npcMock2, menu);
    item('Pôr em cena').command();
    expect(api.porNpcs).toHaveBeenCalledWith(10, [2], true);
  });

  it('com a cena em falha a lista abre igual, sem etiqueta nem ações de cena', async () => {
    const t = await renderNpcsComponent({
      npcs: [npcMock], cenaApi: { ler: vi.fn(() => throwError(() => ({ status: 500 }))), porNpcs: vi.fn() },
    });
    expect(screen.getAllByText('Goblin Chefe').length).toBeGreaterThan(0);
    expect(screen.queryByText('Em cena')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Grupos' })).toBeNull();
    const c = t.fixture.componentInstance as any;
    c.abrirMenu(new Event('click'), npcMock, { toggle: vi.fn() });
    expect(c.itensDoMenu().map((i: { label?: string }) => i.label)).not.toContain('Pôr em cena');
  });
});

describe('NpcsComponent: ações da linha (FE-226)', () => {
  const rotulos = (c: any) => c.itensDoMenu().map((i: { label?: string; separator?: boolean }) => i.label ?? '—');

  it('NPC pronto: Editar abre o assistente e Excluir vem por último', async () => {
    const t = await renderNpcsComponent({ npcs: [{ ...npcMock, status: 'ATIVA' }] });
    const c = t.fixture.componentInstance as any;
    c.abrirMenu(new Event('click'), { ...npcMock, status: 'ATIVA' }, { toggle: vi.fn() });
    expect(rotulos(c)[0]).toBe('Editar');
    expect(rotulos(c).slice(-2)).toEqual(['—', 'Excluir']);
    c.itensDoMenu()[0].command();
    expect(t.navigate).toHaveBeenCalledWith(['/mestre/fichas', npcMock.id, 'edit']);
    const excluir = vi.spyOn(c, 'confirmarExclusao').mockImplementation(() => {});
    c.itensDoMenu().at(-1).command();
    expect(excluir).toHaveBeenCalled();
  });

  it('rascunho: Continuar fica na linha e o menu não repete Editar', async () => {
    const t = await renderNpcsComponent({ npcs: [{ ...npcMock, status: 'RASCUNHO' }] });
    const c = t.fixture.componentInstance as any;
    c.abrirMenu(new Event('click'), { ...npcMock, status: 'RASCUNHO' }, { toggle: vi.fn() });
    expect(rotulos(c)).not.toContain('Editar');
    expect(screen.getByRole('button', { name: /Continuar/ })).toBeTruthy();
  });
});
