import { gravarRascunho } from '@core/services/rascunho-criacao';
import { AuthService } from '@services/auth.service';
import { NgTemplateOutlet } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Location } from '@angular/common';
import { SpyLocation } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { signal } from '@angular/core';
import { PartesJogoService, type Parte } from '@core/services/regras/partes-jogo.service';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { FichaWizardComponent } from './ficha-wizard.component';
import { itemDoKit, kitDeGuerreiro, SEM_KIT } from './kit-inicial.testing';
import { normalizarAparencia } from '@core/calculo/aparencia';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { ConfigStore, RegrasDoJogo } from '@core/stores/config.store';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { RecargaDeConta } from '@core/services/dono-da-aba';
import { FichaItemService } from '@core/services/api/ficha-item.service';

const item = (id: number, nome: string, extra: Record<string, unknown> = {}) => ({
  id,
  nome,
  ordemExibicao: id,
  ...extra,
});

const regrasPadrao = {
  racas: [
    item(1, 'Humano', { classesPermitidas: [], bonusAtributos: [] }),
    item(2, 'Elfo', { classesPermitidas: [{ classeId: 2 }], bonusAtributos: [] }),
  ],
  classes: [item(1, 'Guerreiro'), item(2, 'Mago')],
  generos: [item(1, 'Feminino')],
  indoles: [item(1, 'Bom')],
  presencas: [item(1, 'Boa')],
  niveis: [
    { id: 1, nivel: 1, limitadorAtributo: 10, pontosAtributo: 10, pontosAptidao: 6 },
    { id: 2, nivel: 20, limitadorAtributo: 50 },
  ],
  atributos: [
    item(5, 'Vigor', { abreviacao: 'VIG', formulaImpeto: 'total' }),
    item(6, 'Sabedoria', { abreviacao: 'SAB', formulaImpeto: 'total' }),
  ],
  aptidoes: [item(9, 'Atletismo', { tipoAptidaoNome: 'Físicas' })],
  bonus: [],
  membrosCorpo: [],
  atributoVidaId: 5,
  atributoEssenciaId: 6,
};

const fichaBase = {
  id: 7,
  jogoId: 10,
  nome: 'Aria',
  racaId: 1,
  classeId: 1,
  generoId: 1,
  indoleId: 1,
  presencaId: 1,
  nivel: 1,
  isNpc: false,
  descricao: null,
  status: 'RASCUNHO',
};

const atributo = (id: number, configId: number, base: number, nivel = 0) => ({
  id,
  atributoConfigId: configId,
  atributoNome: configId === 5 ? 'Vigor' : 'Sabedoria',
  atributoAbreviacao: configId === 5 ? 'VIG' : 'SAB',
  base,
  nivel,
  outros: -1,
});

const retrato = {
  fichaId: 7,
  nivel: 1,
  xp: 0,
  atributos: [
    { fichaAtributoId: 51, atributoConfigId: 5, nome: 'Vigor', abreviacao: 'VIG', base: 3, nivel: 0, outros: -1, total: 2, impeto: 2 },
    { fichaAtributoId: 61, atributoConfigId: 6, nome: 'Sabedoria', abreviacao: 'SAB', base: 0, nivel: 0, outros: -1, total: -1, impeto: -1 },
  ],
  bonus: [],
  vida: { vt: 0, outros: 0, vidaTotal: 10, membros: [] },
  essencia: { vantagens: 0, outros: 0, total: 0 },
  ameaca: { itens: 0, titulos: 0, renascimentos: 0, outros: 0, total: 1 },
};

const aparenciaCompleta = {
  altura: 170,
  idade: 20,
  peso: null,
  olhos: 'castanhos',
  cabelo: 'preto',
  pele: null,
  origem: null,
  foraDaRacaLiberado: false,
  foraDaRaca: [],
};
const semAparencia = { ...aparenciaCompleta, altura: null, idade: null, olhos: null, cabelo: null };

interface Opcoes {
  redistribui?: boolean;
  id?: string;
  celular?: boolean;
  npc?: boolean;
  mestre?: boolean;
  query?: Record<string, string>;
  ficha?: Record<string, unknown>;
  regras?: Record<string, unknown>;
  api?: Record<string, unknown>;
  conta?: number;
  /** Partes que o Mestre desligou */
  desligadas?: Parte[];
  /** Partes de verdade, com o canal na mão do teste */
  canal?: Subject<unknown>;
}

function montar(o: Opcoes = {}) {
  const navegar = vi.fn();
  // Finalizar pergunta antes: nos testes que não são sobre a pergunta, a pessoa confirma
  const confirmacao = {
    confirm: vi.fn((c: Confirmation) => {
      if (c.key !== 'finalizar') return;
      // O convite do retrato usa a mesma janela: aqui a pessoa deixa para depois
      if (c.acceptLabel === 'Finalizar') c.accept?.();
      else c.reject?.();
    }),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const ficha = { ...fichaBase, ...o.ficha };
  const desligadas = signal<Parte[]>(o.desligadas ?? []);
  const partes = {
    ligada: (p: Parte) => !desligadas().includes(p),
    reler: vi.fn(),
    carregar: vi.fn(() => of(undefined)),
    redistribui: () => o.redistribui ?? true,
  };
  const api = {
    getAparencia: vi.fn(() => of(aparenciaCompleta)),
    salvarAparencia: vi.fn((_id: number, dto: object) => of({ ...dto, foraDaRaca: [] })),
    getFicha: vi.fn(() => of(ficha)),
    createFicha: vi.fn(() => of(ficha)),
    updateFicha: vi.fn(() => of(ficha)),
    getAtributos: vi.fn(() => of([atributo(51, 5, 3), atributo(61, 6, 0)])),
    getAptidoes: vi.fn(() =>
      of([{ id: 91, aptidaoConfigId: 9, aptidaoNome: 'Atletismo', base: 2, sorte: 0, classe: 1 }]),
    ),
    getFichaResumo: vi.fn(() =>
      of({ nivel: ficha.nivel, pontosAtributoDisponiveis: 7, pontosAptidaoDisponiveis: 1, pontosVantagemDisponiveis: 4 }),
    ),
    previewFicha: vi.fn(() => of(retrato)),
    listVantagens: vi.fn(() => of([])),
    atualizarAtributos: vi.fn(() => of([])),
    atualizarAptidoes: vi.fn(() => of([])),
    completar: vi.fn(() => of(ficha)),
    getKitInicial: vi.fn(() => of(SEM_KIT)),
    salvarKitInicial: vi.fn(() => of(SEM_KIT)),
    listarInventario: vi.fn(() => of({ carga: null })),
    ...o.api,
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { navigate: navegar } },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            data: o.npc ? { npc: true } : {},
            paramMap: convertToParamMap(o.id ? { id: o.id } : {}),
            queryParamMap: convertToParamMap(o.query ?? {}),
          },
        },
      },
      { provide: FichasApiService, useValue: api },
      { provide: FichaItemService, useValue: api },
      { provide: Location, useClass: SpyLocation },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), recarregar: () => of(undefined) } },
      {
        provide: CurrentGameService,
        useValue: { currentGame: () => ({ id: 10, nome: 'Klayrah' }), currentGameId: () => 10, hasCurrentGame: () => true },
      },
      { provide: ContextService, useValue: { ehMestreAtivo: () => !!o.mestre } },
      { provide: ToastService, useValue: toast },
      { provide: ConfirmationService, useValue: confirmacao },
      ...(o.canal
        ? [
            provideHttpClient(),
            provideHttpClientTesting(),
            { provide: TempoRealService, useValue: { versoesDasRegras: () => o.canal } },
          ]
        : [{ provide: PartesJogoService, useValue: partes }]),
      { provide: AuthService, useValue: { currentUser: () => ({ id: o.conta ?? 1 }) } },
      { provide: TelaCelular, useValue: { celular: () => !!o.celular, deitado: () => false } },
    ],
  });
  const store = TestBed.inject(ConfigStore) as unknown as {
    iniciarRegras(id: number): void;
    aplicarRegras(r: Partial<RegrasDoJogo>, erro: string | null): void;
  };
  store.iniciarRegras(10);
  store.aplicarRegras({ ...regrasPadrao, ...o.regras } as unknown as Partial<RegrasDoJogo>, null);
  // De onde a pessoa veio, para o "voltar" do primeiro passo ter para onde ir
  const historico = TestBed.inject(Location) as SpyLocation;
  historico.go('/jogador/fichas');
  historico.go('/jogador/fichas/criar');
  const c = TestBed.runInInjectionContext(() => new FichaWizardComponent());
  c.ngOnInit();
  TestBed.tick();
  return { c, api, navegar, toast, confirmacao, historico, partes, desligadas };
}

const preenchido = {
  nome: 'Aria',
  racaId: 1,
  classeId: 1,
  generoId: 1,
  indoleId: 1,
  presencaId: 1,
  isNpc: false,
  descricao: null,
};

