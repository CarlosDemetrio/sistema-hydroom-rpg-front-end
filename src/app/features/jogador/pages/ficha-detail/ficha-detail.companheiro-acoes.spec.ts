/** Criar, editar, duplicar, excluir e marcar (FE-141): o que a ficha faz por um companheiro. */
import { NgTemplateOutlet } from '@angular/common';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TabsModule } from 'primeng/tabs';
import { vi } from 'vitest';

import { FichaDetailComponent } from './ficha-detail.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

interface Opcoes {
  ficha?: Record<string, unknown>;
  mestre?: boolean;
  largo?: boolean;
  parte?: string;
  celular?: boolean;
  resumo?: Record<string, unknown>;
  aba?: string;
  companheiros?: Record<string, unknown>[] | 'falha';
}

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

async function montar(o: Opcoes = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Nara', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...o.ficha };
  const resumo = { pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0, ...o.resumo };
  const api = {
    getAparencia: vi.fn(() => of({})),
    getFichaResumo: vi.fn(() => of(resumo)),
    listCompanheiros: vi.fn(() => o.companheiros === 'falha'
      ? throwError(() => ({ status: 500 }))
      : of(o.companheiros ?? [])),
  };

  TestBed.overrideComponent(FichaDetailComponent, {
    set: { imports: [FormsModule, NgTemplateOutlet, InputNumberModule, InputTextModule, SelectButtonModule, TabsModule], schemas: [NO_ERRORS_SCHEMA] },
  });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FichasApiService, useValue: api },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), adiantar: vi.fn(), descartarAdiantado: vi.fn() } },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: signal({ id: '1' }), getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: { meuStatus: () => of(null) } },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10, availableGames: () => [] } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => !!o.mestre, contextOptions: () => [], selecionar: vi.fn() } },
      { provide: ToastService, useValue: { levelUp: vi.fn() } },
      { provide: TelaCelular, useValue: {
        celular: signal(!!o.celular), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(!!o.largo),
      } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/jogador/fichas/1' } },
      { provide: ActivatedRoute, useValue: {
        paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })),
        snapshot: { queryParamMap: convertToParamMap({ aba: o.aba ?? 'ficha', ...(o.parte && { parte: o.parte }) }) },
      } },
    ],
  });

  const negocio = TestBed.inject(FichaBusinessService);
  vi.spyOn(negocio, 'ehMestreNoJogo').mockReturnValue(!!o.mestre);
  vi.spyOn(negocio, 'canEdit').mockReturnValue(true);
  vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(of({ ficha, resumo }) as never);
  const atributos = vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([]));
  vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));

  const fixture = TestBed.createComponent(FichaDetailComponent);
  const assentar = async () => {
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable(); // as habilidades vêm num @defer
    fixture.detectChanges();
  };
  await assentar();
  const el = fixture.nativeElement as HTMLElement;
  const navegar = vi.mocked(TestBed.inject(Router).navigate);
  const filho = (tag: string) => el.querySelector(tag) as unknown as Record<string, unknown>;
  return { fixture, el, api, navegar, filho, atributos };
}

