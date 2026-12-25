/**
 * NpcVisibilidadeComponent — Spec
 *
 * NOTA JIT (Armadilha 1): input.required() em ngOnInit() dispara NG0950 em JIT
 * porque Zone.js executa ngOnInit antes dos inputs serem atribuidos.
 * Solucao: detectChangesOnRender: false + setSignalInput() antes de detectChanges().
 *
 * Foco dos testes:
 * - Renderizacao do toggle e multiselect
 * - Botao salvar desabilitado sem alteracoes
 * - Botao salvar habilitado apos alterar toggle
 * - houveAlteracao computed retorna true/false corretamente
 * - Calls HTTP ao salvar via FichaVisibilidadeApiService mockado
 */
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';

import { NpcVisibilidadeComponent } from './npc-visibilidade.component';
import { FichaVisibilidadeApiService } from '@core/services/api/ficha-visibilidade.api.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { JogadorAcessoItem, FichaVisibilidadeResponse } from '@core/models/ficha.model';
import { Participante } from '@core/models/participante.model';
import { AjudaComponent } from '@shared/ajuda';

// Em JIT, input.required() de componente filho não recebe o atributo (NG0950).
@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaStub {}

// ============================================================
// Helper JIT (Armadilha 1)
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

const jogadorAcesso1: JogadorAcessoItem = {
  jogadorId: 10,
  jogadorNome: 'Alice',
  nomePersonagem: 'Elara',
};

const jogadorAcesso2: JogadorAcessoItem = {
  jogadorId: 20,
  jogadorNome: 'Bob',
  nomePersonagem: 'Thorin',
};