describe('Casca da criação de personagem', () => {
  beforeEach(() => sessionStorage.clear());

  describe('o que não foi gravado sobrevive a sessão caída e recarga (QA-FE-27)', () => {
    const RECUPEROU = 'Recuperamos o que você tinha preenchido';
    const remontar = (o: Opcoes = {}) => {
      TestBed.resetTestingModule();
      return montar(o);
    };
    const digitar = (c: FichaWizardComponent) => {
      c.formPasso1.update((f) => ({ ...f, nome: 'Aria', racaId: 1 }));
      TestBed.tick();
    };

    it('passo 1 antes de criar: volta preenchido, com aviso', () => {
      digitar(montar().c);

      const { c, toast } = remontar();

      expect(c.formPasso1()).toMatchObject({ nome: 'Aria', racaId: 1 });
      expect(toast.info).toHaveBeenCalledWith(RECUPEROU);
    });

    it('sem nada digitado não guarda nem avisa', () => {
      montar();
      const { toast } = remontar();
      expect(toast.info).not.toHaveBeenCalled();
    });

    it('outra conta não recebe o que a anterior digitou, e ele é apagado', () => {
      digitar(montar().c);

      expect(remontar({ conta: 2 }).c.formPasso1().nome).toBe('');
      expect(remontar().c.formPasso1().nome).toBe('');
    });

    it('gravar apaga', () => {
      const { c } = montar();
      c.formPasso1.set({ ...preenchido });
      TestBed.tick();
      c.avancar();

      expect(remontar().toast.info).not.toHaveBeenCalled();
    });

    it('criar a ficha não deixa para trás o guardado do personagem sem ficha', () => {
      const { c } = montar();
      digitar(c);
      c.formPasso1.set({ ...preenchido });
      c.avancar();
      TestBed.tick();

      expect(remontar().c.formPasso1().nome).toBe('');
    });

    it('criar com descrição e a gravação dela falhar não perde o texto', () => {
      const updateFicha = vi.fn(() => throwError(() => ({ status: 500 })));
      const { c } = montar({ api: { updateFicha } });
      c.formPasso1.set({ ...preenchido, descricao: 'Uma história' });
      TestBed.tick();
      c.avancar();
      TestBed.tick();
      expect(updateFicha).toHaveBeenCalled();

      const depois = remontar({ id: '7', ficha: { descricao: null } });

      expect(depois.c.formPasso1().descricao).toBe('Uma história');
    });

    it('sair sem salvar apaga', () => {
      const { c } = montar();
      digitar(c);
      c.responder(true);

      expect(remontar().c.formPasso1().nome).toBe('');
    });

    const atributos = (base6: number, base5 = 3) => ({
      getAtributos: vi.fn(() => of([atributo(51, 5, base5), atributo(61, 6, base6)])),
    });
    const marcarPrimeiro = (c: FichaWizardComponent, base: number) => {
      c.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base } : a)));
      TestBed.tick();
    };
    const avisouMudanca = (toast: { info: ReturnType<typeof vi.fn> }) =>
      toast.info.mock.calls.some(([texto]) => String(texto).includes('mudou no servidor'));

    it('passo 1: repõe só o que a pessoa mudou; o resto é o do servidor', () => {
      const antes = montar({ id: '7' }).c;
      antes.formPasso1.update((f) => ({ ...f, nome: 'Aria Nova' }));
      TestBed.tick();
      const { c, toast } = remontar({ id: '7', ficha: { presencaId: 2, descricao: 'Do Mestre' } });

      expect(c.formPasso1()).toMatchObject({ nome: 'Aria Nova', presencaId: 2, descricao: 'Do Mestre' });
      expect(avisouMudanca(toast)).toBe(false);
    });

    it('passo 1: no mesmo campo vale o servidor, e o aviso diz', () => {
      const { c } = montar({ id: '7' });
      c.formPasso1.update((f) => ({ ...f, nome: 'Minha' }));
      TestBed.tick();

      const depois = remontar({ id: '7', ficha: { nome: 'Do Mestre' } });

      expect(depois.c.formPasso1().nome).toBe('Do Mestre');
      expect(avisouMudanca(depois.toast)).toBe(true);
    });

    it('pontos: o que o servidor mudou em outro atributo não é desfeito', () => {
      marcarPrimeiro(montar({ id: '7', query: { passo: '2' }, api: atributos(0) }).c, 6);

      const { c, toast } = remontar({ id: '7', api: atributos(4) });

      expect(c.atributos.itens().map((a) => a.base)).toEqual([6, 4]);
      expect(avisouMudanca(toast)).toBe(false);
    });

    it('pontos: no mesmo atributo vale o servidor, e o aviso diz', () => {
      marcarPrimeiro(montar({ id: '7', query: { passo: '2' }, api: atributos(0) }).c, 6);

      const { c, toast } = remontar({ id: '7', api: atributos(0, 5) });

      expect(c.atributos.itens()[0].base).toBe(5);
      expect(avisouMudanca(toast)).toBe(true);
    });

    it('abrir outra ficha não apaga o personagem novo que ficou por criar', () => {
      digitar(montar().c);
      remontar({ id: '7' });

      expect(remontar().c.formPasso1().nome).toBe('Aria');
    });

    it.each([{}, { nome: null }])('guardado estragado (%o) é descartado sem derrubar a tela', (passo1) => {
      gravarRascunho<unknown>({ usuario: 1, jogo: 10, npc: false, fichaId: null, passo: 1, passo1 });

      const { c, toast } = montar();

      expect(c.formPasso1().nome).toBe('');
      expect(toast.info).not.toHaveBeenCalled();
      expect(sessionStorage.length).toBe(0);
    });

    it('raça que o jogo não tem mais volta vazia, para ser cobrada', () => {
      const { c } = montar();
      digitar(c);
      c.formPasso1.update((f) => ({ ...f, racaId: 99, classeId: 2 }));
      TestBed.tick();

      expect(remontar().c.formPasso1()).toMatchObject({ nome: 'Aria', racaId: null, classeId: 2 });
    });

    it('pontos marcados no passo aberto voltam ao recarregar, e concluir apaga', () => {
      const { c } = montar({ id: '7', query: { passo: '2' } });
      c.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base: 6 } : a)));
      TestBed.tick();

      const depois = remontar({ id: '7' });

      expect(depois.c.passo()).toBe(2);
      expect(depois.c.atributos.itens()[0].base).toBe(6);
      expect(depois.c.atributos.mudou()).toBe(true);
      expect(depois.toast.info).toHaveBeenCalledWith(RECUPEROU);

      depois.c.irPara(5);
      depois.c.concluir();
      expect(remontar({ id: '7' }).toast.info).not.toHaveBeenCalled();
    });
  });

  describe('passo 1', () => {
    it('com campo faltando não grava e liga os erros', () => {
      const { c, api } = montar();

      c.avancar();

      expect(c.mostrarErros()).toBe(true);
      expect(api.createFicha).not.toHaveBeenCalled();
      expect(c.passo()).toBe(1);
    });

    it('ficha nova: cria, manda a descrição em seguida e vai para os atributos', () => {
      const { c, api } = montar();
      c.formPasso1.set({ ...preenchido, descricao: 'Ruiva', aparencia: aparenciaCompleta });

      c.avancar();

      expect(api.createFicha).toHaveBeenCalledOnce();
      expect(api.updateFicha).toHaveBeenCalledWith(7, { descricao: 'Ruiva' });
      expect(c.passo()).toBe(2);
    });

    it('descrição apagada vai como texto vazio', () => {
      const { c, api } = montar({ id: '7', ficha: { descricao: 'antiga' } });
      c.irPara(1);
      c.formPasso1.update((f) => ({ ...f, descricao: '' }));

      c.avancar();

      expect(api.updateFicha).toHaveBeenLastCalledWith(7, expect.objectContaining({ descricao: '' }));
    });

    it('falta de configuração: o botão segue ligado e o toque diz o que falta, sem avançar', () => {
      const { c, api } = montar({ regras: { racas: [], indoles: [] } });
      expect(c.principal().desabilitada).toBeUndefined();
      expect(c.faltando()).toBeUndefined();

      c.principal().executar();

      expect(c.faltando()).toBe('Falta cadastrar: raças e índoles.');
      expect(c.passo()).toBe(1);
      expect(api.createFicha).not.toHaveBeenCalled();
    });

    it('trocar de raça recarrega os atributos', () => {
      const { c, api } = montar({ id: '7' });
      expect(api.getAtributos).toHaveBeenCalledTimes(1);

      c.irPara(1);
      c.formPasso1.update((f) => ({ ...f, racaId: 2, classeId: 2 }));
      c.avancar();

      expect(api.getAtributos).toHaveBeenCalledTimes(2);
    });
  });

  describe('retomada e títulos', () => {
    it.each([
      ['jogador abre a ficha pronta em "Quem é"', { id: '7', ficha: { status: 'ATIVA' } }, 1],
      ['Mestre abre nos atributos', { id: '7', mestre: true, ficha: { status: 'ATIVA' } }, 2],
      ['NPC abre nos atributos', { id: '7', mestre: true, ficha: { isNpc: true, status: 'ATIVA' } }, 2],
      ['o passo do endereço vale', { id: '7', ficha: { status: 'ATIVA' }, query: { passo: '2' } }, 2],
    ])('%s (FE-244)', (_caso, opcoes, passo) => {
      expect(montar(opcoes).c.passo()).toBe(passo);
    });

    it('rascunho completo abre nos atributos', () => {
      expect(montar({ id: '7' }).c.passo()).toBe(2);
    });

    it('rascunho incompleto abre em "Quem é" e os outros passos ficam travados', () => {
      const { c } = montar({ id: '7', ficha: { racaId: null } });

      expect(c.passo()).toBe(1);
      expect(c.passos().map((p) => p.liberado)).toEqual([true, false, false, false, false]);
    });

    it.each([
      [{}, false, 'Criar personagem'],
      [{ status: 'ATIVA' }, false, 'Editar personagem'],
      [{ isNpc: true }, true, 'Criar NPC'],
      [{ isNpc: true, status: 'ATIVA' }, true, 'Editar NPC'],
    ])('título de %o', (ficha, mestre, titulo) => {
      expect(montar({ id: '7', ficha, mestre }).c.titulo()).toBe(titulo);
    });

    it('voltar segue o papel: jogador, Mestre e NPC', () => {
      expect(montar({ id: '7' }).c.rotaVoltar()).toEqual(['/jogador/fichas']);
      TestBed.resetTestingModule();
      expect(montar({ id: '7', mestre: true }).c.rotaVoltar()).toEqual(['/mestre/jogos', 10]);
      TestBed.resetTestingModule();
      expect(montar({ npc: true, mestre: true }).c.rotaVoltar()).toEqual(['/mestre/npcs']);
    });

    it('ficha que não carrega não vira uma criação em branco', () => {
      const { c } = montar({ id: '7', api: { getFicha: () => throwError(() => ({ status: 0 })) } });

      expect(c.erroFicha()).toBe(true);
    });
  });

  describe('atributos e aptidões', () => {
    it('o total do passo é o disponível mais o já gasto', () => {
      const { c } = montar({ id: '7' });
      expect(c.atributos.total()).toBe(10);

      c.irPara(3);
      expect(c.aptidoes.total()).toBe(3);
      expect(c.aptidoesAgrupadas()[0].tipoNome).toBe('Físicas');
    });

    it('grava só o que a pessoa edita, e só quando mudou', () => {
      const { c, api } = montar({ id: '7' });
      c.avancar();
      expect(api.atualizarAtributos).not.toHaveBeenCalled();

      c.voltar();
      c.atributos.itens.update((l) => l.map((a) => (a.atributoConfigId === 5 ? { ...a, base: 4 } : a)));
      c.voltar();

      expect(api.atualizarAtributos).toHaveBeenCalledWith(7, [
        { atributoConfigId: 5, base: 4, nivel: 0 },
        { atributoConfigId: 6, base: 0, nivel: 0 },
      ]);
      expect(c.passo()).toBe(1);
    });

    it('sem atributos faz uma chamada só', () => {
      const getAtributos = vi.fn(() => of([]));
      const { c } = montar({ id: '7', api: { getAtributos } });

      TestBed.tick();
      c.avancar();
      c.voltar();

      expect(getAtributos).toHaveBeenCalledOnce();
    });

    it('erro de carga não repete sozinho e deixa tentar de novo', () => {
      const getAtributos = vi.fn<() => Observable<unknown[]>>(() => throwError(() => ({ status: 0 })));
      const { c } = montar({ id: '7', api: { getAtributos } });
      TestBed.tick();
      expect(c.atributos.estado()).toBe('erro');
      expect(getAtributos).toHaveBeenCalledOnce();

      getAtributos.mockReturnValue(of([]));
      c.carregarPasso(2);

      expect(c.atributos.estado()).toBe('ok');
    });

    it('jogo sem níveis: sem teto, com aviso e o avanço continua', () => {
      const { c } = montar({ id: '7', regras: { niveis: [] } });

      expect(c.semNiveis()).toBe(true);
      expect(c.limitadorAtributo()).toBeNull();
      expect(c.principal().desabilitada).toBeUndefined();
    });

    it('teto é o do nível da ficha', () => {
      expect(montar({ id: '7', ficha: { nivel: 20 } }).c.limitadorAtributo()).toBe(50);
    });

    it('NPC sem limite de pontos passa do total e do teto e salva o que o Mestre subir', () => {
      const { c, api } = montar({
        id: '7',
        mestre: true,
        ficha: { isNpc: true, status: 'ATIVA', semLimiteDePontos: true },
        api: { getAtributos: () => of([atributo(51, 5, 40), atributo(61, 6, 40)]) },
      });
      expect(c.semLimite()).toBe(true);
      c.irPara(2);
      c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 41 })));
      c.avancar();

      expect(api.atualizarAtributos).toHaveBeenCalledWith(7, [
        { atributoConfigId: 5, base: 41, nivel: 0 },
        { atributoConfigId: 6, base: 41, nivel: 0 },
      ]);
    });

    it('(FE-206) NPC com a trava: vale o total do servidor, e o interruptor grava sem perder o que está na tela', () => {
      const { c, api } = montar({
        id: '7', mestre: true, ficha: { isNpc: true, status: 'ATIVA', semLimiteDePontos: false },
        api: { getAtributos: () => of([atributo(51, 5, 4), atributo(61, 6, 4)]) },
      });
      expect(c.semLimite()).toBe(false);
      c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 5 })));

      c['mudarLimite'](true);

      expect(api.updateFicha).toHaveBeenCalledWith(7, { semLimiteDePontos: true });
      expect(c.semLimite()).toBe(true);
      expect(c.atributos.itens().map((a) => a.base)).toEqual([5, 5]);
    });

    it('vida e essência mudam na hora, sem gravar', () => {
      const { c, api } = montar({ id: '7' });
      expect(c.vitais().map((v) => v.depois)).toEqual([10, 0, 1]);

      c.atributos.itens.update((l) => l.map((a) => (a.atributoConfigId === 5 ? { ...a, base: 7 } : a)));

      expect(c.vitais()[0]).toEqual({ nome: 'Vida', antes: 10, depois: 14 });
      expect(api.atualizarAtributos).not.toHaveBeenCalled();
    });

    it('com outro atributo de vida nas regras, é ele que mexe na vida', () => {
      const { c } = montar({ id: '7', regras: { atributoVidaId: 6 } });

      c.atributos.itens.update((l) => l.map((a) => (a.atributoConfigId === 5 ? { ...a, base: 7 } : a)));
      expect(c.vitais()[0]).toEqual({ nome: 'Vida', antes: 10, depois: 10 });

      c.atributos.itens.update((l) => l.map((a) => (a.atributoConfigId === 6 ? { ...a, base: 4 } : a)));
      expect(c.vitais()[0]).toEqual({ nome: 'Vida', antes: 10, depois: 14 });
    });

    it('com a vida cortada em zero, a prévia parte do bruto do resumo', () => {
      const { c } = montar({
        id: '7',
        api: {
          previewFicha: () => of({ ...retrato, vida: { ...retrato.vida, vidaTotal: 0 } }),
          getFichaResumo: () => of({ nivel: 1, pontosAtributoDisponiveis: 7, vidaBruta: -20, essenciaBruta: 0 }),
        },
      });

      c.atributos.itens.update((l) => l.map((a) => (a.atributoConfigId === 5 ? { ...a, base: 7 } : a)));

      expect(c.vitais()[0]).toEqual({ nome: 'Vida', antes: 0, depois: 0 });
    });

    it('essência e ameaça desligadas na prévia: só a linha da vida', () => {
      const { c } = montar({ id: '7', api: { previewFicha: () => of({ ...retrato, essencia: null, ameaca: null }) } });

      expect(c.vitais().map((v) => v.nome)).toEqual(['Vida']);
    });

    it('retrato novo descarta a conferência antiga do servidor', () => {
      const { c } = montar({ id: '7' });
      const antigo = c.calculo()!;
      c['conferido'].set({
        chave: JSON.stringify(c['atributoBase']()),
        ficha: { ...antigo, vida: { ...antigo.vida, vidaTotal: 99 } },
      });
      expect(c.vitais()[0].depois).toBe(99);

      c['atualizarRetrato']();

      expect(c.vitais()[0].depois).toBe(10);
    });

    it('falha no cálculo não trava o passo', () => {
      const { c } = montar({ id: '7', api: { previewFicha: () => throwError(() => ({ status: 500 })) } });

      expect(c.vitais()).toEqual([]);
      expect(c.semCalculo()).toBe(true);
      expect(c.principal().desabilitada).toBeUndefined();
    });

    it('dividir reparte o que sobra e zerar pode ser desfeito', () => {
      const { c } = montar({ id: '7' });
      const bases = () => c.atributos.itens().map((a) => a.base);
      const acao = (id: string) => c.mais().find((a) => a.id === id)!;

      acao('dividir').executar();
      expect(bases()).toEqual([7, 3]);

      acao('zerar').executar();
      expect(bases()).toEqual([0, 0]);

      acao('desfazer').executar();
      expect(bases()).toEqual([7, 3]);
    });
  });

  describe('salvar, sair e concluir', () => {
    it('rede caindo: fica no passo e "tentar de novo" grava', () => {
      const atualizarAtributos = vi.fn<() => Observable<unknown[]>>(() => throwError(() => ({ status: 0 })));
      const { c } = montar({ id: '7', api: { atualizarAtributos } });
      c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 2 })));

      c.avancar();
      expect(c.passo()).toBe(2);
      expect(c.falha()?.mensagem).toContain('Sem conexão');

      atualizarAtributos.mockReturnValue(of([]));
      c.falha()!.repetir();

      expect(c.passo()).toBe(3);
      expect(c.falha()).toBeNull();
    });

    it('enquanto grava não aceita segundo toque', () => {
      const resposta = new Subject<unknown>();
      const { c, api } = montar({ api: { createFicha: vi.fn(() => resposta) } });
      c.formPasso1.set(preenchido);

      c.avancar();
      c.avancar();

      expect(api.createFicha).toHaveBeenCalledOnce();
      expect(c.principal().carregando).toBe(true);
    });

    it('"Sair" grava o passo atual e volta à lista', () => {
      const { c, api, navegar } = montar({ id: '7' });
      c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 2 })));

      c.sair();

      expect(api.atualizarAtributos).toHaveBeenCalledOnce();
      expect(navegar).toHaveBeenCalledWith(['/jogador/fichas']);
    });

    it('"Próximo" espera a compra terminar', () => {
      const { c } = montar({ id: '7' });
      c.irPara(4);

      c.comprando.set(true);

      expect(c.principal().desabilitada).toBe('Aguarde a compra terminar.');
    });

    it('a revisão recebe a sobra de verdade', () => {
      const { c } = montar({ id: '7' });
      c.atributos.itens.update((l) => l.map((a) => (a.atributoConfigId === 6 ? { ...a, base: 4 } : a)));
      c.irPara(5);

      expect(c.atributos.restantes()).toBe(3);
      expect(c.principal().rotulo).toBe('Finalizar personagem');
    });

    it('no celular o botão final é curto, para Voltar, ele e "Mais" caberem numa linha', () => {
      const { c } = montar({ id: '7', celular: true });
      c.irPara(5);

      expect(c.principal().rotulo).toBe('Finalizar');
      expect(c.principal().descricao).toBe('Finalizar personagem');
    });

    it.each([
      [false, false, '/jogador/fichas'],
      [true, false, '/mestre/fichas'],
      [true, true, '/mestre/fichas'],
    ])('concluir (mestre %s, NPC %s) abre a ficha com aviso', async (mestre, isNpc, rota) => {
      const { c, navegar, toast } = montar({ id: '7', mestre, ficha: { isNpc } });
      c.irPara(5);

      c.avancar();

      // Primeiro o histórico recua os passos; a ficha abre em seguida
      await vi.waitFor(() => expect(navegar).toHaveBeenCalledWith([rota, 7], { replaceUrl: true }));
      expect(toast.success).toHaveBeenCalledWith('Aria: criação finalizada.');
    });

    const pergunta = (t: ReturnType<typeof montar>) =>
      t.confirmacao.confirm.mock.calls.map(([c]) => c as Confirmation).filter((c) => c.key === 'finalizar');

    it.each([
      ['accept', [['/jogador/fichas', 7], { replaceUrl: true, queryParams: { aba: 'diario', secao: 'imagens' } }]],
      ['reject', [['/jogador/fichas', 7], { replaceUrl: true }]],
    ] as const)('finalizar convida a pôr o retrato; %s abre a ficha (FE-244)', async (resposta, destino) => {
      const t = montar({ id: '7' });
      t.confirmacao.confirm.mockImplementation((c: Confirmation) => {
        if (c.acceptLabel === 'Finalizar') c.accept?.();
      });
      t.c.irPara(5);

      t.c.avancar();

      const convite = pergunta(t)[1];
      expect(convite.header).toBe('Aria está pronto');
      expect(convite.message).toBe('Quer pôr um retrato agora? Dá para fazer isso depois, em Diário, Imagens.');
      expect([convite.acceptLabel, convite.rejectLabel]).toEqual(['Pôr retrato', 'Agora não']);
      expect(t.navegar).not.toHaveBeenCalled();

      convite[resposta]!();

      await vi.waitFor(() => expect(t.navegar).toHaveBeenCalledWith(...destino));
    });

    it.each([
      [{ isNpc: true }, true],
      [{ status: 'ATIVA' }, false],
    ])('NPC ou edição não convidam para o retrato (%o)', (ficha, mestre) => {
      const t = montar({ id: '7', mestre, ficha });
      t.c.irPara(5);
      t.c.avancar();

      expect(pergunta(t).filter((c) => c.acceptLabel === 'Pôr retrato')).toHaveLength(0);
    });

    it('Finalizar pergunta e só então conclui; recusar não chama o servidor', () => {
      const t = montar({ id: '7' });
      t.confirmacao.confirm.mockImplementation(() => undefined);
      t.c.irPara(5);

      t.c.avancar();

      const [dialogo] = pergunta(t);
      expect(dialogo.header).toBe('Finalizar Aria?');
      expect(dialogo.message).toBe(
        'Depois de finalizar, só o Mestre desfaz compras de vantagens. Ainda sobram 4 pontos de vantagem. Ficam guardados.',
      );
      expect(dialogo.acceptLabel).toBe('Finalizar');
      expect(dialogo.rejectLabel).toBe('Continuar montando');
      expect(t.api.completar).not.toHaveBeenCalled();

      dialogo.accept!();
      expect(t.api.completar).toHaveBeenCalledWith(7);
    });

    it.each([
      [true, false],
      [true, true],
    ])('para o Mestre (NPC %s) a pergunta só diz que sai do rascunho', (mestre, isNpc) => {
      const t = montar({ id: '7', mestre, ficha: { isNpc } });
      t.confirmacao.confirm.mockImplementation(() => undefined);
      t.c.irPara(5);
      t.c.avancar();
      expect(pergunta(t)[0].message).toContain('O personagem sai do rascunho.');
    });

    it('"Salvar alterações" de ficha pronta não pergunta', () => {
      const t = montar({ id: '7', ficha: { status: 'ATIVA' } });
      t.c.irPara(5);
      expect(t.c.principal().rotulo).toBe('Salvar alterações');
      t.c.avancar();
      expect(pergunta(t)).toHaveLength(0);
      expect(t.api.completar).toHaveBeenCalledWith(7);
    });

    it('erro ao concluir lista o que falta, sem toast repetido', () => {
      const completar = () =>
        throwError(() => ({ status: 400, error: { errors: { raca: 'Escolha a raça.' } } }));
      const { c, toast } = montar({ id: '7', api: { completar } });
      c.irPara(5);

      c.avancar();

      expect(c.falha()?.campos).toEqual(['Escolha a raça.']);
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe('gravação (revisão 3a: A1 e A2a)', () => {
    it('ponto tocado durante o salvamento é gravado antes de avançar', () => {
      const respostas = [new Subject<unknown[]>(), new Subject<unknown[]>()];
      let vez = 0;
      const atualizarAtributos = vi.fn(() => respostas[vez++]);
      const { c } = montar({ id: '7', api: { atualizarAtributos } });
      const subir = (base: number) =>
        c.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base } : a)));

      subir(4);
      c.avancar();
      subir(6);
      respostas[0].next([]);
      respostas[0].complete();

      expect(c.passo()).toBe(2);
      expect(atualizarAtributos).toHaveBeenCalledTimes(2);
      expect(atualizarAtributos).toHaveBeenLastCalledWith(
        7,
        expect.arrayContaining([expect.objectContaining({ base: 6 })]),
      );
      respostas[1].next([]);
      respostas[1].complete();
      expect(c.passo()).toBe(3);
    });

    it('durante a gravação o passo fica travado, na tela e no "Mais"', () => {
      TestBed.overrideComponent(FichaWizardComponent, {
        set: { imports: [NgTemplateOutlet], schemas: [NO_ERRORS_SCHEMA] },
      });
      const resposta = new Subject<unknown[]>();
      const { c } = montar({ id: '7', api: { atualizarAtributos: () => resposta } });
      const fixture = TestBed.createComponent(FichaWizardComponent);
      const tela = fixture.componentInstance;
      fixture.detectChanges();
      const passo = () => (fixture.nativeElement as HTMLElement).querySelector('[data-passo]')!;
      expect(passo().hasAttribute('inert')).toBe(false);

      tela.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base: 4 } : a)));
      tela.avancar();
      fixture.detectChanges();

      expect(passo().hasAttribute('inert')).toBe(true);
      expect(tela.mais().find((a) => a.id === 'zerar')?.desabilitada).toBe('Salvando…');
      expect(c).toBeTruthy();
    });

    it('passo 1 sem mudança não é gravado de novo', () => {
      const { c, api } = montar({ id: '7' });

      c.irPara(1);
      c.avancar();

      expect(api.updateFicha).not.toHaveBeenCalled();
      expect(c.passo()).toBe(2);
    });

    it('troca de raça recusada: diz o que fazer, desfaz e leva aos Atributos', () => {
      const updateFicha = vi.fn(() => throwError(() => ({ status: 422, error: {} })));
      const { c } = montar({ id: '7', api: { updateFicha } });
      c.irPara(1);
      c.formPasso1.update((f) => ({ ...f, racaId: 2, classeId: 2 }));

      c.avancar();

      expect(c.passo()).toBe(1);
      expect(c.falha()?.troca).toBe(true);
      expect(c.falha()?.mensagem).toContain('menos pontos');

      c.desfazerTroca(2);

      expect(c.formPasso1()).toEqual(expect.objectContaining({ racaId: 1, classeId: 1 }));
      expect(c.falha()).toBeNull();
      expect(c.passo()).toBe(2);
      expect(updateFicha).toHaveBeenCalledOnce();
    });

    it('pontos a mais: a Revisão já avisa e Concluir fica desligado até resolver (FE-145)', () => {
      const getFichaResumo = () =>
        of({ nivel: 1, pontosAtributoDisponiveis: -1, pontosAptidaoDisponiveis: 1, pontosVantagemDisponiveis: 4 });
      const { c, api } = montar({ id: '7', api: { getFichaResumo } });

      c.irPara(5);

      expect(c.excessos()).toEqual([{ texto: 'Retire 1 ponto de atributo.', nome: 'Atributos', passo: 2 }]);
      expect(c.principal().desabilitada).toBe('Retire 1 ponto de atributo.');
      c.concluir();
      expect(api.completar).not.toHaveBeenCalled();
    });
  });

  describe('navegação pelo endereço (FE-27; M1, M2, M3, M5)', () => {
    const semRede = () => throwError(() => ({ status: 0 }));
    const subir = (c: FichaWizardComponent, base: number) =>
      c.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base } : a)));

    it('o "voltar" do navegador recua um passo por vez, sem perder o que foi feito', () => {
      const { c, historico, api } = montar({ id: '7' });
      c.avancar();
      expect(c.passo()).toBe(3);
      expect(historico.path()).toContain('passo=3');

      historico.back();
      expect(c.passo()).toBe(2);
      subir(c, 4);
      historico.back();

      expect(c.passo()).toBe(1);
      expect(c.atributos.itens()[0].base).toBe(4);
      expect(api.atualizarAtributos).toHaveBeenCalledOnce();
    });

    it('o "Voltar" da tela e o do navegador andam na mesma história', () => {
      const { c, historico } = montar({ id: '7' });
      c.avancar();

      c.voltar();
      expect(historico.path()).toContain('passo=2');
      historico.back();

      expect(c.passo()).toBe(1);
    });

    it('recarregar volta ao mesmo passo da mesma ficha', () => {
      const { c, historico } = montar({ id: '7', query: { passo: '3' } });

      expect(c.passo()).toBe(3);
      expect(historico.path()).toContain('passo=3');
    });

    it('passo não liberado no endereço cai no último liberado', () => {
      const { c, historico } = montar({ id: '7', ficha: { racaId: null }, query: { passo: '4' } });

      expect(c.passo()).toBe(1);
      expect(historico.path()).toContain('passo=1');
    });

    it('depois de criar, o endereço leva o número da ficha', () => {
      const { c, historico, api } = montar();
      c.formPasso1.set({ ...preenchido, aparencia: aparenciaCompleta });

      c.avancar();
      expect(historico.path()).toContain('fichaId=7&passo=2');
      historico.back();

      expect(historico.path()).toContain('fichaId=7&passo=1');
      expect(c.passo()).toBe(1);
      expect(api.createFicha).toHaveBeenCalledOnce();
    });

    it('com compra em andamento, o "voltar" do navegador não sai do passo', () => {
      const { c, historico } = montar({ id: '7' });
      c.irPara(4);
      c.comprando.set(true);

      historico.back();

      expect(c.passo()).toBe(4);
      expect(historico.path()).toContain('passo=4');
    });

    it('"avançar" do navegador com gravação recusada fica onde está', () => {
      const atualizarAtributos = vi.fn(() => of([]));
      const { c, historico } = montar({ id: '7', api: { atualizarAtributos } });
      c.avancar();
      historico.back();
      atualizarAtributos.mockImplementation(semRede);
      subir(c, 4);

      historico.forward();

      expect(c.passo()).toBe(2);
      expect(historico.path()).toContain('passo=2');
      expect(c.falha()).not.toBeNull();
    });

    it('sessão expirada não prende a saída para o login', async () => {
      const atualizarAtributos = () => throwError(() => ({ status: 401 }));
      const { c } = montar({ id: '7', api: { atualizarAtributos } });
      subir(c, 4);

      await expect(Promise.resolve(c.podeSair())).resolves.toBe(true);
      expect(c.confirmacao()).toBeNull();
    });

    it('sem rede, "Voltar" volta mesmo assim e mantém o que está na tela', () => {
      const { c } = montar({ id: '7', api: { atualizarAtributos: semRede } });
      subir(c, 4);

      c.voltar();

      expect(c.passo()).toBe(1);
      expect(c.atributos.itens()[0].base).toBe(4);
      expect(c.falha()?.mensagem).toContain('Sem conexão');
    });

    it('com a pergunta aberta, o "voltar" entre passos só fecha a pergunta', () => {
      const { c, historico } = montar({ id: '7', api: { atualizarAtributos: semRede } });
      subir(c, 4);
      c.sair();
      expect(c.confirmacao()).not.toBeNull();

      historico.back();

      expect(c.confirmacao()).toBeNull();
      expect(c.passo()).toBe(2);
      expect(historico.path()).toContain('passo=2');
      expect(c.atributos.itens()[0].base).toBe(4);
    });

    it('sem rede, "Sair" pergunta antes de perder', () => {
      const { c, navegar } = montar({ id: '7', api: { atualizarAtributos: semRede } });
      subir(c, 4);

      c.sair();
      expect(navegar).not.toHaveBeenCalled();
      expect(c.confirmacao()).toContain('não foi salvo');

      c.responder(true);
      expect(navegar).toHaveBeenCalledWith(['/jogador/fichas']);
      expect(c.podeSair()).toBe(true);
    });

    it('sair sem um nome válido avisa antes de descartar', () => {
      const { c, navegar } = montar();
      c.formPasso1.set({ ...preenchido, nome: '' });

      c.sair();

      expect(navegar).not.toHaveBeenCalled();
      expect(c.confirmacao()).toContain('Sem um nome');
      c.responder(false);
      expect(c.confirmacao()).toBeNull();
    });

    it('ficha em branco sai sem perguntar', () => {
      const { c, navegar } = montar();

      c.sair();

      expect(navegar).toHaveBeenCalled();
    });

    it('sair pelo menu grava o que falta; se não der, pergunta', async () => {
      const bom = montar({ id: '7' });
      subir(bom.c, 4);
      await expect(Promise.resolve(bom.c.podeSair())).resolves.toBe(true);
      expect(bom.api.atualizarAtributos).toHaveBeenCalledOnce();

      TestBed.resetTestingModule();
      const ruim = montar({ id: '7', api: { atualizarAtributos: semRede } });
      subir(ruim.c, 4);
      const resposta = Promise.resolve(ruim.c.podeSair());
      expect(ruim.c.confirmacao()).toContain('não foi salvo');
      ruim.c.responder(false);
      await expect(resposta).resolves.toBe(false);
    });

    it('(FE-110) na recarga por troca de conta, o navegador não pergunta', () => {
      const { c } = montar({ id: '7' });
      subir(c, 4);
      TestBed.inject(RecargaDeConta).emCurso = true;
      const evento = new Event('beforeunload', { cancelable: true });

      c.aoFechar(evento);

      expect(evento.defaultPrevented).toBe(false);
    });

    it('fechar a aba com ponto não gravado pede confirmação ao navegador', () => {
      const { c } = montar({ id: '7' });
      const fechar = () => {
        const evento = new Event('beforeunload', { cancelable: true });
        c.aoFechar(evento);
        return evento.defaultPrevented;
      };
      expect(fechar()).toBe(false);

      subir(c, 4);

      expect(fechar()).toBe(true);
    });

    it('gravando, o "voltar" do navegador não troca de passo nem grava de novo', () => {
      const gravacao = new Subject<never[]>();
      const atualizarAtributos = vi.fn(() => gravacao);
      const { c, historico } = montar({ id: '7', api: { atualizarAtributos } });
      subir(c, 4);
      c.avancar();

      historico.back();

      expect(c.passo()).toBe(2);
      expect(historico.path()).toContain('passo=2');
      expect(atualizarAtributos).toHaveBeenCalledOnce();
    });

    it('depois de concluir, a saída não grava nem pergunta', () => {
      const conclusao = new Subject<unknown>();
      const { c, api } = montar({ id: '7', api: { completar: vi.fn(() => conclusao) } });
      c.irPara(5);
      c.concluir();
      subir(c, 4);

      conclusao.next(undefined);

      expect(c.podeSair()).toBe(true);
      expect(api.atualizarAtributos).not.toHaveBeenCalled();
    });

    it('ficha criada com a descrição recusada: o endereço já leva o número dela', () => {
      const updateFicha = vi.fn(() => throwError(() => ({ status: 500 })));
      const { c, historico } = montar({ api: { updateFicha } });
      c.formPasso1.set({ ...preenchido, descricao: 'Ruiva' });

      c.avancar();

      expect(c.passo()).toBe(1);
      expect(historico.path()).toContain('fichaId=7');
    });
  });

  describe('menu de passos (celular)', () => {
    const livres = (c: FichaWizardComponent) => c.menuDePassos().map((i) => !i.disabled);

    it('lista os cinco passos e só leva aos já feitos', () => {
      const { c } = montar({ id: '7' });
      c.irPara(4);
      c.irPara(2);

      expect(c.menuDePassos().map((i) => i.label)).toEqual([
        '1. Quem é', '2. Atributos', '3. Aptidões', '4. Vantagens', '5. Revisão',
      ]);
      // Rascunho retomado com o "Quem é" completo libera todos; o 2 é o atual
      expect(livres(c)).toEqual([true, false, true, true, true]);

      c.menuDePassos()[0].command!({});
      expect(c.passo()).toBe(1);
    });

    it('no celular o botão diz só "Próximo" e o nome do passo fica na descrição', () => {
      const { c } = montar({ id: '7', celular: true });
      expect(c.principal().rotulo).toBe('Próximo');
      expect(c.principal().descricao).toBe('Próximo: Aptidões');
    });

    it('(FE-73) dois toques em "Próximo" ou em "Voltar" andam um passo só', () => {
      vi.useFakeTimers();
      try {
        const { c } = montar({ id: '7', celular: true });
        vi.advanceTimersByTime(1000);
        const inicio = c.passo();

        c.principal().executar();
        vi.advanceTimersByTime(120);
        c.principal().executar();
        expect(c.passo()).toBe(inicio + 1);

        vi.advanceTimersByTime(1000);
        c.secundaria()!.executar();
        c.secundaria()?.executar();
        expect(c.passo()).toBe(inicio);
      } finally {
        vi.useRealTimers();
      }
    });

    it('no computador o botão continua com o nome do passo', () => {
      const { c } = montar({ id: '7' });
      expect(c.principal().rotulo).toBe('Próximo: Aptidões');
    });

    it('ficha nova: libera até o mais alto alcançado, inclusive ele', () => {
      const { c } = montar();
      c.formPasso1.set({ ...preenchido, aparencia: aparenciaCompleta });
      c.avancar();
      c.avancar();
      c.irPara(2);

      expect(livres(c)).toEqual([true, false, true, false, false]);
      expect(c.passos().map((p) => p.liberado)).toEqual([true, true, true, false, false]);
    });

    it('recarregar no passo 1 com o "Quem é" completo não desliga o menu', () => {
      const { c } = montar({ id: '7', query: { passo: '1' } });
      expect(livres(c)).toEqual([false, true, true, true, true]);
    });

    it('ficha que não é rascunho libera todos', () => {
      const { c } = montar({ id: '7', ficha: { status: 'ATIVA', presencaId: null } });
      expect(c.passos().map((p) => p.liberado)).toEqual([true, true, true, true, true]);
    });

    it('rascunho incompleto só tem o primeiro', () => {
      const { c } = montar({ id: '7', ficha: { racaId: null } });
      expect(c.passos().map((p) => p.liberado)).toEqual([true, false, false, false, false]);
    });

    it('com compra em andamento, nenhum passo responde', () => {
      const { c } = montar({ id: '7' });
      c.irPara(4);

      c.comprando.set(true);

      expect(livres(c)).toEqual([false, false, false, false, false]);
    });
  });

  describe('aparência e origem (FE-33)', () => {
    const informada = normalizarAparencia(aparenciaCompleta);
    const comAparencia = { ...preenchido, aparencia: { ...informada, altura: 172 } };
    const semNada = () => of(semAparencia);

    it('abre a ficha com a aparência gravada e, sem mexer, não grava', () => {
      const { c, api } = montar({ id: '7' });

      expect(c.formPasso1().aparencia).toEqual(informada);
      c.avancar();
      expect(api.salvarAparencia).not.toHaveBeenCalled();
      expect(api.updateFicha).not.toHaveBeenCalled();
    });

    it('mudou só a aparência: grava o estado inteiro, sem regravar a ficha', () => {
      const { c, api } = montar({ id: '7' });
      c.formPasso1.update((f) => ({ ...f, aparencia: { ...f.aparencia!, altura: 172, olhos: ' ' } }));

      c.avancar();

      expect(api.updateFicha).not.toHaveBeenCalled();
      expect(api.salvarAparencia).toHaveBeenCalledWith(7, { ...informada, altura: 172, olhos: null });
      expect(c.passo()).toBe(3);
    });

    it('criar com aparência chama createFicha e depois salvarAparencia; falhando, não cria de novo', () => {
      const salvarAparencia = vi
        .fn()
        .mockReturnValueOnce(throwError(() => ({ status: 500 })))
        .mockReturnValue(of({ ...aparenciaCompleta, altura: 172 }));
      const { c, api } = montar({ api: { salvarAparencia } });
      c.formPasso1.set(comAparencia);

      c.avancar();
      expect(api.createFicha).toHaveBeenCalledTimes(1);
      expect(c.passo()).toBe(1);
      expect(c.falha()).not.toBeNull();

      c.falha()!.repetir();
      expect(api.createFicha).toHaveBeenCalledTimes(1);
      expect(api.updateFicha).not.toHaveBeenCalled();
      expect(salvarAparencia).toHaveBeenCalledTimes(2);
      expect(c.passo()).toBe(2);
    });

    it('ficha nova sem nada de aparência não chama a rota', () => {
      const { c, api } = montar();
      c.formPasso1.set({ ...preenchido });

      c.avancar();

      expect(api.createFicha).toHaveBeenCalled();
      expect(api.salvarAparencia).not.toHaveBeenCalled();
    });

    it('sem aparência os passos abrem; Concluir mostra o que falta e volta a Quem é', () => {
      const { c, api } = montar({ id: '7', api: { getAparencia: semNada } });
      for (const passo of [2, 3, 4, 5]) {
        c.irPara(passo);
        expect(c.passo()).toBe(passo);
      }
      expect(c.pendenciasAparencia()).toEqual(['altura', 'idade', 'olhos', 'cabelo']);
      expect(c.principal().desabilitada).toBeUndefined();

      c.avancar();

      expect(api.completar).not.toHaveBeenCalled();
      expect(c.passo()).toBe(1);
      expect(c.mostrarErrosAparencia()).toBe(true);
    });

    it('NPC conclui sem aparência', () => {
      const { c, api } = montar({ id: '7', npc: true, mestre: true, ficha: { isNpc: true }, api: { getAparencia: semNada } });
      c.irPara(5);

      c.concluir();

      expect(api.completar).toHaveBeenCalledWith(7);
    });

    it('ficha que já não é rascunho não é travada pela aparência que falta', () => {
      const { c, api } = montar({ id: '7', ficha: { status: 'ATIVA' }, api: { getAparencia: semNada } });
      c.irPara(5);

      c.concluir();

      expect(api.completar).toHaveBeenCalledWith(7);
    });

    it('valor fora da raça impede concluir, a não ser com a exceção do Mestre', () => {
      const regras = { racas: [item(1, 'Ikarúz', { alturaMax: 140, classesPermitidas: [], bonusAtributos: [] })] };
      const { c } = montar({ id: '7', regras });
      expect(c.pendenciasAparencia()).toEqual(['altura']);

      c.formPasso1.update((f) => ({ ...f, aparencia: { ...f.aparencia!, foraDaRacaLiberado: true } }));

      expect(c.pendenciasAparencia()).toEqual([]);
    });

    it('trocar de raça derruba a exceção no servidor: a nova escolha do Mestre é reenviada', () => {
      const liberada = { ...aparenciaCompleta, foraDaRacaLiberado: true };
      const { c, api } = montar({ id: '7', mestre: true, api: { getAparencia: () => of(liberada) } });
      c.formPasso1.update((f) => ({ ...f, racaId: 2, classeId: 2 }));

      c.avancar();

      expect(api.salvarAparencia).toHaveBeenCalledWith(7, { ...informada, foraDaRacaLiberado: true });
    });

    it('400 ao concluir com chaves de aparência liga os avisos dos campos', () => {
      const completar = () =>
        throwError(() => ({ status: 400, error: { errors: { 'aparencia.altura': 'Altura é obrigatória' } } }));
      const { c } = montar({ id: '7', api: { completar } });
      c.irPara(5);

      c.concluir();

      expect(c.falha()!.campos).toEqual(['Altura é obrigatória']);
      expect(c.mostrarErrosAparencia()).toBe(true);
    });

    it('422 ao apagar um campo de ficha concluída: o motivo fica no campo e nada se perde', () => {
      const salvarAparencia = () =>
        throwError(() => ({
          status: 422,
          error: { errors: { 'aparencia.altura': 'Altura não pode ser apagada' } },
        }));
      const { c } = montar({ id: '7', ficha: { status: 'ATIVA' }, api: { salvarAparencia } });
      c.formPasso1.update((f) => ({ ...f, aparencia: { ...f.aparencia!, altura: null, idade: 30 } }));

      c.avancar();

      expect(c.errosAparencia()).toEqual({ altura: 'Altura não pode ser apagada' });
      expect(c.formPasso1().aparencia).toMatchObject({ altura: null, idade: 30 });
      c.formPasso1.update((f) => ({ ...f, aparencia: { ...f.aparencia!, altura: 170 } }));
      expect(c.errosAparencia()).toEqual({});
    });

    it('422 ao gravar a aparência lista o que foi recusado', () => {
      const salvarAparencia = () =>
        throwError(() => ({
          status: 422,
          error: { message: 'Aparência fora do que a raça permite', errors: { 'aparencia.olhos': 'Olhos não existe' } },
        }));
      const { c } = montar({ id: '7', ficha: { status: 'ATIVA' }, query: { passo: '2' }, api: { salvarAparencia } });
      c.formPasso1.update((f) => ({ ...f, aparencia: { ...f.aparencia!, olhos: 'xadrez' } }));

      c.avancar();

      expect(c.falha()).toMatchObject({
        mensagem: 'Aparência fora do que a raça permite',
        campos: ['Olhos não existe'],
      });
      expect(c.passo()).toBe(2);
    });
  });

  describe('miúdos da aparência (FE-63)', () => {
    const racas = [item(1, 'Humano', { classesPermitidas: [], bonusAtributos: [], idadeMax: 25 })];

    it('a revisão separa o que falta do que está fora da raça', () => {
      const fora = { ...aparenciaCompleta, idade: 30, olhos: null };
      const { c } = montar({ id: '7', regras: { racas }, api: { getAparencia: vi.fn(() => of(fora)) } });

      expect((c as unknown as { textoPendencias(): string }).textoPendencias()).toBe(
        'Falta em Quem é: olhos. Fora do que a raça permite: idade.',
      );
    });
  });

  describe('valor liberado pelo Mestre (FE-63)', () => {
    const racas = [item(1, 'Humano', { classesPermitidas: [], bonusAtributos: [], idadeMax: 25 })];
    const liberada = { ...aparenciaCompleta, idade: 30, foraDaRacaLiberado: true };
    const recusa = 'Só o Mestre pode mudar este valor liberado.';

    function editar(mudanca: object, mestre = false) {
      const t = montar({
        id: '7',
        query: { passo: '1' },
        mestre,
        ficha: { status: 'ATIVA' },
        regras: { racas },
        api: { getAparencia: vi.fn(() => of(liberada)) },
      });
      t.c.formPasso1.update((f) => ({
        ...f,
        aparencia: { ...f.aparencia!, foraDaRacaLiberado: false, ...mudanca },
      }));
      t.c.avancar();
      return t;
    }

    it('o jogador muda o valor: recusa no campo, e o resto do passo grava com o liberado', () => {
      const { c, api } = editar({ idade: 31, origem: 'Vale' });

      expect(api.salvarAparencia.mock.calls.map((chamada) => chamada[1])).toEqual([
        expect.objectContaining({ idade: 30, origem: 'Vale', foraDaRacaLiberado: true }),
      ]);
      expect(c.passo()).toBe(1);
      expect(c.errosAparencia()).toEqual({ idade: recusa });
      expect(c.voltarAparencia()).toEqual({ idade: 30 });
      expect(c.formPasso1().aparencia!.idade).toBe(31);
    });

    it('sem outra mudança, nada é enviado', () => {
      const { c, api } = editar({ idade: 31 });

      expect(api.salvarAparencia).not.toHaveBeenCalled();
      expect(c.errosAparencia()).toEqual({ idade: recusa });
    });

    it('valor que passa a caber na raça, ou mudado pelo Mestre, grava normalmente', () => {
      expect(editar({ idade: 20 }).api.salvarAparencia).toHaveBeenCalledWith(7, expect.objectContaining({ idade: 20 }));
      TestBed.resetTestingModule();
      expect(editar({ idade: 31 }, true).api.salvarAparencia).toHaveBeenCalledWith(7, expect.objectContaining({ idade: 31 }));
    });
  });

  describe('aparência no guardado da aba (campo a campo)', () => {
    const remontar = (o: Opcoes) => {
      TestBed.resetTestingModule();
      return montar(o);
    };
    const mexer = (c: FichaWizardComponent, parte: object) => {
      c.formPasso1.update((f) => ({ ...f, aparencia: { ...f.aparencia!, ...parte } }));
      TestBed.tick();
    };
    const gravadaCom = (parte: object) => ({ getAparencia: () => of({ ...aparenciaCompleta, ...parte }) });

    it('mudar só a aparência volta ao recarregar', () => {
      mexer(montar({ id: '7' }).c, { altura: 188, origem: 'Norte' });

      const { c } = remontar({ id: '7' });

      expect(c.formPasso1().aparencia).toMatchObject({ altura: 188, origem: 'Norte', idade: 20 });
    });

    it('repõe o que a pessoa mudou; o que mudou só no servidor fica o do servidor', () => {
      mexer(montar({ id: '7' }).c, { altura: 188 });

      const { c } = remontar({ id: '7', api: gravadaCom({ idade: 40 }) });

      expect(c.formPasso1().aparencia).toMatchObject({ altura: 188, idade: 40 });
    });

    it('mesmo campo mudado nos dois: vale o servidor, com aviso', () => {
      mexer(montar({ id: '7' }).c, { altura: 188 });

      const { c, toast } = remontar({ id: '7', api: gravadaCom({ altura: 150 }) });

      expect(c.formPasso1().aparencia!.altura).toBe(150);
      expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('mudou no servidor'));
    });

    it('antes de criar a ficha, a aparência digitada volta', () => {
      const { c } = montar();
      c.formPasso1.update((f) => ({ ...f, aparencia: { ...normalizarAparencia(aparenciaCompleta), altura: 188 } }));
      TestBed.tick();

      expect(remontar({}).c.formPasso1().aparencia!.altura).toBe(188);
    });
  });

  describe('partes desligadas no jogo', () => {
    const SEM = 'As aptidões estão desligadas neste jogo.';
    const nomes = (c: FichaWizardComponent) => c.passos().map((p) => `${p.numero}. ${p.nome}`);
    const marcarAptidao = (c: FichaWizardComponent) => {
      c.aptidoes.itens.update((l) => l.map((a) => ({ ...a, base: 5 })));
      TestBed.tick();
    };

    it('relê as partes ao abrir e a cada passo, sem esperar a resposta', () => {
      const { c, partes } = montar({ id: '7' });
      expect(partes.reler).toHaveBeenCalledWith(10);
      partes.reler.mockClear();

      c.irPara(3);

      expect(partes.reler).toHaveBeenCalledWith(10);
    });

    it.each([false, true])('sem aptidões são quatro passos, e Próximo e Voltar pulam o que sumiu (NPC: %s)', (npc) => {
      const { c } = montar({ id: '7', npc, ficha: { isNpc: npc }, desligadas: ['APTIDOES'] });

      expect(nomes(c)).toEqual(['1. Quem é', '2. Atributos', '3. Vantagens', '4. Revisão']);
      expect(c.principal().rotulo).toBe('Próximo: Vantagens');

      c.avancar();
      expect(c.passo()).toBe(4);
      expect(c.posicao()).toBe(3);

      c.voltar();
      expect(c.passo()).toBe(2);
    });

    it('link antigo para o passo que sumiu abre no seguinte, com aviso', () => {
      const { c, toast, api } = montar({ id: '7', query: { passo: '3' }, desligadas: ['APTIDOES'] });

      expect(c.passo()).toBe(4);
      expect(toast.warning).toHaveBeenCalledExactlyOnceWith(SEM);
      expect(api.getAptidoes).not.toHaveBeenCalled();
    });

    it('o "voltar" do navegador atravessa o passo que sumiu', () => {
      const { c, historico, desligadas } = montar({ id: '7' });
      c.irPara(3);
      c.irPara(4);
      desligadas.set(['APTIDOES']);
      TestBed.tick();

      historico.back();

      expect(c.passo()).toBe(2);
    });

    it('revisão e conclusão sem a parte: nada é pedido, cobrado nem gravado', () => {
      const { c, api } = montar({ id: '7', desligadas: ['APTIDOES', 'ESSENCIA', 'AMEACA'] });

      c.irPara(5);

      expect(c.revisaoPronta()).toBe(true);
      expect(api.getAptidoes).not.toHaveBeenCalled();
      expect(c.vitais().map((v) => v.nome)).toEqual(['Vida']);
      c.avancar();
      expect(api.atualizarAptidoes).not.toHaveBeenCalled();
      expect(api.completar).toHaveBeenCalledWith(7);
    });

    it('saldo de aptidão estourado não trava a conclusão com a parte desligada', () => {
      const { c, api, desligadas } = montar({ id: '7' });
      c.irPara(3);
      marcarAptidao(c);
      c.irPara(5);
      desligadas.set(['APTIDOES']);
      TestBed.tick();

      c.avancar();

      expect(c.faltando()).toBeUndefined();
      expect(api.completar).toHaveBeenCalled();
    });

    it('Mestre desliga com o passo aberto: vai para o seguinte com aviso e não perde o marcado', () => {
      const { c, toast, desligadas, api } = montar({ id: '7' });
      c.irPara(3);
      marcarAptidao(c);

      desligadas.set(['APTIDOES']);
      TestBed.tick();

      expect(c.passo()).toBe(4);
      expect(toast.warning).toHaveBeenCalledExactlyOnceWith(SEM);
      expect(c.aptidoes.itens()[0].base).toBe(5);
      expect(api.atualizarAptidoes).not.toHaveBeenCalled();
      expect(JSON.parse(sessionStorage.getItem('CRIACAO_RASCUNHO:10:false:7')!).aptidoes).toEqual({ 9: 5 });

      desligadas.set([]);
      TestBed.tick();
      c.irPara(3);
      expect(c.aptidoes.itens()[0].base).toBe(5);
    });

    it('o servidor recusa gravar porque desligou agora: segue para o destino, sem erro', () => {
      const atualizarAptidoes = vi.fn(() => throwError(() => ({ status: 422, error: { message: SEM } })));
      // Saldo que cobre o que o teste marca: com ponto a mais o Próximo não passa (FE-161)
      const getFichaResumo = vi.fn(() =>
        of({ nivel: 1, pontosAtributoDisponiveis: 7, pontosAptidaoDisponiveis: 9, pontosVantagemDisponiveis: 4 }));
      const { c, partes, desligadas, toast } = montar({ id: '7', api: { atualizarAptidoes, getFichaResumo } });
      partes.carregar.mockImplementation(() => {
        desligadas.set(['APTIDOES']);
        return of(undefined);
      });
      c.irPara(3);
      marcarAptidao(c);

      c.avancar();
      TestBed.tick();

      expect(c.passo()).toBe(4);
      expect(c.falha()).toBeNull();
      // Quem avisa a recusa é o interceptor: um segundo aviso aqui sairia repetido
      expect(toast.warning).not.toHaveBeenCalled();
    });

    const guardarAptidao = () => {
      const { c } = montar({ id: '7' });
      c.irPara(3);
      marcarAptidao(c);
      TestBed.resetTestingModule();
    };

    it('recarregar com a parte desligada guarda os pontos para quando ela voltar', () => {
      guardarAptidao();

      const { c, desligadas } = montar({ id: '7', desligadas: ['APTIDOES'] });
      expect(c.passo()).toBe(4);
      desligadas.set([]);
      TestBed.tick();
      c.irPara(3);

      expect(c.aptidoes.itens()[0].base).toBe(5);
    });

    it('o servidor já desligou e o aparelho ainda não sabe: a lista vazia não consome o guardado', () => {
      guardarAptidao();

      const { c, desligadas, toast } = montar({ id: '7', api: { getAptidoes: vi.fn(() => of([])) } });
      expect(c.passo()).toBe(3);
      desligadas.set(['APTIDOES']);
      TestBed.tick();

      expect(c.passo()).toBe(4);
      expect(JSON.parse(sessionStorage.getItem('CRIACAO_RASCUNHO:10:false:7')!).aptidoes).toEqual({ 9: 5 });
      expect(toast.info).toHaveBeenCalledExactlyOnceWith('Recuperamos o que você tinha preenchido');
    });
  });
});