const IRIS = { nome: 'Íris', donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia' };
const FENRIR = { id: 8, nome: 'Fenrir', tipoCompanheiro: 'Lobo', donoFichaId: 1, status: 'ATIVA' };

async function acoes(o: Opcoes = {}) {
  const t = await montar(o);
  const tela = t.fixture.componentInstance;
  const confirmacao = t.fixture.debugElement.injector.get(ConfirmationService);
  const confirm = vi.spyOn(confirmacao, 'confirm').mockImplementation((() => confirmacao) as never);
  const pergunta = () => (confirm.mock.calls.at(-1)![0] as { message: string }).message;
  const cabecalho = () => t.filho('app-ficha-header');
  const texto = () => t.el.textContent ?? '';
  return { ...t, tela, pergunta, confirm, cabecalho, texto };
}

describe('Novo companheiro e Editar (FE-141)', () => {
  it('o Mestre numa ficha ativa pode criar', async () => {
    const t = await acoes({ mestre: true });
    expect(t.cabecalho()['podeCriarCompanheiro']).toBe(true);
  });

  it('(FE-142) com Companheiros desligado nas regras, o Mestre não vê "Novo companheiro"', async () => {
    const ligada = vi.spyOn(PartesJogoService.prototype, 'ligada').mockImplementation((parte) => parte !== 'COMPANHEIROS');
    const t = await acoes({ mestre: true });
    expect(t.cabecalho()['podeCriarCompanheiro']).toBe(false);
    ligada.mockRestore();
  });

  it.each([
    ['desligada', (p: string) => p !== 'COMPANHEIROS', false],
    ['ligada', () => true, true],
  ])('(FE-143) parte %s: o companheiro pode ser duplicado = %#', async (_caso, ligada, pode) => {
    const espia = vi.spyOn(PartesJogoService.prototype, 'ligada').mockImplementation(ligada);
    const t = await acoes({ mestre: true, ficha: IRIS });
    expect(t.cabecalho()['podeDuplicar']).toBe(pode);
    espia.mockRestore();
  });

  it.each([['XP_PROPRIO', true], ['NIVEL_DO_DONO', false]] as const)(
    '(FE-143) evolução %s: o cabeçalho sabe que o companheiro recebe XP = %s', async (evolucao, recebe) => {
      const espia = vi.spyOn(PartesJogoService.prototype, 'evolucaoCompanheiro').mockReturnValue(evolucao);
      const t = await acoes({ mestre: true, ficha: IRIS });
      expect(t.cabecalho()['xpProprio']).toBe(recebe);
      espia.mockRestore();
    });

  it.each([
    ['jogador', { mestre: false }],
    ['rascunho', { mestre: true, ficha: { status: 'RASCUNHO' } }],
    ['ficha morta', { mestre: true, ficha: { status: 'MORTA' } }],
    ['companheiro', { mestre: true, ficha: IRIS }],
  ])('sem "Novo companheiro": %s', async (_caso, opcoes) => {
    const t = await acoes(opcoes);
    expect(t.cabecalho()['podeCriarCompanheiro']).toBe(false);
  });

  it('Editar num companheiro abre o diálogo, não o assistente', async () => {
    const t = await acoes({ mestre: true, ficha: IRIS });
    t.navegar.mockClear();
    t.tela['irParaEdicao']();
    t.fixture.detectChanges();
    expect(t.navegar).not.toHaveBeenCalled();
    expect(t.tela['dialogoCompanheiro']()).toBe('editar');
    expect(t.el.querySelector('app-companheiro-dialogo')).not.toBeNull();
  });

  it('Editar num personagem continua indo ao assistente', async () => {
    const t = await acoes({ mestre: true });
    t.tela['irParaEdicao']();
    expect(t.navegar).toHaveBeenLastCalledWith(['/mestre', 'fichas', 1, 'edit']);
  });

  it('depois de criar, abre a ficha dele', async () => {
    const t = await acoes({ mestre: true });
    t.tela['dialogoCompanheiro'].set('novo');
    t.tela['companheiroCriado'](9);
    expect(t.navegar).toHaveBeenLastCalledWith(['/mestre', 'fichas', 9]);
    expect(t.tela['dialogoCompanheiro']()).toBeNull();
  });
});

describe('Duplicar (FE-141)', () => {
  it('só o Mestre duplica um companheiro, com o nome sugerido "Íris 2"', async () => {
    expect((await acoes({ mestre: false, ficha: IRIS })).cabecalho()['podeDuplicar']).toBe(false);
    TestBed.resetTestingModule();
    const t = await acoes({ mestre: true, ficha: IRIS });
    expect(t.cabecalho()['podeDuplicar']).toBe(true);
    t.tela['abrirDuplicar']();
    expect(t.tela['novoNomeDuplicar']()).toBe('Íris 2');
  });

  it('num personagem com companheiros a janela avisa que eles não vão', async () => {
    const t = await acoes({ mestre: true, companheiros: [FENRIR] });
    t.tela['abrirDuplicar']();
    t.fixture.detectChanges();
    expect(t.tela['novoNomeDuplicar']()).toBe('');
    expect(t.api.listCompanheiros).toHaveBeenCalledWith(10, 1);
    expect(t.texto()).toContain('Não vão: imagens, anotações e companheiros.');
  });

  it('sem companheiro, a janela fica como era', async () => {
    const t = await acoes({ mestre: true });
    t.tela['abrirDuplicar']();
    t.fixture.detectChanges();
    expect(t.texto()).toContain('Não vão: imagens, anotações.');
    expect(t.texto()).not.toContain('e companheiros');
  });

  it('a janela diz tudo o que a cópia leva', async () => {
    const t = await acoes({ mestre: true });
    t.tela['abrirDuplicar']();
    t.fixture.detectChanges();
    const texto = t.texto().replace(/\s+/g, ' ');
    expect(texto).toContain('A cópia começa como rascunho e leva:');
    expect(texto).toContain('nível, XP, renascimentos e ascensões');
    expect(texto).toContain('atributos, aptidões, vantagens e habilidades');
    expect(texto).toContain('itens, dinheiro, títulos e dados de prospecção');
    expect(texto).toContain('aparência e descrição');
    expect(texto).not.toContain('Itens que só o Mestre entrega');
  });

  it('com renascimento desligado não cita renascimentos; só o jogador lê a frase do Mestre', async () => {
    const ligada = vi.spyOn(PartesJogoService.prototype, 'ligada').mockImplementation((parte) => parte !== 'RENASCIMENTO');
    const t = await acoes({ mestre: false });
    t.tela['abrirDuplicar']();
    t.fixture.detectChanges();
    expect(t.texto()).toContain('nível, XP');
    expect(t.texto()).not.toContain('renascimentos');
    expect(t.texto()).toContain('Itens que só o Mestre entrega também não vão.');
    ligada.mockRestore();
  });
});

describe('Excluir NPC (FE-141)', () => {
  const npc = { isNpc: true, nome: 'Ogro' };

  it('com companheiros, a pergunta cita os nomes', async () => {
    const t = await acoes({ mestre: true, ficha: npc, companheiros: [FENRIR] });
    t.tela['abrirConfirmacaoDeletar']();
    expect(t.pergunta()).toBe('Excluir Ogro e os companheiros dele (Fenrir)? Não dá para desfazer.');
  });

  it('sem companheiro, a pergunta continua a mesma', async () => {
    const t = await acoes({ mestre: true, ficha: npc });
    t.tela['abrirConfirmacaoDeletar']();
    expect(t.pergunta()).toBe('Excluir a ficha "Ogro"? Não dá para desfazer.');
  });

  it('se a lista não carrega, avisa que pode haver', async () => {
    const t = await acoes({ mestre: true, ficha: npc, companheiros: 'falha' });
    t.tela['abrirConfirmacaoDeletar']();
    expect(t.pergunta()).toBe('Excluir Ogro e os companheiros dele, se houver? Não dá para desfazer.');
  });
});

describe('Marcar como morto (FE-141)', () => {
  it('no dono com companheiros em jogo, avisa que eles continuam', async () => {
    const t = await acoes({ mestre: true, companheiros: [FENRIR] });
    t.tela['abrirConfirmacaoStatus']('MORTA');
    expect(t.pergunta()).toContain('Os companheiros dele continuam em jogo.');
  });

  it.each([
    ['sem companheiro', { mestre: true }],
    ['só com companheiro morto', { mestre: true, companheiros: [{ ...FENRIR, status: 'MORTA' }] }],
    ['num companheiro', { mestre: true, ficha: IRIS }],
  ])('a pergunta de sempre: %s', async (_caso, opcoes) => {
    const t = await acoes(opcoes);
    t.tela['abrirConfirmacaoStatus']('MORTA');
    expect(t.pergunta()).toMatch(/A ficha continua guardada\.$/);
  });
});