const participante1: Participante = {
  id: 1,
  jogoId: 5,
  usuarioId: 10,
  nomeUsuario: 'Alice',
  role: 'JOGADOR',
  status: 'APROVADO',
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

const participante2: Participante = {
  ...participante1,
  id: 2,
  usuarioId: 20,
  nomeUsuario: 'Bob',
};

const visibilidadeResposta: FichaVisibilidadeResponse = {
  fichaId: 3,
  visivelGlobalmente: false,
  jogadoresComAcesso: [jogadorAcesso1],
};

// ============================================================
// Mock factories
// ============================================================

function criarVisibilidadeApiMock(overrides: Record<string, unknown> = {}) {
  return {
    listarVisibilidade: vi.fn().mockReturnValue(of(visibilidadeResposta)),
    atualizarVisibilidade: vi.fn().mockReturnValue(of(visibilidadeResposta)),
    revogarAcesso: vi.fn().mockReturnValue(of(undefined)),
    atualizarGlobal: vi.fn().mockReturnValue(of({ id: 3, isNpc: true, visivelGlobalmente: true })),
    ...overrides,
  };
}

function criarJogosApiMock(participantes: Participante[] = [participante1, participante2]) {
  return {
    listParticipantes: vi.fn().mockReturnValue(of(participantes)),
  };
}

// ============================================================
// Helper de render (JIT-safe)
// ============================================================

type RenderOptions = {
  fichaId?: number;
  jogoId?: number;
  visivelGlobalmente?: boolean;
  jogadoresComAcesso?: JogadorAcessoItem[];
  visibilidadeApiOverride?: Record<string, unknown>;
  participantes?: Participante[];
};

async function renderComponent(opts: RenderOptions = {}) {
  const {
    fichaId = 3,
    jogoId = 5,
    visivelGlobalmente = false,
    jogadoresComAcesso = [],
    visibilidadeApiOverride = {},
    participantes = [participante1, participante2],
  } = opts;

  const visibilidadeApi = criarVisibilidadeApiMock({
    listarVisibilidade: vi.fn().mockReturnValue(
      of({ fichaId, visivelGlobalmente, jogadoresComAcesso }),
    ),
    ...visibilidadeApiOverride,
  });
  const jogosApi = criarJogosApiMock(participantes);

  const result = await render(NpcVisibilidadeComponent, {
    schemas: [NO_ERRORS_SCHEMA],
    detectChangesOnRender: false,
    configureTestBed: (tb) => {
      tb.overrideComponent(NpcVisibilidadeComponent, {
        remove: { imports: [AjudaComponent] },
        add: { imports: [AjudaStub] },
      });
    },
    providers: [
      provideRouter([]),
      MessageService,
      { provide: FichaVisibilidadeApiService, useValue: visibilidadeApi },
      { provide: JogosApiService,             useValue: jogosApi },
    ],
  });

  const component = result.fixture.componentInstance;

  // Atribuir inputs ANTES de detectChanges (fix JIT NG0950)
  setSignalInput(component, 'fichaId',             fichaId);
  setSignalInput(component, 'jogoId',              jogoId);
  setSignalInput(component, 'visivelGlobalmente',  visivelGlobalmente);
  setSignalInput(component, 'jogadoresComAcesso',  jogadoresComAcesso);

  result.fixture.detectChanges();
  await result.fixture.whenStable();

  return { ...result, component, visibilidadeApi, jogosApi };
}

// ============================================================
// Testes
// ============================================================

describe('NpcVisibilidadeComponent', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // Renderizacao inicial
  // ----------------------------------------------------------

  describe('dentro do diálogo', () => {
    it('sem o botão próprio: quem salva é o rodapé, por podeSalvar() e salvar()', async () => {
      const r = await renderComponent();
      const no = (r.component as any)['comBotao'][SIGNAL_SYM];
      no.applyValueToInputSignal(no, false);
      r.fixture.detectChanges();
      expect(screen.queryByRole('button', { name: /Salvar visibilidade/i })).toBeNull();
      expect(r.component.podeSalvar()).toBe(false);
      r.component['onToggleGlobal'](true);
      expect(r.component.podeSalvar()).toBe(true);
    });
  });

  describe('renderizacao inicial', () => {
    it('exibe o titulo "Visibilidade para Jogadores"', async () => {
      await renderComponent();
      expect(screen.getByText('Visibilidade para Jogadores')).toBeTruthy();
    });

    it('oferece ajuda no título', async () => {
      const { fixture } = await renderComponent();
      expect(fixture.nativeElement.querySelector('app-ajuda[chave="ficha.visibilidade"]')).not.toBeNull();
    });

    it('exibe o toggle de visibilidade global', async () => {
      const { fixture } = await renderComponent();
      const toggle = fixture.nativeElement.querySelector('p-toggleswitch');
      expect(toggle).not.toBeNull();
    });

    it('exibe o botao "Salvar visibilidade"', async () => {
      await renderComponent();
      expect(screen.getByRole('button', { name: /Salvar visibilidade/i })).toBeTruthy();
    });

    it('carrega participantes aprovados do jogo ao inicializar', async () => {
      const { jogosApi } = await renderComponent({ jogoId: 5 });
      expect(jogosApi.listParticipantes).toHaveBeenCalledWith(5, 'APROVADO');
    });
  });

  // ----------------------------------------------------------
  // Toggle visibilidade global
  // ----------------------------------------------------------

  describe('visibilidade global: só faz o NPC aparecer na lista', () => {
    type Comp = {
      jogadoresSelecionados: () => number[];
      onToggleGlobal: (v: boolean) => void;
      salvar: () => void;
    };

    for (const global of [false, true]) {
      it(`mostra a escolha de quem vê os números com o global ${global ? 'ligado' : 'desligado'}`, async () => {
        const { fixture } = await renderComponent({ visivelGlobalmente: global });

        expect(fixture.nativeElement.querySelector('p-multiselect')).not.toBeNull();
        expect(screen.getByText('Quem pode ver os números')).toBeTruthy();
        expect(screen.getByText('Aparece na lista de todos os jogadores')).toBeTruthy();
        expect(screen.queryByText(/podem ver os stats/i)).toBeNull();
      });
    }

    it('ligar e salvar não mexe na lista de quem vê os números', async () => {
      const { component, visibilidadeApi } = await renderComponent({ jogadoresComAcesso: [jogadorAcesso1] });
      const comp = component as unknown as Comp;

      comp.onToggleGlobal(true);
      expect(comp.jogadoresSelecionados()).toEqual([10]);
      comp.salvar();

      expect(visibilidadeApi.atualizarGlobal).toHaveBeenCalledWith(3, true);
      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();
    });

    it('não reenvia a lista só porque alguém com acesso saiu do jogo', async () => {
      const saiu: JogadorAcessoItem = { jogadorId: 99, jogadorNome: 'Caio', nomePersonagem: '' };
      const { component, visibilidadeApi } = await renderComponent({ jogadoresComAcesso: [saiu] });
      const comp = component as unknown as Comp;

      comp.onToggleGlobal(true);
      comp.salvar();

      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // houveAlteracao computed
  // ----------------------------------------------------------

  describe('houveAlteracao computed', () => {
    it('retorna false quando nenhuma alteracao foi feita', async () => {
      const { component } = await renderComponent({
        visivelGlobalmente: false,
        jogadoresComAcesso: [],
      });

      const comp = component as unknown as { houveAlteracao: () => boolean };
      expect(comp.houveAlteracao()).toBe(false);
    });

    it('retorna true ao alterar visivelGlobalmenteLocal', async () => {
      const { component } = await renderComponent({
        visivelGlobalmente: false,
        jogadoresComAcesso: [],
      });

      const comp = component as unknown as {
        houveAlteracao: () => boolean;
        visivelGlobalmenteLocal: { set: (v: boolean) => void };
      };

      comp.visivelGlobalmenteLocal.set(true);
      expect(comp.houveAlteracao()).toBe(true);
    });

    it('retorna true ao adicionar jogadores selecionados', async () => {
      const { component } = await renderComponent({
        visivelGlobalmente: false,
        jogadoresComAcesso: [],
      });

      const comp = component as unknown as {
        houveAlteracao: () => boolean;
        jogadoresSelecionados: { set: (v: number[]) => void };
      };

      comp.jogadoresSelecionados.set([10]);
      expect(comp.houveAlteracao()).toBe(true);
    });

    it('retorna false se visivelGlobalmenteLocal voltar ao original', async () => {
      const { component } = await renderComponent({
        visivelGlobalmente: true,
        jogadoresComAcesso: [],
      });

      const comp = component as unknown as {
        houveAlteracao: () => boolean;
        visivelGlobalmenteLocal: { set: (v: boolean) => void };
      };

      // Muda e volta ao original
      comp.visivelGlobalmenteLocal.set(false);
      comp.visivelGlobalmenteLocal.set(true);
      expect(comp.houveAlteracao()).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // Lista de jogadores com acesso
  // ----------------------------------------------------------

  describe('lista de jogadores com acesso', () => {
    it('exibe nome do jogador quando jogadoresComAcesso nao e vazio', async () => {
      const { fixture } = await renderComponent({
        visivelGlobalmente: false,
        jogadoresComAcesso: [jogadorAcesso1],
      });
      // "Alice" pode aparecer em multiplos lugares (badge e multiselect), verificamos presenca
      const textos = fixture.nativeElement.textContent as string;
      expect(textos).toContain('Alice');
    });

    it('exibe nome do personagem quando disponivel', async () => {
      await renderComponent({
        visivelGlobalmente: false,
        jogadoresComAcesso: [jogadorAcesso1],
      });
      expect(screen.getByText(/Elara/i)).toBeTruthy();
    });

    it('exibe dois jogadores quando dois tem acesso', async () => {
      await renderComponent({
        visivelGlobalmente: false,
        jogadoresComAcesso: [jogadorAcesso1, jogadorAcesso2],
      });
      expect(screen.getByText('Alice')).toBeTruthy();
      expect(screen.getByText('Bob')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // Salvar visibilidade
  // ----------------------------------------------------------

  describe('salvar visibilidade', () => {
    it('chama atualizarGlobal quando toggle global muda e usuario salva', async () => {
      const { component, visibilidadeApi } = await renderComponent({ visivelGlobalmente: false });

      const comp = component as unknown as {
        visivelGlobalmenteLocal: { set: (v: boolean) => void };
        salvar: () => void;
      };

      comp.visivelGlobalmenteLocal.set(true);
      comp.salvar();

      expect(visibilidadeApi.atualizarGlobal).toHaveBeenCalledWith(3, true);
    });

    it('emite visibilidadeAtualizada apos salvar com sucesso', async () => {
      const { component, fixture } = await renderComponent({ visivelGlobalmente: false });

      const emitidos: unknown[] = [];
      component.visibilidadeAtualizada.subscribe((v: unknown) => emitidos.push(v));

      const comp = component as unknown as {
        visivelGlobalmenteLocal: { set: (v: boolean) => void };
        salvar: () => void;
      };

      comp.visivelGlobalmenteLocal.set(true);
      comp.salvar();

      await fixture.whenStable();
      expect(emitidos.length).toBeGreaterThan(0);
    });

    it('nao chama API quando nao houve alteracoes', async () => {
      const { component, visibilidadeApi } = await renderComponent({ visivelGlobalmente: false });

      const comp = component as unknown as { salvar: () => void };
      comp.salvar();

      expect(visibilidadeApi.atualizarGlobal).not.toHaveBeenCalled();
      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();
    });

    it('reseta salvando=false quando atualizarGlobal falha', async () => {
      const { component, fixture } = await renderComponent({
        visivelGlobalmente: false,
        visibilidadeApiOverride: {
          atualizarGlobal: vi.fn().mockReturnValue(throwError(() => new Error('HTTP 500'))),
        },
      });

      const comp = component as unknown as {
        visivelGlobalmenteLocal: { set: (v: boolean) => void };
        salvando: () => boolean;
        salvar: () => void;
      };

      comp.visivelGlobalmenteLocal.set(true);
      comp.salvar();

      await fixture.whenStable();
      fixture.detectChanges();

      expect(comp.salvando()).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // Falha ao carregar participantes
  // ----------------------------------------------------------

  describe('falha ao carregar participantes', () => {
    it('renderiza sem erros quando listParticipantes retorna lista vazia', async () => {
      const { fixture } = await renderComponent({ participantes: [] });
      // Multiselect ainda deve estar presente (sem participantes mas funcional)
      expect(fixture.nativeElement.querySelector('p-multiselect')).not.toBeNull();
    });
  });

  // ----------------------------------------------------------
  // Acessos atuais e envio
  // ----------------------------------------------------------

  describe('salvar só com a lista de acessos carregada', () => {
    type Comp = {
      jogadoresSelecionados: { (): number[]; set: (v: number[]) => void };
      visivelGlobalmenteLocal: { set: (v: boolean) => void };
      houveAlteracao: () => boolean;
      salvar: () => void;
    };
    const resposta = (ids: JogadorAcessoItem[], fichaId = 3): FichaVisibilidadeResponse =>
      ({ fichaId, visivelGlobalmente: false, jogadoresComAcesso: ids });
    const botaoSalvar = () =>
      screen.getByRole('button', { name: /Salvar visibilidade/i }) as HTMLButtonElement;

    it('antes de a lista chegar, salvar fica desabilitado com o motivo e nada é gravado', async () => {
      const lista = new Subject<FichaVisibilidadeResponse>();
      const { component, fixture, visibilidadeApi } = await renderComponent({
        visibilidadeApiOverride: { listarVisibilidade: vi.fn().mockReturnValue(lista) },
      });
      const comp = component as unknown as Comp;

      comp.jogadoresSelecionados.set([20]);
      comp.salvar();
      fixture.detectChanges();

      expect(botaoSalvar().disabled).toBe(true);
      expect(screen.getByText(/Carregando quem já tem acesso/i)).toBeTruthy();
      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();
      expect(visibilidadeApi.atualizarGlobal).not.toHaveBeenCalled();

      lista.next(resposta([jogadorAcesso1]));
      lista.complete();
      fixture.detectChanges();

      expect(comp.jogadoresSelecionados()).toEqual([10]);
      expect(screen.queryByText(/Carregando quem já tem acesso/i)).toBeNull();
    });

    it('se a lista falhar, oferece tentar de novo e não grava nada', async () => {
      const listar = vi.fn()
        .mockReturnValueOnce(throwError(() => new Error('rede')))
        .mockReturnValue(of(resposta([jogadorAcesso1])));
      const { component, fixture, visibilidadeApi } = await renderComponent({
        visibilidadeApiOverride: { listarVisibilidade: listar },
      });
      const comp = component as unknown as Comp;

      comp.visivelGlobalmenteLocal.set(true);
      comp.salvar();
      fixture.detectChanges();

      expect(botaoSalvar().disabled).toBe(true);
      expect(screen.getByText(/Não foi possível carregar quem tem acesso/i)).toBeTruthy();
      expect(visibilidadeApi.atualizarGlobal).not.toHaveBeenCalled();
      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();

      screen.getByRole('button', { name: /Tentar novamente/i }).click();
      fixture.detectChanges();

      expect(listar).toHaveBeenCalledTimes(2);
      expect(comp.jogadoresSelecionados()).toEqual([10]);
    });

    it('sem a lista de participantes também não grava', async () => {
      const { component, fixture, jogosApi, visibilidadeApi } = await renderComponent();
      jogosApi.listParticipantes.mockReturnValue(throwError(() => new Error('rede')));
      setSignalInput(component, 'jogoId', 6);
      fixture.detectChanges();
      const comp = component as unknown as Comp;

      comp.jogadoresSelecionados.set([20]);
      comp.salvar();

      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();
    });

    it('ao mudar o NPC, descarta a escolha e a resposta atrasada do anterior', async () => {
      const antigo = new Subject<FichaVisibilidadeResponse>();
      const novo = new Subject<FichaVisibilidadeResponse>();
      const listar = vi.fn((id: number) => (id === 3 ? antigo : novo));
      const { component, fixture, visibilidadeApi } = await renderComponent({
        visibilidadeApiOverride: { listarVisibilidade: listar },
      });
      const comp = component as unknown as Comp;

      setSignalInput(component, 'fichaId', 4);
      fixture.detectChanges();
      antigo.next(resposta([jogadorAcesso1]));
      comp.jogadoresSelecionados.set([20]);
      comp.salvar();

      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();

      novo.next(resposta([jogadorAcesso2], 4));
      novo.complete();
      fixture.detectChanges();

      expect(comp.jogadoresSelecionados()).toEqual([20]);
      expect(comp.houveAlteracao()).toBe(false);
    });

    it('se o NPC mudar durante o salvamento, não envia a lista', async () => {
      const global = new Subject<unknown>();
      const { component, fixture, visibilidadeApi } = await renderComponent({
        jogadoresComAcesso: [jogadorAcesso1],
        visibilidadeApiOverride: { atualizarGlobal: vi.fn().mockReturnValue(global) },
      });
      const comp = component as unknown as Comp;
      const emitidos: unknown[] = [];
      component.visibilidadeAtualizada.subscribe((v: unknown) => emitidos.push(v));

      comp.visivelGlobalmenteLocal.set(true);
      comp.jogadoresSelecionados.set([]);
      comp.salvar();
      setSignalInput(component, 'fichaId', 4);
      fixture.detectChanges();
      global.next({});

      expect(visibilidadeApi.atualizarVisibilidade).not.toHaveBeenCalled();
      expect(emitidos).toEqual([]);
    });
  });

  describe('envio dos acessos (J03)', () => {
    type Comp = { jogadoresSelecionados: { set: (v: number[]) => void }; salvar: () => void };

    it('manda a lista inteira num pedido só', async () => {
      const { component, visibilidadeApi } = await renderComponent({ jogadoresComAcesso: [jogadorAcesso1] });
      const comp = component as unknown as Comp;

      comp.jogadoresSelecionados.set([20]);
      comp.salvar();

      expect(visibilidadeApi.atualizarVisibilidade).toHaveBeenCalledTimes(1);
      expect(visibilidadeApi.atualizarVisibilidade).toHaveBeenCalledWith(3, {
        jogadoresIds: [20],
        substituir: true,
      });
      expect(visibilidadeApi.revogarAcesso).not.toHaveBeenCalled();
    });

    it('não manda quem deixou de participar do jogo', async () => {
      const saiu: JogadorAcessoItem = { jogadorId: 99, jogadorNome: 'Caio', nomePersonagem: '' };
      const { component, visibilidadeApi } = await renderComponent({ jogadoresComAcesso: [saiu] });
      const comp = component as unknown as Comp;

      comp.jogadoresSelecionados.set([99, 10]);
      comp.salvar();

      expect(visibilidadeApi.atualizarVisibilidade).toHaveBeenCalledWith(3, {
        jogadoresIds: [10],
        substituir: true,
      });
    });
  });

  describe('jogo sem jogadores aprovados', () => {
    it('explica o que falta e leva à tela do jogo', async () => {
      const { fixture } = await renderComponent({ participantes: [] });

      expect(screen.getByText(/Nenhum jogador aprovado neste jogo/i)).toBeTruthy();
      const link = fixture.nativeElement.querySelector('a[href="/mestre/jogos/5"]');
      expect(link).not.toBeNull();
    });
  });

  describe('jogador sem ficha no jogo', () => {
    it('diz que ainda não tem ficha, em vez de deixar o nome vazio', async () => {
      await renderComponent({
        jogadoresComAcesso: [{ jogadorId: 10, jogadorNome: 'Alice', nomePersonagem: null }],
      });

      expect(screen.getByText(/\(sem ficha neste jogo\)/)).toBeTruthy();
    });
  });

  describe('durante o salvamento', () => {
    it('trava o global e a escolha de jogadores até a resposta', async () => {
      const global = new Subject<unknown>();
      const { component, fixture } = await renderComponent({
        visibilidadeApiOverride: { atualizarGlobal: vi.fn().mockReturnValue(global) },
      });
      const comp = component as unknown as { onToggleGlobal: (v: boolean) => void; salvar: () => void };
      const travados = () => [
        fixture.nativeElement.querySelector('#visivel-global').disabled,
        fixture.nativeElement.querySelector('p-multiselect').classList.contains('p-disabled'),
      ];

      comp.onToggleGlobal(true);
      fixture.detectChanges();
      expect(travados()).toEqual([false, false]);

      comp.salvar();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(travados()).toEqual([true, true]);

      global.next({});
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(travados()).toEqual([false, false]);
    });
  });
});