describe('Passo Equipamentos (kit inicial)', () => {
  beforeEach(() => sessionStorage.clear());

  const comKit = (kit = kitDeGuerreiro(), o: Opcoes = {}) =>
    montar({
      id: '7',
      ...o,
      api: {
        getKitInicial: vi.fn(() => of(kit)),
        salvarKitInicial: vi.fn(() => of(kit)),
        ...o.api,
      },
    });
  const nomes = (c: FichaWizardComponent) => c.passos().map((p) => p.nome);

  it('sem kit são 5 passos e de Vantagens vai para a Revisão', () => {
    const { c } = montar({ id: '7' });
    c.irPara(4);

    expect(nomes(c)).toEqual(['Quem é', 'Atributos', 'Aptidões', 'Vantagens', 'Revisão']);
    expect(c.principal().rotulo).toBe('Próximo: Revisão');
    c.avancar();
    expect(c.chave()).toBe('revisao');
  });

  it('com kit são 6; o endereço passo=5 abre Equipamentos e o voltar recua um', () => {
    const { c, historico } = comKit(undefined, { query: { passo: '5' } });

    expect(nomes(c)).toEqual(['Quem é', 'Atributos', 'Aptidões', 'Vantagens', 'Equipamentos', 'Revisão']);
    expect(c.chave()).toBe('equipamentos');
    expect(c.posicao()).toBe(5);

    historico.back();
    expect(c.chave()).toBe('vantagens');
  });

  it('o kit que aparece ao criar a ficha vira o sexto passo', () => {
    const { c, api } = montar({ api: { getKitInicial: vi.fn(() => of(kitDeGuerreiro())) } });
    expect(c.passos()).toHaveLength(5);
    c.formPasso1.set({ ...preenchido, aparencia: aparenciaCompleta });

    c.avancar();

    expect(api.getKitInicial).toHaveBeenCalledWith(7);
    expect(c.passos()).toHaveLength(6);
    expect(c.chave()).toBe('atributos');
  });

  it('se o kit falha ao carregar, tentar de novo o busca outra vez antes de andar', () => {
    const getKitInicial = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 0 })))
      .mockReturnValue(of(kitDeGuerreiro()));
    const { c } = montar({ api: { getKitInicial } });
    c.formPasso1.set({ ...preenchido, aparencia: aparenciaCompleta });
    c.avancar();
    expect(c.chave()).toBe('quem');

    c.falha()!.repetir();

    expect(getKitInicial).toHaveBeenCalledTimes(2);
    expect(c.chave()).toBe('atributos');
  });

  it('entrar no passo com item fixo não entregue pede a entrega sem mexer no resto', () => {
    const kit = kitDeGuerreiro({ fixos: [itemDoKit(1, 'Couro Batido', { fichaItemId: null })] });
    const { c, api } = comKit(kit);

    c.irPara(5);

    expect(api['salvarKitInicial']).toHaveBeenCalledWith(7, {});
  });

  it('dois toques rápidos viram duas gravações em fila, com o estado inteiro, e a última vence', () => {
    const respostas: Subject<unknown>[] = [];
    const salvarKitInicial = vi.fn(() => {
      const r = new Subject<unknown>();
      respostas.push(r);
      return r;
    });
    const { c } = comKit(undefined, { api: { salvarKitInicial } });
    c.irPara(5);

    c.escolherNoKit({ origem: 'CLASSE', grupo: 1, equipamentoId: 2 });
    c.escolherNoKit({ origem: 'CLASSE', grupo: 1, equipamentoId: 3 });

    expect(salvarKitInicial).toHaveBeenCalledTimes(1);
    expect(c.kitNaTela()!.grupos[0].escolhidoId).toBe(3);
    expect(c.secundaria()!.desabilitada).toBeTruthy();
    respostas[0].next(kitDeGuerreiro());
    respostas[0].complete();

    expect(salvarKitInicial).toHaveBeenLastCalledWith(7, {
      escolhas: [{ origem: 'CLASSE', equipamentoId: 3 }],
      equipados: [{ origem: 'CLASSE', equipamentoId: 1 }],
    });
  });

  it('equipar manda o estado inteiro', () => {
    const { c, api } = comKit();
    c.irPara(5);

    c.equiparNoKit({ item: c.kitNaTela()!.fixos[0], equipado: false });

    expect(api['salvarKitInicial']).toHaveBeenLastCalledWith(7, { escolhas: [], equipados: [] });
  });

  it('gravação recusada volta a tela ao que está salvo e oferece tentar de novo', () => {
    const salvarKitInicial = vi.fn(() => throwError(() => ({ status: 0 })));
    const { c } = comKit(undefined, { api: { salvarKitInicial } });
    c.irPara(5);

    c.escolherNoKit({ origem: 'CLASSE', grupo: 1, equipamentoId: 2 });

    expect(c.kitNaTela()!.grupos[0].escolhidoId).toBeNull();
    expect(c.falha()!.mensagem).toContain('Sem conexão');
    c.falha()!.repetir();
    expect(salvarKitInicial).toHaveBeenCalledTimes(2);
  });

  it('grupo sem escolha trava o Concluir com o motivo', () => {
    const { c, api } = comKit();
    c.irPara(6);

    expect(c.principal().desabilitada).toBe('Falta escolher: a arma.');
    c.concluir();
    expect(api['completar']).not.toHaveBeenCalled();
  });

  it('em NPC o que falta só avisa', () => {
    const { c } = comKit(undefined, { mestre: true, ficha: { isNpc: true } });
    c.irPara(6);

    expect(c.principal().desabilitada).toBeUndefined();
  });

  it('trocar de classe diz o que saiu', () => {
    const getKitInicial = vi
      .fn()
      .mockReturnValueOnce(of(kitDeGuerreiro()))
      .mockReturnValue(of({ ...SEM_KIT, temKit: false }));
    const { c } = montar({ id: '7', api: { getKitInicial } });
    c.irPara(1);
    c.formPasso1.update((f) => ({ ...f, classeId: 2 }));

    c.avancar();

    expect(c.avisoDoKit()).toBe('Saiu o que era de Guerreiro: Couro Batido.');
    c.avancar();
    expect(c.avisoDoKit()).toBe('');
  });

  it('trocar de classe em ficha já finalizada grava uma vez e segue', () => {
    const { c, api } = montar({ id: '7', ficha: { status: 'ATIVA' } });
    c.irPara(1);
    c.formPasso1.update((f) => ({ ...f, classeId: 2 }));

    c.avancar();

    expect(api.updateFicha).toHaveBeenCalledTimes(1);
    expect(c.passo()).toBe(2);
  });

  it('ficha que já não é rascunho não tem o passo', () => {
    const { c } = comKit(undefined, { ficha: { status: 'ATIVA' } });

    expect(c.passos()).toHaveLength(5);
  });

  it.each([400, 422])('recusa %i ao concluir com pendência do kit leva a Equipamentos', (status) => {
    const completar = vi.fn(() =>
      throwError(() => ({ status, error: { errors: { 'kit.CLASSE.1': 'Escolha um item' } } })),
    );
    const kit = kitDeGuerreiro();
    kit.grupos[0].escolhidoId = 2;
    const { c } = comKit(kit, { api: { completar } });
    c.irPara(6);

    c.concluir();

    expect(c.falha()!.corrigir).toEqual(['equipamentos']);
  });

  it('em Equipamentos o resumo lateral só aparece quando o jogo não tem bônus', () => {
    const bonus = { fichaBonusId: 1, bonusConfigId: 1, nome: 'Defesa', sigla: 'DEF', base: 0, vantagens: 0, classe: 0, itens: 0, gloria: 0, outros: 0, total: 0 };
    const sem = comKit().c;
    sem.irPara(5);
    expect(sem['comResumo']()).toBe(true);

    TestBed.resetTestingModule();
    const com = comKit(undefined, { api: { previewFicha: vi.fn(() => of({ ...retrato, bonus: [bonus] })) } }).c;
    com.irPara(5);
    expect(com['comResumo']()).toBe(false);
  });
});

