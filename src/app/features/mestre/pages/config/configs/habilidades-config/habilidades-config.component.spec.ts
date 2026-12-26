/**
 * HabilidadesConfigComponent — Spec (Mestre)
 *
 * Migrado para BaseConfigComponent + HabilidadeConfigService.
 * NOTA JIT: a tabela e a ajuda saem dos imports para evitar NG0950.
 * Foco: sinais, CRUD, tratamento de 409, truncamento, estado sem jogo.
 */
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { Confirmation, MessageService } from 'primeng/api';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { CampoOrdemComponent } from '@shared/components/config-dialogo/dialogo.components';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from 'primeng/api';

import { registrarTags } from '@shared/tags/tags.testing';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { HabilidadesConfigComponent } from './habilidades-config.component';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { AuthService } from '@services/auth.service';

registrarTags();

// ============================================================
// Dados de teste
// ============================================================

const golpeBrutalMock: HabilidadeConfig = {
  id: 1,
  jogoId: 10,
  nome: 'Golpe Brutal',
  danoEfeito: '2D6+FOR de dano físico',
  descricao: 'Um golpe poderoso que derruba oponentes',
  ordemExibicao: 1,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const chamaSagradaMock: HabilidadeConfig = {
  id: 2,
  jogoId: 10,
  nome: 'Chama Sagrada',
  danoEfeito: '3D8 de dano sagrado',
  descricao: null,
  ordemExibicao: 2,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const habilidadeSemEfeitoMock: HabilidadeConfig = {
  id: 3,
  jogoId: 10,
  nome: 'Esquiva Perfeita',
  danoEfeito: null,
  descricao: 'Evita o próximo ataque',
  ordemExibicao: 3,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

// ============================================================
// Helpers de mock
// ============================================================

function criarHabilidadeServiceMock(
  habilidades: HabilidadeConfig[] = [golpeBrutalMock, chamaSagradaMock],
  temJogo = true,
) {
  const jogoAtual = temJogo ? { id: 10, nome: 'Campanha Teste', ativo: true } : null;
  return {
    loadItems:      vi.fn().mockReturnValue(of(habilidades)),
    createItem:     vi.fn().mockReturnValue(of(golpeBrutalMock)),
    updateItem:     vi.fn().mockReturnValue(of(golpeBrutalMock)),
    conferindo: (_id: number, _dados: object, gravar: () => unknown) => gravar(),
    deleteItem:     vi.fn().mockReturnValue(of(void 0)),
    currentGameId:  () => (temJogo ? 10 : null),
    hasCurrentGame: () => temJogo,
    currentGame:    () => jogoAtual,
  };
}

function criarConfigApiMock(
  habilidades: HabilidadeConfig[] = [golpeBrutalMock, chamaSagradaMock],
) {
  return {
    listHabilidades:   vi.fn().mockReturnValue(of(habilidades)),
    listAtributos: vi.fn().mockReturnValue(of([])),
    listClasses: vi.fn().mockReturnValue(of([{ id: 1, nome: 'Guerreiro' }, { id: 2, nome: 'Mago' }])),
    createHabilidade:  vi.fn().mockReturnValue(of(golpeBrutalMock)),
    updateHabilidade:  vi.fn().mockReturnValue(of(golpeBrutalMock)),
    deleteHabilidade:  vi.fn().mockReturnValue(of(void 0)),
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

/** O template é o de verdade; só a tabela e a ajuda (inputs de signal) ficam de fora no JIT. */
function semFilhosDeSignal(tb: TestBed) {
  tb.overrideComponent(HabilidadesConfigComponent, {
    remove: { imports: [BaseConfigTableComponent, AjudaComponent] },
    add: { schemas: [NO_ERRORS_SCHEMA] },
  });
  tb.overrideComponent(CampoOrdemComponent, {
    remove: { imports: [AjudaComponent] },
    add: { schemas: [NO_ERRORS_SCHEMA] },
  });
}

async function renderHabilidades(
  habilidades: HabilidadeConfig[] = [golpeBrutalMock, chamaSagradaMock],
  temJogo = true,
) {
  const habilidadeServiceMock  = criarHabilidadeServiceMock(habilidades, temJogo);
  const configApiMock          = criarConfigApiMock(habilidades);
  const currentGameServiceMock = criarCurrentGameServiceMock(temJogo);
  const toastServiceMock       = criarToastServiceMock();

  const result = await render(HabilidadesConfigComponent, {
    configureTestBed: semFilhosDeSignal,
    providers: [
      { provide: HabilidadeConfigService, useValue: habilidadeServiceMock },
      { provide: ConfigApiService,        useValue: configApiMock },
      { provide: CurrentGameService,      useValue: currentGameServiceMock },
      { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
      { provide: ToastService,            useValue: toastServiceMock },
      MessageService,
      ConfirmationService,
    ],
  });

  const confirmationService = result.fixture.componentRef.injector.get(ConfirmationService);
  return { ...result, habilidadeServiceMock, configApiMock, toastServiceMock, confirmationService };
}

// ============================================================
// Testes
// ============================================================

describe('HabilidadesConfigComponent', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // 1. Carregamento de dados
  // ----------------------------------------------------------

  describe('carregamento de dados', () => {
    it('deve carregar habilidades ao inicializar quando há jogo selecionado', async () => {
      const { habilidadeServiceMock } = await renderHabilidades();

      expect(habilidadeServiceMock.loadItems).toHaveBeenCalled();
    });

    it('deve exibir habilidades carregadas', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const linhas = (fixture.componentInstance as any).linhas() as { nome: string }[];

      expect(linhas.map((h) => h.nome)).toEqual(['Golpe Brutal', 'Chama Sagrada']);
    });

    it('não deve carregar quando não há jogo selecionado', async () => {
      const { habilidadeServiceMock } = await renderHabilidades([], false);

      expect(habilidadeServiceMock.loadItems).not.toHaveBeenCalled();
    });

    it('deve exibir aviso de sem jogo quando hasGame é false', async () => {
      await renderHabilidades([], false);

      expect(screen.getByText(/Selecione um jogo no cabeçalho/)).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 2. Sinais de estado
  // ----------------------------------------------------------

  describe('sinais de estado', () => {
    it('items deve ter 2 itens após carregamento', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.items().length).toBe(2);
    });

    it('dialogVisible deve inicializar como false', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.dialogVisible()).toBe(false);
    });

    it('editMode deve inicializar como false', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.editMode()).toBe(false);
    });

    it('erroConflito deve inicializar como false', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.erroConflito()).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // 3. openDrawer e editMode
  // ----------------------------------------------------------

  describe('openDrawer', () => {
    it('o campo de tags mostra exemplos', async () => {
      const { fixture } = await renderHabilidades();
      fixture.componentInstance.openDrawer();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(document.body.textContent).toContain('Ex.: Clã do Norte, Família Dorn, Ritual antigo.');
    });

    it('deve abrir dialog em modo criação quando chamado sem argumento', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      fixture.detectChanges();

      expect(comp.dialogVisible()).toBe(true);
      expect(comp.editMode()).toBe(false);
    });

    it('deve abrir dialog em modo edição com dados da habilidade', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(golpeBrutalMock);
      fixture.detectChanges();

      expect(comp.dialogVisible()).toBe(true);
      expect(comp.editMode()).toBe(true);
      expect(comp.currentEditId()).toBe(1);
      expect(comp.form.get('nome')?.value).toBe('Golpe Brutal');
      expect(comp.form.get('danoEfeito')?.value).toBe('2D6+FOR de dano físico');
    });

    it('deve fechar dialog e resetar erroConflito ao chamar closeDialog', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      comp.closeDrawer();
      fixture.detectChanges();

      expect(comp.dialogVisible()).toBe(false);
      expect(comp.erroConflito()).toBe(false);
    });

    it('deve preencher danoEfeito como string vazia quando null no modo edição', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(habilidadeSemEfeitoMock);
      fixture.detectChanges();

      expect(comp.form.get('danoEfeito')?.value).toBe('');
    });
  });

  // ----------------------------------------------------------
  // 4. save — criação e edição
  // ----------------------------------------------------------

  describe('save', () => {
    it('deve chamar createHabilidade ao salvar nova habilidade', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      comp.form.patchValue({
        nome: 'Ataque Relâmpago',
        danoEfeito: '1D10+AGI',
        ordemExibicao: 3,
      });
      comp.save();

      expect(configApiMock.createHabilidade).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ nome: 'Ataque Relâmpago', danoEfeito: '1D10+AGI' }),
        expect.anything(),
      );
    });

    it('deve chamar updateHabilidade ao salvar habilidade existente', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(golpeBrutalMock);
      comp.form.patchValue({ nome: 'Golpe Devastador' });
      comp.save();

      expect(configApiMock.updateHabilidade).toHaveBeenCalledWith(
        10,
        1,
        expect.objectContaining({ nome: 'Golpe Devastador' }),
        expect.anything(),
      );
    });

    it('deve exibir warning ao salvar formulário inválido', async () => {
      const { fixture, toastServiceMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      comp.form.patchValue({ nome: '' });
      comp.save();

      expect(toastServiceMock.warning).toHaveBeenCalled();
    });

    it('deve definir erroConflito como true em erro 409', async () => {
      const configApiMock = {
        listHabilidades:  vi.fn().mockReturnValue(of([golpeBrutalMock])),
        listAtributos: vi.fn().mockReturnValue(of([])),
    listClasses: vi.fn().mockReturnValue(of([{ id: 1, nome: 'Guerreiro' }, { id: 2, nome: 'Mago' }])),
        createHabilidade: vi.fn().mockReturnValue(throwError(() => ({ status: 409 }))),
        updateHabilidade: vi.fn(),
        deleteHabilidade: vi.fn(),
      };

      const result = await render(HabilidadesConfigComponent, {
        configureTestBed: semFilhosDeSignal,
        providers: [
          { provide: HabilidadeConfigService, useValue: criarHabilidadeServiceMock([golpeBrutalMock]) },
          { provide: ConfigApiService,        useValue: configApiMock },
          { provide: CurrentGameService,      useValue: criarCurrentGameServiceMock() },
          { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
          { provide: ToastService,            useValue: criarToastServiceMock() },
          MessageService,
          ConfirmationService,
        ],
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = result.fixture.componentInstance as any;
      comp.openDrawer();
      comp.form.patchValue({ nome: 'Golpe Brutal', ordemExibicao: 1 });
      comp.save();
      result.fixture.detectChanges();

      expect(comp.erroConflito()).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // 5. Exclusão
  // ----------------------------------------------------------

  describe('custo de essência', () => {
    it('vai no corpo do POST', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      comp.openDrawer();
      comp.form.patchValue({ nome: 'Rugido', custoEssencia: 4 });
      comp.save();

      expect(configApiMock.createHabilidade.mock.calls[0][1].custoEssencia).toBe(4);
    });

    it('na edição vai sempre: o que estava, e null quando apagado', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      comp.openDrawer({ ...golpeBrutalMock, custoEssencia: 3 });
      comp.save();
      expect(configApiMock.updateHabilidade.mock.calls[0][2].custoEssencia).toBe(3);

      comp.openDrawer({ ...golpeBrutalMock, custoEssencia: 3 });
      comp.form.patchValue({ custoEssencia: null });
      comp.save();
      expect(configApiMock.updateHabilidade.mock.calls[1][2].custoEssencia).toBeNull();
    });

    it('aparece no item da lista', async () => {
      const { fixture } = await renderHabilidades([{ ...golpeBrutalMock, custoEssencia: 3 }]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((fixture.componentInstance as any).linhas()[0].custo).toBe(3);
    });
  });

  describe('exclusão', () => {
    it('deve chamar service.deleteItem ao confirmar exclusão', async () => {
      const { fixture, habilidadeServiceMock, confirmationService } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      vi.spyOn(confirmationService, 'confirm').mockImplementation((pedido: Confirmation) => {
        pedido.accept?.();
        return confirmationService;
      });

      comp.confirmDelete(1);

      expect(habilidadeServiceMock.deleteItem).toHaveBeenCalledWith(1);
    });
  });

  // ----------------------------------------------------------
  // 6. truncar helper
  // ----------------------------------------------------------

  describe('truncar', () => {
    it('deve retornar texto original quando menor que o limite', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.truncar('Texto curto', 60)).toBe('Texto curto');
    });

    it('deve truncar texto longo e adicionar reticências', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const textoLongo = 'A'.repeat(70);
      const resultado = comp.truncar(textoLongo, 60);

      expect(resultado.length).toBe(63); // 60 + '...'
      expect(resultado.endsWith('...')).toBe(true);
    });

    it('deve retornar texto intacto quando exatamente no limite', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const texto60 = 'A'.repeat(60);
      expect(comp.truncar(texto60, 60)).toBe(texto60);
    });
  });

  // ----------------------------------------------------------
  // 7. filteredItems (busca)
  // ----------------------------------------------------------

  describe('filteredItems', () => {
    it('deve retornar todos os itens quando searchQuery está vazio', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.searchQuery.set('');
      fixture.detectChanges();

      expect(comp.filteredItems().length).toBe(2);
    });

    it('deve filtrar itens pelo nome', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.searchQuery.set('golpe');
      fixture.detectChanges();

      expect(comp.filteredItems().length).toBe(1);
      expect(comp.filteredItems()[0].nome).toBe('Golpe Brutal');
    });
  });

  // ----------------------------------------------------------
  // 8. O que o servidor precisa receber
  // ----------------------------------------------------------

  describe('corpo enviado', () => {
    it('apagar a descrição e o efeito envia texto vazio, não nulo (DP-3)', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer(golpeBrutalMock);
      comp.form.patchValue({ descricao: '', danoEfeito: '  ' });
      comp.save();

      expect(configApiMock.updateHabilidade).toHaveBeenCalledWith(
        10, 1, expect.objectContaining({ descricao: '', danoEfeito: '' }), expect.anything(),
      );
    });

    it('nunca envia ordem nula, que o servidor recusa na criação', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      expect(comp.form.value.ordemExibicao).toBe(3);
      comp.form.patchValue({ nome: 'Nova', ordemExibicao: null });
      comp.save();

      expect(configApiMock.createHabilidade.mock.calls[0][1].ordemExibicao).toBe(3);
    });

    it('mostra no formulário a mensagem de conflito do servidor', async () => {
      const { fixture, configApiMock } = await renderHabilidades();
      configApiMock.createHabilidade.mockReturnValue(
        throwError(() => ({ status: 409, error: { message: 'Já existe uma habilidade com o nome X' } })),
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      comp.openDrawer();
      comp.form.patchValue({ nome: 'X' });
      comp.save();

      expect(comp.mensagemConflito()).toBe('Já existe uma habilidade com o nome X');
      comp.closeDrawer();
      expect(comp.erroConflito()).toBe(false);
    });
  });

  describe('lista', () => {
    it('resume o efeito e não mostra a descrição como coluna', async () => {
      const { fixture } = await renderHabilidades();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.columns.map((c: { field: string }) => c.field)).toEqual(['nome', 'efeito', 'custo']);
      expect(comp.linhas()[0].efeito).toBe('2D6+FOR de dano físico');
    });
  });

  describe('diálogo de verdade', () => {
    async function abrir() {
      const api = criarConfigApiMock();
      const result = await render(HabilidadesConfigComponent, {
        configureTestBed: semFilhosDeSignal,
        providers: [
          { provide: HabilidadeConfigService, useValue: criarHabilidadeServiceMock() },
          { provide: ConfigApiService, useValue: api },
          { provide: CurrentGameService, useValue: criarCurrentGameServiceMock() },
          { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
          { provide: ToastService, useValue: criarToastServiceMock() },
          MessageService,
          ConfirmationService,
        ],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = result.fixture.componentInstance as any;
      comp.openDrawer();
      const atualizar = async () => {
        result.fixture.detectChanges();
        await result.fixture.whenStable();
      };
      await atualizar();
      return { ...result, comp, api, atualizar };
    }

    afterEach(() => { document.body.innerHTML = ''; });

    it('tem Salvar, Criar e abrir outro e Cancelar no rodapé', async () => {
      await abrir();
      const rotulos = [...document.querySelectorAll('.p-dialog-footer button')].map((b) => b.textContent?.trim());
      expect(rotulos).toEqual(['Cancelar', 'Criar e abrir outro', expect.stringMatching(/^Criar /)]);
    });

    it('Enter no formulário salva', async () => {
      const { comp, api } = await abrir();
      comp.form.patchValue({ nome: 'Investida' });
      // O jsdom não faz o envio implícito do Enter: pede o envio ao próprio formulário,
      // que só existe para o Enter porque há um botão de envio dentro dele
      const form = document.querySelector<HTMLFormElement>('.p-dialog form')!;
      expect(form.querySelector('button[type="submit"]')).not.toBeNull();
      form.requestSubmit();
      expect(api.createHabilidade).toHaveBeenCalledTimes(1);
    });

    it('o conflito de nome aparece escrito dentro do diálogo', async () => {
      const { comp, api, atualizar } = await abrir();
      api.createHabilidade.mockReturnValue(
        throwError(() => ({ status: 409, error: { message: 'Nome já usado' } })),
      );
      comp.form.patchValue({ nome: 'Golpe Brutal' });
      comp.save();
      await atualizar();
      expect(document.querySelector('.p-dialog')?.textContent).toContain('Nome já usado');
    });

    it('liga a ajuda da tela', async () => {
      const { container } = await abrir();
      expect(container.querySelector('app-base-config-table')?.getAttribute('ajuda'))
        .toBe('config.habilidade.tela');
    });
  });
});

describe('HabilidadesConfigComponent: tags', () => {
  const comTags = { ...golpeBrutalMock, tags: ['Fogo', 'Área'] };
  const soFogo = { ...chamaSagradaMock, tags: ['Fogo'] };
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const montar = async (lista: HabilidadeConfig[]) => {
    const r = await renderHabilidades(lista);
    return { ...r, comp: r.fixture.componentInstance as any };
  };
  const nomes = (comp: any) => comp.linhas().map((l: { nome: string }) => l.nome);

  afterEach(() => TestBed.resetTestingModule());

  it('abrir traz as tags e salvar sem mexer manda as mesmas', async () => {
    const { comp, configApiMock } = await montar([comTags]);
    comp.openDrawer(comp.linhas()[0]);
    expect(comp.form.value.tags).toEqual(['Fogo', 'Área']);
    comp.save();
    expect(configApiMock.updateHabilidade.mock.calls[0][2].tags).toEqual(['Fogo', 'Área']);
  });

  it('apagar todas manda [] e habilidade nova manda []', async () => {
    const { comp, configApiMock } = await montar([comTags]);
    comp.openDrawer(comp.linhas()[0]);
    comp.form.controls.tags.setValue([]);
    comp.save();
    expect(configApiMock.updateHabilidade.mock.calls[0][2].tags).toEqual([]);

    comp.openDrawer();
    comp.form.patchValue({ nome: 'Investida' });
    comp.save();
    expect(configApiMock.createHabilidade.mock.calls[0][1].tags).toEqual([]);
  });

  it('busca acha por tag e duas tags no filtro pedem as duas', async () => {
    const { comp } = await montar([comTags, soFogo]);
    comp.searchQuery.set('area');
    expect(nomes(comp)).toEqual(['Golpe Brutal']);
    comp.searchQuery.set('');
    comp.tagsEscolhidas.set(['Fogo']);
    expect(nomes(comp).length).toBe(2);
    comp.tagsEscolhidas.set(['Fogo', 'Área']);
    expect(nomes(comp)).toEqual(['Golpe Brutal']);
  });

  it('tag que deixou de existir não prende o filtro', async () => {
    const { comp } = await montar([comTags, soFogo]);
    comp.tagsEscolhidas.set(['Área']);
    comp.items.set([{ ...comTags, tags: ['Fogo'] }, soFogo]);
    expect(nomes(comp).length).toBe(2);
    expect(comp.tagsAtivas()).toEqual([]);
  });

  it('a coluna Tags só existe quando alguma tem tag, e é sempre a mesma lista', async () => {
    const sem = await montar([golpeBrutalMock]);
    expect(sem.comp.columns.map((c: { header: string }) => c.header)).not.toContain('Tags');
    expect(sem.comp.tagsDoJogo()).toEqual([]);
    TestBed.resetTestingModule();

    const com = await montar([comTags]);
    expect(com.comp.columns.map((c: { header: string }) => c.header)).toContain('Tags');
    expect(com.comp.columns).toBe(com.comp.columns);
    expect(com.comp.linhas()[0].tagsTexto).toBe('Fogo · Área');
  });
});

describe('HabilidadesConfigComponent: agrupar por tag', () => {
  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('passa à tabela os grupos só quando ligado e com tag no jogo', async () => {
    const r = await renderHabilidades([{ ...golpeBrutalMock, tags: ['Fogo'] }, chamaSagradaMock]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = r.fixture.componentInstance as any;
    expect(comp.grupos()).toBeNull();
    comp.agrupamento.ligar(true);
    expect(comp.grupos().map((l: { grupoTag?: string; nome?: string }) => l.grupoTag ?? l.nome)).toEqual([
      'Fogo', 'Golpe Brutal', 'Sem tag', 'Chama Sagrada',
    ]);
  });
});

describe('Montar com Badalares', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('preenche custo e texto sem perder o que foi escrito, e manda os nomes', async () => {
    const { fixture, configApiMock } = await renderHabilidades();
    const c = fixture.componentInstance;
    c.openDrawer();
    c.form.patchValue({ nome: 'Investida', descricao: 'Meu texto.' });
    c.usarMontagem({ nomes: ['Ferro'], custo: 2, texto: 'Ferro: +1' });
    c.usarMontagem({ nomes: ['Vento'], custo: 3, texto: 'Vento: empurra' });

    expect(c.form.value.descricao).toBe('Meu texto.\n\nVento: empurra');
    c.save();
    expect(configApiMock.createHabilidade).toHaveBeenCalledWith(10,
      expect.objectContaining({ badalares: ['Vento'], custoEssencia: 3 }), expect.anything());
  });

  it('habilidade reaberta: montar de novo não repete o texto', async () => {
    const { fixture } = await renderHabilidades();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = fixture.componentInstance as any;
    const vento = { id: 1, nome: 'Vento', tipo: 'FUNDAMENTAL', bonusConcedido: 'empurra' };
    c.badalares.set([vento]);
    c.openDrawer({ ...golpeBrutalMock, descricao: 'Meu texto.\n\nVento: empurra', badalares: ['Vento'] });
    c.badalares.set([vento]);
    c.usarMontagem({ nomes: ['Vento'], custo: 0, texto: 'Vento: empurra' });

    expect(c.form.value.descricao).toBe('Meu texto.\n\nVento: empurra');
  });

  it('com a parte desligada não há botão nem a chave no envio', async () => {
    const { fixture, configApiMock } = await renderHabilidades();
    const c = fixture.componentInstance;
    c.openDrawer();
    c.form.patchValue({ nome: 'Livre' });
    fixture.detectChanges();

    expect(screen.queryByText('Montar com Badalares')).toBeNull();
    c.save();
    expect(configApiMock.createHabilidade.mock.calls[0][1]).not.toHaveProperty('badalares');
  });
});

describe('HabilidadesConfigComponent: classe, nível e evolução', () => {
  afterEach(() => TestBed.resetTestingModule());

  const h = (id: number, nome: string, extra: Partial<HabilidadeConfig>) =>
    ({ ...golpeBrutalMock, id, nome, ...extra }) as HabilidadeConfig;
  const firme = h(1, 'Golpe Firme', { classeIds: [1], nivelMinimo: 1 });
  const quebra = h(2, 'Golpe Quebra-Guarda', { classeIds: [1], nivelMinimo: 8, evoluiDeId: 1 });
  const muralha = h(3, 'Muralha Viva', { classeIds: [1], nivelMinimo: 3 });
  const faisca = h(4, 'Faísca', { classeIds: [2, 9], nivelMinimo: 1 });

  async function montar() {
    const t = await renderHabilidades([firme, quebra, muralha, faisca]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = t.fixture.componentInstance as any;
    const nomes = () => c.linhas().map((l: { nome: string }) => l.nome);
    return { ...t, c, nomes };
  }

  it('o envio leva os três campos; vazios vão como [] e 0', async () => {
    const t = await montar();
    t.c.openDrawer();
    t.c.form.patchValue({ nome: 'Nova', classeIds: [1], nivelMinimo: 5, evoluiDeId: 1 });
    t.c.save();
    expect(t.configApiMock.createHabilidade.mock.calls[0][1])
      .toMatchObject({ classeIds: [1], nivelMinimo: 5, evoluiDeId: 1 });

    t.c.openDrawer(quebra);
    t.c.form.patchValue({ classeIds: [], nivelMinimo: null, evoluiDeId: null });
    t.c.save();
    expect(t.configApiMock.updateHabilidade.mock.calls[0][2])
      .toMatchObject({ classeIds: [], nivelMinimo: 0, evoluiDeId: 0 });
  });

  it('"Evolui de" não oferece ela mesma nem as que vêm depois; classe excluída continua lá', async () => {
    const t = await montar();
    t.c.openDrawer(firme);
    expect(t.c.anterioresPossiveis().map((o: HabilidadeConfig) => o.nome)).toEqual(['Muralha Viva', 'Faísca']);
    t.c.openDrawer(faisca);
    expect(t.c.opcoesDeClasse()).toContainEqual({ id: 9, nome: 'Classe excluída' });
  });

  it('colunas de classe e nível só quando alguma usa', async () => {
    const t = await montar();
    expect(t.c.columns.map((col: { header: string }) => col.header)).toContain('Classe');
    expect(t.c.linhas()[3].classeTexto).toBe('Mago e mais 1');
    TestBed.resetTestingModule();
    const semNada = await renderHabilidades();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = semNada.fixture.componentInstance as any;
    expect(c.columns.map((col: { header: string }) => col.header)).not.toContain('Classe');
  });

  it('filtra por classe, em ordem de nível, e por nível; "Limpar filtros" volta tudo', async () => {
    const t = await montar();
    t.c.filtroClasse.set(1);
    expect(t.nomes()).toEqual(['Golpe Firme', 'Muralha Viva', 'Golpe Quebra-Guarda']);
    t.c.filtroNivel.set(3);
    expect(t.nomes()).toEqual(['Golpe Firme', 'Muralha Viva']);
    t.c.limparFiltros();
    expect(t.nomes()).toHaveLength(4);
  });

  it('trazer manda só as classes marcadas e recarrega', async () => {
    const t = await montar();
    Object.assign(t.configApiMock, {
      habilidadesPadrao: vi.fn(() => of([
        { classeId: 1, classe: 'Guerreiro', total: 13, faltam: 13 },
        { classeId: 2, classe: 'Mago', total: 13, faltam: 4 },
        { classeId: 3, classe: 'Ladino', total: 13, faltam: 0 },
      ])),
      criarHabilidadesPadrao: vi.fn(() => of([firme, quebra])),
    });
    t.c.abrirProntas();
    t.fixture.detectChanges();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto()).toContain('Guerreiro · 13 para trazer');
    expect(texto()).toContain('Ladino · já tem todas');

    t.c.marcarTodas(true);
    expect(t.c.rotuloDeTrazer()).toBe('Trazer 17 habilidades');
    t.c.marcar(1, false);
    const antes = t.habilidadeServiceMock.loadItems.mock.calls.length;
    t.c.trazer();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((t.configApiMock as any).criarHabilidadesPadrao).toHaveBeenCalledWith(10, [2]);
    expect(t.toastServiceMock.success).toHaveBeenCalledWith('2 habilidades trazidas', 'Sucesso');
    expect(t.habilidadeServiceMock.loadItems.mock.calls.length).toBeGreaterThan(antes);
  });
});

describe('só o formulário, chamado de dentro da classe', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function montar() {
    registrarInputs(HabilidadesConfigComponent, ['novaNaClasse']);
    registrarOutputs(HabilidadesConfigComponent, ['concluiu']);
    const service = criarHabilidadeServiceMock([golpeBrutalMock]);
    const api = criarConfigApiMock([golpeBrutalMock]);
    const concluiu = vi.fn();
    const result = await render(HabilidadesConfigComponent, {
      configureTestBed: semFilhosDeSignal,
      detectChangesOnRender: false,
      providers: [
        { provide: HabilidadeConfigService, useValue: service },
        { provide: ConfigApiService, useValue: api },
        { provide: CurrentGameService, useValue: criarCurrentGameServiceMock(true) },
        { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
        { provide: ToastService, useValue: criarToastServiceMock() },
        MessageService,
        ConfirmationService,
      ],
    });
    setInput(result.fixture.componentInstance, 'novaNaClasse', { classeId: 3, nivel: 7 });
    result.fixture.componentInstance.concluiu.subscribe(concluiu);
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { ...result, c: result.fixture.componentInstance as any, concluiu };
  }

  it('abre o diálogo com a classe e o nível preenchidos, sem a lista', async () => {
    const t = await montar();

    expect(t.c.drawerVisible()).toBe(true);
    expect(t.c.editMode()).toBe(false);
    expect(t.c.form.value).toMatchObject({ classeIds: [3], nivelMinimo: 7, ordemExibicao: 2 });
    expect(t.container.querySelector('app-base-config-table')).toBeNull();
  });

  it('fechar avisa quem chamou', async () => {
    const t = await montar();
    t.c.closeDrawer();

    expect(t.concluiu).toHaveBeenCalledTimes(1);
  });
});