describe('FichaWizardComponent: parte mudada com a criação aberta', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('aptidões desligadas no passo delas: avisa, vai adiante e, religadas, voltam com os pontos', () => {
    localStorage.clear();
    sessionStorage.clear();
    const canal = new Subject<unknown>();
    const t = montar({ id: '7', query: { passo: '3' }, canal });
    const http = TestBed.inject(HttpTestingController);
    const responder = (corpo: object) =>
      http.match('/api/v1/jogos/10/regras').forEach((r) => !r.cancelled && r.flush(corpo));
    const regras = (corpo: object) => {
      canal.next({ tipo: 'regras', jogoId: 10 });
      responder(corpo);
      TestBed.tick();
    };
    responder({ partes: {} });
    TestBed.tick();
    expect(t.c.passo()).toBe(3);
    t.c.aptidoes.itens.update((itens) => itens.map((i) => ({ ...i, base: 4 })));

    regras({ partes: { APTIDOES: false } });
    expect(t.c.passo()).toBe(4);
    expect(t.c.passos().map((p) => p.id)).not.toContain(3);
    expect(t.toast.warning).toHaveBeenCalledWith('As aptidões estão desligadas neste jogo.');
    expect(t.toast.error).not.toHaveBeenCalled();

    responder({ partes: { APTIDOES: false } });
    regras({ partes: {} });
    expect(t.c.passos().map((p) => p.id)).toContain(3);
    expect(t.c.aptidoes.itens().map((i) => i.base)).toEqual([4]);
  });
});

describe('defeitos do caminho do jogador (FE-111)', () => {
  beforeEach(() => sessionStorage.clear());

  const comAnel = () => {
    const anel = itemDoKit(3, 'Anel da Força +1', { origem: 'RACA', origemNome: 'Humano' });
    return { ...SEM_KIT, temKit: true, fixos: [anel] };
  };

  it('Próximo em Quem é leva ao campo de aparência que falta, sem avançar', () => {
    const { c } = montar({ id: '7', query: { passo: '1' }, api: { getAparencia: vi.fn(() => of(semAparencia)) } });

    c.avancar();

    expect(c.passo()).toBe(1);
    expect(c.mostrarErrosAparencia()).toBe(true);
  });

  it('trocar de raça avisa na hora o que sai; item fixo não pede confirmação', () => {
    const { c } = montar({ id: '7', query: { passo: '1' }, api: { getKitInicial: vi.fn(() => of(comAnel())) } });
    c['receberKit'](comAnel());

    c.aoMudarPasso1({ ...c.formPasso1(), racaId: 2, classeId: 2 });

    expect(c.textoDaSaida()).toBe('Sai: Anel da Força +1.');
    // FE-161: o aviso é o do passo; não há um segundo, flutuante
    expect(TestBed.inject(ToastService).warning).not.toHaveBeenCalled();
    expect(c.trocaComPerda()).toBeNull();
  });

  it('perdendo o que a pessoa escolheu, pergunta; "Manter" volta a raça', () => {
    const kit = { ...comAnel(), fixos: comAnel().fixos.map((i) => ({ ...i, equipado: true })) };
    const { c } = montar({ id: '7', query: { passo: '1' } });
    c['receberKit'](kit);

    c.aoMudarPasso1({ ...c.formPasso1(), racaId: 2 });
    expect(c.trocaComPerda()).not.toBeNull();
    c.responderTroca(false);

    expect(c.formPasso1().racaId).toBe(1);
    expect(c.textoDaSaida()).toBe('');
  });

  it('rascunho já avançado que ganha o passo Equipamentos continua com a Revisão liberada', () => {
    const { c } = montar({ id: '7', query: { passo: '1' } });
    expect(c.passos().at(-1)!.liberado).toBe(true);
    // a previsão da troca já contou o passo antes de o kit do servidor chegar
    c['previsto'].set(true);

    c['receberKit'](comAnel());

    expect(c.passos()).toHaveLength(6);
    expect(c.passos().at(-1)!.liberado).toBe(true);
  });

  it('com raça e classe escolhidas o total já conta Equipamentos no passo 1', () => {
    const { c } = montar();
    expect(c.totalConhecido()).toBe(false);

    c['previsto'].set(true);

    expect(c.totalConhecido()).toBe(true);
    expect(c.passos().length).toBe(6);
  });
});

describe('troca de raça ou classe diz os pontos que mudam (FE-145)', () => {
  beforeEach(() => sessionStorage.clear());

  const pontos = (pontosAtributo: number, pontosVantagem = 0) => [{ nivel: 1, pontosAtributo, pontosVantagem }];
  const configs = {
    listRacaPontosConfig: (id: number) => of(id === 1 ? pontos(0, 1) : pontos(0)),
    listClassePontosConfig: (id: number) => of(id === 1 ? pontos(1) : pontos(0)),
    listEquipamentosIniciais: () => of([]),
    getDinheiroInicial: () => of([]),
  };
  const trocar = (disponiveis: number) => {
    TestBed.overrideProvider(ConfigApiService, { useValue: configs });
    const getFichaResumo = () =>
      of({ nivel: 1, pontosAtributoDisponiveis: disponiveis, pontosAptidaoDisponiveis: 1, pontosVantagemDisponiveis: 7 });
    const t = montar({ id: '7', query: { passo: '1' }, api: { getFichaResumo } });
    t.c.aoMudarPasso1({ ...t.c.formPasso1(), racaId: 2, classeId: 2 });
    return t;
  };

  it('mostra só o que mudou, de quanto para quanto', () => {
    const { c } = trocar(1);

    expect(c.pontosDaTroca()?.linhas).toEqual([
      'Pontos de atributo: 4 → 3',
      'Pontos de vantagem: 7 → 6',
    ]);
    expect(c.pontosDaTroca()?.retirar).toEqual([]);
  });

  it('gastou mais do que o novo limite: diz quantos retirar e em que passo', () => {
    const { c } = trocar(0);

    expect(c.pontosDaTroca()?.retirar).toEqual([{ texto: 'Retire 1 ponto de atributo.', nome: 'Atributos', passo: 2 }]);
  });

  it('gravada a troca, o aviso some', () => {
    const { c, api } = trocar(0);
    expect(c.pontosDaTroca()).not.toBeNull();

    c.avancar();

    expect(api.updateFicha).toHaveBeenCalled();
    expect(c.pontosDaTroca()).toBeNull();
  });
});

describe('uso no celular (FE-145 B)', () => {
  beforeEach(() => sessionStorage.clear());

  it('"Trocar mesmo assim?" é a confirmação do padrão, e as duas respostas valem', () => {
    const anel = itemDoKit(3, 'Anel', { origem: 'RACA', origemNome: 'Humano', fichaItemId: 3, equipado: true });
    const { c, confirmacao } = montar({ id: '7', query: { passo: '1' } });
    c['receberKit']({ ...SEM_KIT, temKit: true, fixos: [anel] });

    c.aoMudarPasso1({ ...c.formPasso1(), racaId: 2 });

    expect(confirmacao.confirm).toHaveBeenCalledOnce();
    const pergunta = confirmacao.confirm.mock.calls[0][0];
    expect(pergunta.header).toBe('Trocar mesmo assim?');
    expect(pergunta.message).toContain('Sai: Anel.');
    pergunta.reject?.();
    expect(c.formPasso1().racaId).toBe(1);
  });

  it('"Voltar e escolher" vai ao passo e foca o grupo que falta', () => {
    vi.useFakeTimers();
    const { c } = montar({ id: '7', api: { getKitInicial: vi.fn(() => of(kitDeGuerreiro())) } });
    const grupo = document.body.appendChild(document.createElement('section'));
    grupo.setAttribute('data-grupo-pendente', '');
    const opcao = grupo.appendChild(document.createElement('input'));
    grupo.scrollIntoView = vi.fn();

    c.irParaEscolha();
    vi.advanceTimersByTime(400);

    expect(c.chave()).toBe('equipamentos');
    expect(grupo.scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(opcao);
    grupo.remove();
    vi.useRealTimers();
  });

  it('no passo antes da Revisão, o menu já a libera', () => {
    const { c } = montar();
    c.formPasso1.set({ ...preenchido, aparencia: aparenciaCompleta });
    c.avancar();
    c.avancar();
    c.avancar();
    expect(c.chave()).toBe('vantagens');

    expect(c.passos().at(-1)!.liberado).toBe(true);
  });
});

describe('passo 1 curto (FE-122)', () => {
  beforeEach(() => sessionStorage.clear());

  it('rascunho recuperado com peso preenchido volta com o peso', () => {
    const primeiro = montar();
    primeiro.c.formPasso1.update((f) => ({
      ...f,
      aparencia: { ...normalizarAparencia(semAparencia), peso: 70 },
    }));
    TestBed.tick();

    TestBed.resetTestingModule();

    expect(montar().c.formPasso1().aparencia!.peso).toBe(70);
  });

  it('Próximo com a altura faltando leva a ela', () => {
    vi.useFakeTimers();
    const { c } = montar({
      id: '7',
      query: { passo: '1' },
      api: { getAparencia: vi.fn(() => of({ ...aparenciaCompleta, altura: null })) },
    });
    const foco = vi.fn();
    const procurar = vi.fn(() => ({ focus: foco }));
    Object.assign(c, { elemento: { nativeElement: { querySelector: procurar } } });

    c.avancar();
    vi.advanceTimersByTime(350);
    vi.useRealTimers();

    expect(procurar).toHaveBeenCalledWith('#aparencia-altura');
    expect(foco).toHaveBeenCalled();
  });
});

describe('passo atual no topo (FE-123)', () => {
  beforeEach(() => sessionStorage.clear());

  const naFaixa = (o: Opcoes) => {
    TestBed.overrideComponent(FichaWizardComponent, {
      set: { imports: [NgTemplateOutlet], schemas: [NO_ERRORS_SCHEMA] },
    });
    montar(o);
    const fixture = TestBed.createComponent(FichaWizardComponent);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('app-faixa')!.textContent!;
  };

  it('no celular o passo está na faixa e o nome do jogo não', () => {
    const faixa = naFaixa({ id: '7', celular: true });

    expect(faixa).toContain('Passo 2 de 5: Atributos');
    expect(faixa).not.toContain('Klayrah');
  });

  it('no computador a faixa segue com o nome do jogo', () => {
    const faixa = naFaixa({ id: '7' });

    expect(faixa).toContain('Klayrah');
    expect(faixa).not.toContain('Passo ');
  });

  it('no celular, ficha que não abriu mostra só o título', () => {
    const faixa = naFaixa({ id: '7', celular: true, api: { getFicha: () => throwError(() => ({ status: 500 })) } });

    expect(faixa).not.toContain('Passo ');
    expect(faixa).not.toContain('Klayrah');
  });

  it('menu de passos travado durante a gravação', () => {
    const { c } = montar({ id: '7', celular: true, api: { atualizarAtributos: () => new Subject() } });
    c.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base: 4 } : a)));

    c.avancar();

    expect(c.menuDePassos().every((i) => i.disabled)).toBe(true);
  });
});

describe('equipar tudo de uma vez (FE-123)', () => {
  beforeEach(() => sessionStorage.clear());

  it('faz um pedido só e não marca opção não escolhida', () => {
    const kit = {
      ...SEM_KIT,
      temKit: true,
      fixos: [itemDoKit(1, 'Couro'), itemDoKit(2, 'Elmo')],
      grupos: [
        {
          origem: 'CLASSE' as const, origemNome: 'Guerreiro', grupo: 1, escolhidoId: 3,
          opcoes: [itemDoKit(3, 'Espada'), itemDoKit(4, 'Machado', { fichaItemId: null })],
        },
      ],
    };
    const { c, api } = montar({ id: '7', api: { getKitInicial: vi.fn(() => of(kit)) } });
    api.salvarKitInicial.mockClear();

    c.equiparTudoNoKit();

    expect(api.salvarKitInicial).toHaveBeenCalledTimes(1);
    const dto = (api.salvarKitInicial.mock.calls[0] as unknown[])[1] as { equipados: { equipamentoId: number }[] };
    expect(dto.equipados.map((i) => i.equipamentoId)).toEqual([1, 2, 3]);
  });
});

describe('aviso de pontos da troca (FE-145)', () => {
  beforeEach(() => sessionStorage.clear());
  const pts = (n: number) => [{ nivel: 1, pontosAtributo: n, pontosVantagem: 0 }];

  it('previa que responde depois de gravar nao traz o aviso de volta', () => {
    const lenta = new Subject<unknown>();
    TestBed.overrideProvider(ConfigApiService, { useValue: {
      listRacaPontosConfig: () => of(pts(0)), listClassePontosConfig: (id: number) => of(id === 1 ? pts(1) : pts(0)),
      listEquipamentosIniciais: () => of([]), getDinheiroInicial: () => of([]),
    } });
    const t = montar({ id: '7', query: { passo: '1' }, api: { getFichaResumo: () => lenta } });
    t.c.aoMudarPasso1({ ...t.c.formPasso1(), racaId: 2, classeId: 2 });
    t.c.avancar();
    expect(t.api.updateFicha).toHaveBeenCalled();
    t.toast.warning.mockClear();
    lenta.next({ nivel: 1, pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0 }); lenta.complete();
    expect({ aviso: t.c.pontosDaTroca(), toast: t.toast.warning.mock.calls }).toEqual({ aviso: null, toast: [] });
  });
});

describe('FichaWizardComponent: companheiro (FE-140)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    [false, '/jogador'],
    [true, '/mestre'],
  ])('pelo endereço de edição, volta para a ficha dele (mestre=%s)', (mestre, area) => {
    const t = montar({ id: '7', mestre, ficha: { status: 'ATIVA', donoFichaId: 3 } });

    expect(t.navegar).toHaveBeenCalledWith([area, 'fichas', 7], { replaceUrl: true });
    expect(t.c.formPasso1().nome).toBe('');
  });
});

describe('retomar no passo em que parou (FE-161)', () => {
  beforeEach(() => sessionStorage.clear());

  const semSobra = { nivel: 1, pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0 };
  const kit = (escolhidoId: number | null) => ({
    ...SEM_KIT,
    temKit: true,
    grupos: [
      { origem: 'CLASSE' as const, origemNome: 'Guerreiro', grupo: 1, escolhidoId, opcoes: [itemDoKit(3, 'Espada')] },
    ],
  });
  const abrir = (resumo: object, escolhido: number | null, extra: Partial<Opcoes> = {}) =>
    montar({
      id: '7',
      api: { getFichaResumo: vi.fn(() => of(resumo)), getKitInicial: vi.fn(() => of(kit(escolhido))) },
      ...extra,
    });

  it('com os passos 1 a 4 prontos abre no 5', () => {
    const { c } = abrir(semSobra, null);

    expect(c.passo()).toBe(5);
    expect(c.chave()).toBe('equipamentos');
  });

  it('com tudo pronto abre na Revisão', () => {
    expect(abrir(semSobra, 3).c.chave()).toBe('revisao');
  });

  it('com aptidão sobrando abre nas Aptidões', () => {
    expect(abrir({ ...semSobra, pontosAptidaoDisponiveis: 2 }, 3).c.chave()).toBe('aptidoes');
  });

  it('com ponto a mais abre onde se retira', () => {
    const { c } = abrir({ ...semSobra, pontosAtributoDisponiveis: -1, pontosAptidaoDisponiveis: 2 }, 3);

    expect(c.chave()).toBe('atributos');
  });

  it('parte Aptidões desligada não segura o passo', () => {
    const { c } = abrir({ ...semSobra, pontosAptidaoDisponiveis: 2 }, 3, { desligadas: ['APTIDOES'] });

    expect(c.chave()).toBe('revisao');
  });

  it('o passo do endereço vale mais', () => {
    expect(abrir(semSobra, 3, { query: { passo: '2' } }).c.passo()).toBe(2);
  });

  it('sem o resumo abre no primeiro passo', () => {
    const { c } = montar({ id: '7', api: { getFichaResumo: vi.fn(() => throwError(() => ({ status: 500 }))) } });

    expect(c.passo()).toBe(1);
  });
});

describe('o que o teste de uso achou (FE-161)', () => {
  beforeEach(() => sessionStorage.clear());

  it('ponto a mais segura o Próximo no passo em que se resolve, com o motivo', () => {
    const { c } = montar({
      id: '7',
      query: { passo: '2' },
      api: { getFichaResumo: vi.fn(() => of({ nivel: 1, pontosAtributoDisponiveis: -1, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0 })) },
    });
    expect(c.excessos()).toHaveLength(1);

    c.avancar();

    expect(c.passo()).toBe(2);
    expect(c.faltando()).toBe('Retire 1 ponto de atributo.');
  });

  it('antes de raça e classe o total já aparece; sem kit cai para 5', () => {
    const { c } = montar();

    expect(c.totalDePassos()).toBe(6);
  });

  it('kit com item lê a carga, e relê quando o kit muda', () => {
    const carga = { peso: 27.4, limite: 16, temFaixas: false, faixa: null, aliviar: null };
    const listarInventario = vi.fn(() => of({ carga }));
    const comKit = { ...SEM_KIT, temKit: true, fixos: [itemDoKit(1, 'Couro')] };
    const { c } = montar({
      id: '7',
      query: { passo: '1' },
      api: { listarInventario, getKitInicial: vi.fn(() => of(comKit)) },
    });
    expect(c.carga()).toEqual(carga);

    c['receberKit'](comKit);

    expect(listarInventario).toHaveBeenCalledTimes(2);
  });

  it('com Peso e carga desligados não lê nada', () => {
    const listarInventario = vi.fn(() => of({ carga: null }));
    const comKit = { ...SEM_KIT, temKit: true, fixos: [itemDoKit(1, 'Couro')] };
    montar({
      id: '7',
      desligadas: ['PESO_CARGA'],
      api: { listarInventario, getKitInicial: vi.fn(() => of(comKit)) },
    });

    expect(listarInventario).not.toHaveBeenCalled();
  });
});

describe('o quadro da troca sem janela entra na vista (FE-161)', () => {
  beforeEach(() => sessionStorage.clear());

  const trocar = (kitDaFicha: object) => {
    const t = montar({ id: '7', query: { passo: '1' }, api: { getKitInicial: vi.fn(() => of(kitDaFicha)) } });
    const rolar = vi.spyOn(t.c as unknown as { rolarAte: (s: string, b?: string) => void }, 'rolarAte');
    t.c.aoMudarPasso1({ ...t.c.formPasso1(), racaId: 2, classeId: 2 });
    return { ...t, rolar };
  };
  const kit = (equipado: boolean) => ({
    ...SEM_KIT,
    temKit: true,
    fixos: [itemDoKit(1, 'Anel', { equipado })],
  });

  it('item não escolhido: rola até o quadro, o mínimo', () => {
    expect(trocar(kit(false)).rolar).toHaveBeenCalledWith('[data-aviso-troca]', 'nearest');
  });

  it('com janela de confirmação não rola', () => {
    const { rolar, confirmacao } = trocar(kit(true));

    expect(confirmacao.confirm).toHaveBeenCalled();
    expect(rolar).not.toHaveBeenCalled();
  });
});

describe('só segura o que se resolve ali (FE-161)', () => {
  beforeEach(() => sessionStorage.clear());

  const saldo = (atributo: number, vantagem: number) =>
    vi.fn(() => of({ nivel: 1, pontosAtributoDisponiveis: atributo, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: vantagem }));

  it('ponto de vantagem a menos não segura o Próximo', () => {
    const { c } = montar({ id: '7', query: { passo: '4' }, api: { getFichaResumo: saldo(0, -1) } });
    expect(c.chave()).toBe('vantagens');

    c.avancar();

    expect(c.passo()).toBe(5);
  });

  it('atributo a mais que não sai do que foi distribuído também não segura', () => {
    const { c } = montar({ id: '7', query: { passo: '2' }, api: { getFichaResumo: saldo(-20, 0) } });
    expect(c.excessos()).toHaveLength(1);

    c.avancar();

    expect(c.passo()).toBe(3);
  });

  it.each([3, -1])('retomada: saldo de vantagem %s não é pendência', (vantagem) => {
    const { c } = montar({ id: '7', api: { getFichaResumo: saldo(0, vantagem) } });

    expect(c.chave()).toBe('revisao');
  });

  it('entrar na Revisão relê a carga', () => {
    const listarInventario = vi.fn(() => of({ carga: null }));
    const comKit = { ...SEM_KIT, temKit: true, fixos: [itemDoKit(1, 'Couro')] };
    const { c } = montar({ id: '7', query: { passo: '1' }, api: { listarInventario, getKitInicial: vi.fn(() => of(comKit)) } });
    listarInventario.mockClear();

    c.irPara(6);

    expect(c.chave()).toBe('revisao');
    expect(listarInventario).toHaveBeenCalled();
  });
});

describe('rascunho só com os padrões não é rascunho (FE-161, F1)', () => {
  beforeEach(() => sessionStorage.clear());

  const CHAVE = 'CRIACAO_RASCUNHO:10:false:nova';
  const padroes = { generoId: 1, indoleId: 1, presencaId: 1 };
  const comPadroes = () => {
    const t = montar();
    t.c.aoAplicarPadroes(padroes);
    t.c.aoMudarPasso1({ ...t.c.formPasso1(), ...padroes });
    TestBed.tick();
    return t;
  };

  it('só com o que a tela preencheu não grava, e ao voltar não avisa', () => {
    comPadroes();
    expect(sessionStorage.getItem(CHAVE)).toBeNull();

    TestBed.resetTestingModule();

    expect(montar().toast.info).not.toHaveBeenCalled();
  });

  it('o nome digitado grava', () => {
    const { c } = comPadroes();

    c.aoMudarPasso1({ ...c.formPasso1(), nome: 'Dora' });
    TestBed.tick();

    expect(sessionStorage.getItem(CHAVE)).toContain('Dora');
  });

  it('trocar um padrão grava; voltar a ele apaga', () => {
    const { c } = comPadroes();

    c.aoMudarPasso1({ ...c.formPasso1(), generoId: 2 });
    TestBed.tick();
    expect(sessionStorage.getItem(CHAVE)).not.toBeNull();

    c.aoMudarPasso1({ ...c.formPasso1(), generoId: 1 });
    TestBed.tick();
    expect(sessionStorage.getItem(CHAVE)).toBeNull();
  });
});

describe('Criação: exigência para pôr pontos em aptidão', () => {
  beforeEach(() => sessionStorage.clear());

  const linha = (id: number, extra: object = {}) => ({
    id: 90 + id, aptidaoConfigId: id, aptidaoNome: id === 9 ? 'Atletismo' : 'Prestidigitação',
    base: 0, sorte: 0, classe: 0, ...extra,
  });
  const requisitos = [{ alternativas: [{ texto: 'Atletismo 2', tem: 0, atendido: false, aptidaoConfigId: 9, minimo: 2 }] }];
  const lista = () => of([linha(9), linha(8, { requisitos })]);
  const noPassoDeAptidoes = (o: Opcoes = {}) => {
    const tela = montar({ id: '7', api: { getAptidoes: vi.fn(lista) }, ...o });
    tela.c.irPara(3);
    TestBed.tick();
    return tela;
  };
  const por = (c: FichaWizardComponent, atletismo: number, prestidigitacao: number) =>
    c.aptidoes.itens.update((l) =>
      l.map((a) => ({ ...a, base: a.aptidaoConfigId === 9 ? atletismo : prestidigitacao })),
    );

  it('baixar a aptidão de que outra depende trava o avanço com a frase', () => {
    const { c } = noPassoDeAptidoes();
    por(c, 1, 1);

    c.avancar();

    expect(c.passo()).toBe(3);
    expect(c.faltando()).toBe(
      'Prestidigitação: requer Atletismo 2 (tem 1). Tire os pontos ou cumpra a exigência.',
    );
  });

  it('o Mestre passa', () => {
    const { c } = noPassoDeAptidoes({ mestre: true, id: '7', api: { getAptidoes: vi.fn(lista) } });
    por(c, 0, 1);

    c.avancar();

    expect(c.passo()).not.toBe(3);
  });

  it('"Dividir" da barra do celular pula a travada', () => {
    const { c } = noPassoDeAptidoes();

    c.mais().find((a) => a.id === 'dividir')!.executar!();

    const bases = Object.fromEntries(c.aptidoes.itens().map((a) => [a.aptidaoConfigId, a.base]));
    expect(bases[8]).toBe(0);
    expect(bases[9]).toBeGreaterThan(0);
  });

  it('voltar ao passo relê só a exigência: os pontos não salvos ficam', () => {
    let exigido: unknown = requisitos;
    const getAptidoes = vi.fn(() => of([linha(9), linha(8, { requisitos: exigido })]));
    const { c } = noPassoDeAptidoes({ id: '7', api: { getAptidoes } });
    por(c, 1, 0);
    exigido = undefined;

    c.irPara(4);
    TestBed.tick();
    c.irPara(3);
    TestBed.tick();

    const [atletismo, prestidigitacao] = c.aptidoes.itens();
    expect(prestidigitacao.requisitos).toBeUndefined();
    expect(atletismo.base).toBe(1);
  });
});

describe('Criação: exigência recusada se conserta no passo das Aptidões', () => {
  beforeEach(() => sessionStorage.clear());
  const linha = (id: number, base = 0, extra: object = {}) => ({
    id: 90 + id, aptidaoConfigId: id, aptidaoNome: id === 9 ? 'Atletismo' : 'Prestidigitação', base, sorte: 0, classe: 0, ...extra,
  });
  const exige = (atendido = false) => [{ alternativas: [{ texto: 'Atletismo 2', tem: 0, atendido, aptidaoConfigId: 9, minimo: 2 }] }];
  const tela = (atl = 0, pre = 0) => {
    // Como o servidor: recusa quem sobe sem cumprir, olhando o pedido inteiro
    const gravado: Record<number, number> = { 9: atl, 8: pre };
    const atualizarAptidoes = vi.fn((_id: number, pedido: { aptidaoConfigId: number; base: number }[]) => {
      const novo: Record<number, number> = { ...gravado, ...Object.fromEntries(pedido.map((x) => [x.aptidaoConfigId, x.base])) };
      if (novo[8] > gravado[8] && novo[9] < 2) return throwError(() => ({ status: 400, error: { message: 'Prestidigitação requer Atletismo 2 (você tem 0).' } }));
      Object.assign(gravado, novo);
      return of([]);
    });
    const getAptidoes = vi.fn(() => of([linha(9, gravado[9]), linha(8, gravado[8], { requisitos: exige(gravado[9] >= 2) })]));
    const getFichaResumo = vi.fn(() =>
      of({ nivel: 1, pontosAtributoDisponiveis: 7, pontosAptidaoDisponiveis: 3, pontosVantagemDisponiveis: 4 }),
    );
    const t = montar({ id: '7', api: { getAptidoes, atualizarAptidoes, getFichaResumo } });
    t.c.irPara(3); TestBed.tick();
    return { ...t, gravado };
  };
  const por = (c: FichaWizardComponent, a: number, p: number) =>
    c.aptidoes.itens.update((l) => l.map((x) => ({ ...x, base: x.aptidaoConfigId === 9 ? a : p })));

  it('de Atributos, o Próximo leva às Aptidões', () => {
    const { c } = tela(); por(c, 0, 1);
    c.voltar(); TestBed.tick();
    expect(c.passo()).toBe(2);
    c.avancar(); TestBed.tick();
    expect(c.passo()).toBe(3);
  });
  it('o toque no nome do passo também leva', () => {
    const { c } = tela(); por(c, 0, 1);
    c.voltar(); TestBed.tick();
    c.irPara(3); TestBed.tick();
    expect(c.passo()).toBe(3);
  });
  it('quem já descumpre com pontos gravados segue, baixa e volta ao gravado', () => {
    const { c, gravado } = tela(0, 2);
    c.avancar(); TestBed.tick(); expect(c.passo()).toBe(4);
    c.irPara(3); TestBed.tick(); por(c, 1, 2); c.avancar(); TestBed.tick(); expect(c.passo()).toBe(4);
    c.irPara(3); TestBed.tick(); por(c, 1, 1); c.avancar(); TestBed.tick(); expect(c.passo()).toBe(4);
    expect(gravado).toEqual({ 9: 1, 8: 1 });
  });
  it('sobe as duas no mesmo pedido', () => {
    const { c, gravado } = tela(); por(c, 2, 1);
    c.avancar(); TestBed.tick(); expect(c.passo()).toBe(4); expect(gravado).toEqual({ 9: 2, 8: 1 });
  });
  it('baixar a dependência mantendo a outra passa, como no servidor', () => {
    const { c, gravado } = tela(2, 1); por(c, 0, 1);
    c.avancar(); TestBed.tick(); expect(c.passo()).toBe(4); expect(gravado).toEqual({ 9: 0, 8: 1 });
  });
});

describe('editar personagem já criado (FE-211)', () => {
  beforeEach(() => sessionStorage.clear());

  const editar = (o: Opcoes = {}) => montar({ id: '7', query: { passo: '2' }, ...o, ficha: { status: 'ATIVA', ...o.ficha } });
  const mudarNome = (t: ReturnType<typeof montar>, nome = 'Bia') =>
    t.c.formPasso1.update((f) => ({ ...f, nome }));
  const emQuem = (o: Opcoes = {}) => editar({ query: { passo: '1' }, ...o });
  const mais = (t: ReturnType<typeof montar>) => t.c.mais().map((a) => a.rotulo);

  it('falta de escolha no kit não trava o "Salvar alterações"', () => {
    const t = editar({ api: { getKitInicial: vi.fn(() => of(kitDeGuerreiro({ editavel: false }))) } });
    t.c.irPara(5);

    expect(t.c.principal().desabilitada).toBeUndefined();
  });

  it.each([
    [false, '/jogador/fichas'],
    [true, '/mestre/fichas'],
  ])('sem o passo Equipamentos, abre a Mochila da ficha (mestre %s)', (mestre, area) => {
    const t = editar({ mestre });

    t.c.abrirMochila();

    expect(t.navegar).toHaveBeenCalledWith([area, 7], { queryParams: { aba: 'mochila' } });
  });

  it('"Mais" oferece "Salvar" e "Sair", sem "continuar depois"', () => {
    const t = emQuem();

    expect(mais(t)).toContain('Salvar');
    expect(mais(t)).toContain('Sair');
    expect(mais(t)).not.toContain('Sair e continuar depois');
  });

  it('em rascunho nada muda: sem "Salvar" e com "Sair e continuar depois"', () => {
    const t = montar({ id: '7' });

    expect(mais(t)).not.toContain('Salvar');
    expect(mais(t)).toContain('Sair e continuar depois');
  });

  it('"Salvar" no passo 1 grava o nome, avisa e fica no passo', () => {
    const t = emQuem();
    mudarNome(t);

    t.c.salvar();

    expect(t.api.updateFicha).toHaveBeenCalledWith(7, expect.objectContaining({ nome: 'Bia' }));
    expect(t.toast.success).toHaveBeenCalledWith('Alterações salvas.');
    expect(t.c.passo()).toBe(1);
  });

  it('"Salvar" sem mudança não grava nem diz que salvou', () => {
    const t = emQuem();

    t.c.salvar();

    expect(t.api.updateFicha).not.toHaveBeenCalled();
    expect(t.toast.success).not.toHaveBeenCalled();
    expect(t.toast.info).toHaveBeenCalledWith('Nada para salvar.');
  });

  it('"Salvar" sem nome não grava e mostra o campo', () => {
    const t = emQuem();
    mudarNome(t, '');

    t.c.salvar();

    expect(t.api.updateFicha).not.toHaveBeenCalled();
    expect(t.toast.success).not.toHaveBeenCalled();
    expect(t.c.mostrarErros()).toBe(true);
  });

  it('"Próximo" com mudança grava e diz que gravou', () => {
    const t = emQuem();
    mudarNome(t);

    t.c.avancar();

    expect(t.c.passo()).toBe(2);
    expect(t.toast.success).toHaveBeenCalledWith('Alterações salvas.');
  });

  it('"Próximo" sem mudança não avisa nada', () => {
    const t = emQuem();

    t.c.avancar();

    expect(t.c.passo()).toBe(2);
    expect(t.toast.success).not.toHaveBeenCalled();
  });

  const mudarAtributo = (t: ReturnType<typeof montar>) =>
    t.c.atributos.itens.update((l) => l.map((a, i) => (i === 0 ? { ...a, base: 1 } : a)));

  it('"Voltar" com mudança pergunta antes e não grava', () => {
    const t = editar();
    mudarAtributo(t);

    t.c.voltar();

    expect(t.c.confirmacao()).toBeTruthy();
    expect(t.c.perguntaDeEdicao()).toBe('voltar');
    expect(t.c.passo()).toBe(2);
    expect(t.api.atualizarAtributos).not.toHaveBeenCalled();
  });

  it.each([
    ['salvar', 1, 1, 1],
    ['descartar', 1, 0, 3],
    ['continuar', 2, 0, 1],
  ] as const)('respondendo "%s" ao voltar', (resposta, passo, gravacoes, base) => {
    const t = editar();
    mudarAtributo(t);
    t.c.voltar();

    t.c.responderEdicao(resposta);

    expect(t.c.confirmacao()).toBeNull();
    expect(t.c.passo()).toBe(passo);
    expect(t.api.atualizarAtributos).toHaveBeenCalledTimes(gravacoes);
    expect(t.c.atributos.itens()[0].base).toBe(base);
  });

  it('descartar devolve o nome gravado', async () => {
    const t = emQuem();
    mudarNome(t);

    const saida = t.c.podeSair();
    t.c.responderEdicao('descartar');

    expect(await saida).toBe(true);
    expect(t.c.formPasso1().nome).toBe('Aria');
    expect(t.api.updateFicha).not.toHaveBeenCalled();
  });

  it.each([
    ['salvar', true, 1],
    ['descartar', true, 0],
    ['continuar', false, 0],
  ] as const)('sair com mudança pergunta; "%s"', async (resposta, sai, gravacoes) => {
    const t = emQuem();
    mudarNome(t);

    const saida = t.c.podeSair();
    expect(t.c.perguntaDeEdicao()).toBe('sair');
    expect(t.api.updateFicha).not.toHaveBeenCalled();
    t.c.responderEdicao(resposta);

    expect(await saida).toBe(sai);
    expect(t.api.updateFicha).toHaveBeenCalledTimes(gravacoes);
  });

  it('sair sem mudança não pergunta', () => {
    const t = emQuem();

    expect(t.c.podeSair()).toBe(true);
    expect(t.c.confirmacao()).toBeNull();
  });

  it('o "voltar" do navegador para um passo anterior também pergunta', () => {
    const t = editar();
    mudarAtributo(t);

    t.c['aoNavegarNoHistorico']('/jogador/fichas/criar?fichaId=7&passo=1');
    // A chegada do "avançar" que repõe o passo: só então a pergunta abre
    t.c['aoNavegarNoHistorico']('/jogador/fichas/criar?fichaId=7&passo=2');

    expect(t.c.perguntaDeEdicao()).toBe('voltar');
    expect(t.c.passo()).toBe(2);
    expect(t.api.atualizarAtributos).not.toHaveBeenCalled();
    t.c.responderEdicao('descartar');
    expect(t.c.passo()).toBe(1);
  });

  it('fechar a pergunta no "X" é continuar aqui', async () => {
    const t = emQuem();
    mudarNome(t);

    const saida = t.c.podeSair();
    t.c.responder(false);

    expect(await saida).toBe(false);
    expect(t.c.formPasso1().nome).toBe('Bia');
  });
});

describe('FichaWizardComponent: ficha encerrada e pontos presos (FE-241)', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => TestBed.resetTestingModule());

  it.each(['MORTA', 'ABANDONADA'])('jogador em ficha %s volta para a ficha, com aviso', (status) => {
    const t = montar({ id: '7', ficha: { status } as never });

    expect(t.navegar).toHaveBeenCalledWith(['/jogador', 'fichas', 7], { replaceUrl: true });
    expect(t.toast.warning).toHaveBeenCalledWith('Este personagem não recebe mais mudanças.', 'Atenção');
    expect(t.c.formPasso1().nome).toBe('');
  });

  it('o Mestre abre a criação da ficha morta como antes', () => {
    const t = montar({ id: '7', mestre: true, ficha: { status: 'MORTA' } as never });

    expect(t.navegar).not.toHaveBeenCalled();
    expect(t.c.formPasso1().nome).not.toBe('');
  });

  const gravados = (o: Opcoes) => {
    const { c } = montar(o);
    c.irPara(2);
    c.irPara(3);
    return { atributos: c.gravadosDeAtributo(), aptidoes: c.gravadosDeAptidao() };
  };

  it('regra desligada, ficha ativa, jogador: o gravado é o mínimo', () => {
    const t = gravados({ id: '7', redistribui: false, ficha: { status: 'ATIVA' } as never });

    expect([...t.aptidoes!]).toEqual([[9, 2]]);
    expect(t.atributos?.size).toBe(2);
  });

  it('pontos presos e passou do total: o aviso manda ao Mestre, menos nas vantagens', () => {
    const { c } = montar({ id: '7', redistribui: false, ficha: { status: 'ATIVA' } as never });
    c.irPara(2);
    (c.atributos as unknown as { restantes: () => number }).restantes = () => -2;
    expect(c.excessos().map((e) => e.texto)).toContain('Passou 2 pontos de atributo. O que já estava salvo, só o Mestre tira.');
  });

  it.each([
    ['rascunho', { redistribui: false, ficha: { status: 'RASCUNHO' } as never }],
    ['o Mestre', { redistribui: false, mestre: true, ficha: { status: 'ATIVA' } as never }],
    ['a regra ligada', { redistribui: true, ficha: { status: 'ATIVA' } as never }],
  ])('%s redistribui como antes', (_caso, o) => {
    const t = gravados({ id: '7', ...o });

    expect(t.atributos).toBeNull();
    expect(t.aptidoes).toBeNull();
  });
});
