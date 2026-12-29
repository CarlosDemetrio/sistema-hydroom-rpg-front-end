/** Painel da sessão: renderiza o template de verdade. */
import { Component, Input, Output, signal, EventEmitter } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { EMPTY, of, Subject, throwError, Observable } from 'rxjs';
import { vi } from 'vitest';

import { SessaoApiService } from '@core/services/api/sessao-api.service';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { Cena, GrupoNpc } from '@core/models/cena.model';
import { DashboardMestreComponent } from './dashboard-mestre.component';
import { MesaNoPainelComponent } from './mesa-no-painel.component';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { BarraDeCenasComponent } from '../../components/cena/barra-de-cenas.component';
import { PainelLeituraService } from './painel-leitura.service';
import { FilaSessaoService } from '../../../jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { PainelDinheiroComponent } from './painel-dinheiro.component';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ligarCarteira } from '../../../jogador/pages/ficha-detail/components/carteira/carteira.testing';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { ProspeccaoApiService } from '@core/services/api/prospeccao.api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { Ficha, FichaEstadoCombate, FichaResumo } from '@core/models';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { BonusDaFichaComponent } from '@shared/components/parcelas/bonus-da-ficha.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { VantagensDaFichaComponent } from '@shared/components/parcelas/vantagens-da-ficha.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { ContaComDadoComponent } from '@shared/components/parcelas/conta-com-dado.component';
import { TabelaDoDadoComponent } from '@shared/components/parcelas/tabela-do-dado.component';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

// JIT: sem isto o pai não passa valores aos input() das peças
for (const nome of ['escolher', 'mudou', 'mover']) Output(nome)(BarraDeCenasComponent.prototype, nome);
registrarInputs(BarraDeCenasComponent, ['jogoId', 'cenas', 'ativa', 'marcados']);
registrarInputs(FotoUsuarioComponent, ['nome', 'foto', 'tamanho']);


// JIT não enxerga input(): sem isto o vazio não recebe o texto do pai
for (const nome of ['icon', 'message', 'description', 'actionLabel']) {
  Input({ isSignal: true, alias: nome } as Input)(EmptyStateComponent.prototype, nome);
}

// JIT: as peças dos bônus usam input() e output()
for (const [peca, entradas] of [
  [BonusDaFichaComponent, ['resumo', 'jogoId', 'vantagens']], [NumeroDeTesteComponent, ['nome', 'valor', 'dado', 'compacto']],
  [VantagensDaFichaComponent, ['lista']], [GavetaDaContaComponent, ['conta', 'dado', 'de', 'daFicha', 'jogoId', 'comLigacao']],
  [ContaComDadoComponent, ['conta', 'dado', 'de', 'daFicha', 'jogoId']], [TabelaDoDadoComponent, ['bonus', 'faces', 'daFicha', 'chave', 'semFrase', 'marcada']],
  [ParcelasComponent, ['parcelas', 'total']],
] as [{ prototype: object }, string[]][]) {
  for (const nome of entradas) Input({ isSignal: true, alias: nome } as Input)(peca.prototype, nome);
}
Output()(NumeroDeTesteComponent.prototype, 'abrir');
for (const nome of ['abrir', 'lerVantagens']) Output()(BonusDaFichaComponent.prototype, nome);
Output()(GavetaDaContaComponent.prototype, 'fechar');

ligarCarteira();
for (const nome of ['moedas', 'alvos']) {
  Input({ isSignal: true, alias: nome } as Input)(PainelDinheiroComponent.prototype, nome);
}
for (const nome of ['fechar', 'resultado']) Output(nome)(PainelDinheiroComponent.prototype, nome);

@Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
class BarraStub {
  @Input() principal!: AcaoBarra;
  @Input() secundaria?: AcaoBarra | null;
  @Input() mais: AcaoBarra[] = [];
}

@Component({ selector: 'app-mesa-no-painel', standalone: true, template: 'mesa do jogo {{ jogoId }} com {{ fichas.length }}' })
class MesaStub {
  @Input() jogoId!: number;
  @Input() fichas: Ficha[] = [];
  @Input() marcados: number[] = [];
  @Output() danoGravado = new EventEmitter<number>();
}

function ficha(id: number, nome: string, extra: Partial<Ficha> = {}): Ficha {
  return {
    id, jogoId: 10, nome, jogadorId: 40 + id, nivel: 2, xp: 1000, isNpc: false, status: 'ATIVA',
    ...extra,
  } as Ficha;
}

function resumo(id: number, extra: Partial<FichaResumo> = {}): FichaResumo {
  return {
    id, nivel: 2, xp: 1000, vidaAtual: 14, vidaTotal: 18, essenciaAtual: 3, essenciaTotal: 4, bonusTotais: {},
    ...extra,
  } as FichaResumo;
}

const erro = (status = 0) => throwError(() => ({ status }));

/** Relógio de mão: o ciclo de 30 s e o "agora" andam quando o teste manda */
function relogio() {
  let agora = new Date(2026, 11, 24, 21, 14).getTime();
  vi.spyOn(Date, 'now').mockImplementation(() => agora);
  const original = window.setInterval.bind(window);
  let ciclo: (() => void) | undefined;
  vi.spyOn(window, 'setInterval').mockImplementation(((fn: () => void, ms?: number) => {
    if (ms !== 30_000) return original(fn, ms);
    ciclo = fn;
    return 0;
  }) as typeof window.setInterval);
  return {
    passar: (segundos: number) => (agora += segundos * 1000),
    ciclo: () => {
      agora += 30_000;
      ciclo!();
    },
  };
}

/** Observador de tela falso: o teste diz o que está à vista */
function observador() {
  const alvos = new Map<Element, IntersectionObserverCallback>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly avisar: IntersectionObserverCallback) {}
      observe(alvo: Element) {
        alvos.set(alvo, this.avisar);
      }
      disconnect() {
        for (const [alvo, avisar] of alvos) if (avisar === this.avisar) alvos.delete(alvo);
      }
    },
  );
  return (nome: string, visivel: boolean) => {
    const [alvo, avisar] = [...alvos].find(([a]) => a.getAttribute('aria-label') === nome)!;
    avisar([{ isIntersecting: visivel, target: alvo } as IntersectionObserverEntry], {} as IntersectionObserver);
  };
}

interface Opcoes {
  /** A parte "Mesa online"; sem isto, desligada */
  mesa?: 'fechada' | 'aberta';
  devolve?: boolean;
  motivo?: string;
  /** Fichas que já renasceram */
  renascidos?: number[];
  desligadas?: string[];
  /** O GET da sessão; sem isto vem sem `temRenascido`, como num servidor mais antigo */
  sessao?: Observable<unknown>;
  moedas?: { id: number; nome: string; cor: string; ordemExibicao: number }[];
  fichas?: Ficha[];
  npcs?: Ficha[];
  companheiros?: Ficha[];
  /** Status com que a leitura dos companheiros falha */
  erroCompanheiros?: number;
  xpProprio?: boolean;
  celular?: boolean;
  semJogo?: boolean;
  /** Quem abre a tela é o Mestre do jogo da ficha */
  mestre?: boolean;
  combate?: Partial<FichaEstadoCombate>;
  ativas?: { fichaId: number; condicoes: object[] }[];
  semCondicoes?: boolean;
  recupera?: boolean;
  /** NPCs em cena; sem isto, todos */
  emCena?: number[];
  grupos?: GrupoNpc[];
  erroCena?: boolean;
  cenas?: { id: number; nome: string; fichaIds: number[] }[];
}

async function montar(opcoes: Opcoes = {}) {
  const fichas = opcoes.fichas ?? [ficha(1, 'Aria'), ficha(2, 'Bruno')];
  const npcs = opcoes.npcs ?? [];
  const companheiros = opcoes.companheiros ?? [];
  const servidor = new Map([...fichas, ...npcs, ...companheiros].map((f) => [f.id, resumo(f.id)]));
  for (const id of opcoes.renascidos ?? []) {
    servidor.set(id, { ...servidor.get(id)!, renascimento: {
      renascimentos: 1, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: null,
    } });
  }
  const somar = (id: number, xp: number) => {
    const atual = servidor.get(id)!;
    const total = atual.xp + xp;
    const novo = { ...atual, xp: total, nivel: total >= 1100 ? 3 : atual.nivel };
    servidor.set(id, novo);
    return of(novo);
  };

  const fichasApi = {
    listVantagens: vi.fn(() => of([
      { id: 1, vantagemConfigId: 1, nomeVantagem: 'Escudo', nivelAtual: 2, nivelMaximo: 3, tipoVantagem: 'VANTAGEM' },
      { id: 2, vantagemConfigId: 2, nomeVantagem: 'Rei', nivelAtual: 1, nivelMaximo: 1, tipoVantagem: 'TITULO' },
    ])),
    listConfigVantagens: vi.fn(() => of([])),
    listFichas: vi.fn(() => of(fichas)),
    listNpcs: vi.fn(() => of(npcs)),
    listCompanheiros: vi.fn((_jogo: number): Observable<Ficha[]> =>
      opcoes.erroCompanheiros === undefined ? of(companheiros) : erro(opcoes.erroCompanheiros)),
    getFichaResumo: vi.fn((id: number) => of(servidor.get(id)!)),
    getEstadoCombate: vi.fn(() => of({ membros: [], ...opcoes.combate } as unknown as FichaEstadoCombate)),
    concederXp: vi.fn(somar),
    listCondicoesAtivas: vi.fn(() => of(opcoes.ativas ?? [])),
    listCondicoes: vi.fn(() => of([
      { id: 2, nome: 'Caído', cor: '#8D6E63', duracaoTipo: 'ATE_RETIRAR', duracaoRodadas: null, efeitos: [] },
    ])),
    aplicarCondicaoEmLote: vi.fn((_jogo: number, p: { fichaIds: number[] }) =>
      of(p.fichaIds.map((fichaId) => ({ fichaId, motivo: fichaId === 2 ? 'Só em personagem em jogo.' : null })))),
    avancarRodada: vi.fn(),
  };
  const fila = {
    estado: signal({ vidaAtual: 14 }), erroLeitura: signal(false), situacao: signal('parada'), pendentes: signal(0), mensagem: signal(''),
    recusas: signal([]), versao: signal(0), definirFicha: vi.fn(), lerRegras: vi.fn(), ler: vi.fn(),
    tentarAgora: vi.fn(), aplicar: vi.fn(),
  };
  const filas = { abrir: vi.fn(() => fila) };
  const jogosApi = {
    listParticipantes: vi.fn(() =>
      of([
        { id: 5, usuarioId: 99, nomeUsuario: 'Ana', role: 'JOGADOR', status: 'PENDENTE' },
        { id: 6, usuarioId: 41, nomeUsuario: 'Carla', role: 'JOGADOR', status: 'APROVADO' },
      ]),
    ),
    aprovarParticipante: vi.fn(() => of({})),
    rejeitarParticipante: vi.fn(() => of({})),
  };
  const prospeccaoApi = {
    listarPendentesJogo: vi.fn(() =>
      of([{ usoId: 7, fichaId: 1, personagemNome: 'Aria', dadoNome: '1 d6', devolve: opcoes.devolve, motivo: opcoes.motivo }]),
    ),
    confirmar: vi.fn(() => of({})),
    reverter: vi.fn(() => of({})),
  };
  const jogoId = signal<number | null>(opcoes.semJogo ? null : 10);
  const fichaItens = {
    agir: vi.fn((_ficha: number, _acao: unknown) => of({ estado: { membros: [] }, resultados: [] })),
  };

  const montarCena = (ids: number[]): Cena => ({
    npcs: npcs.filter((n) => ids.includes(n.id)).map((n) => ({
      fichaId: n.id, nome: n.nome, vidaAtual: 10, vidaTotal: 20, dePe: true,
    })),
    grupos: opcoes.grupos ?? [],
  });
  const naCena = opcoes.emCena ?? npcs.map((n) => n.id);
  const cenaApi = {
    cenas: vi.fn((_jogo: number) => of({ cenas: opcoes.cenas ?? [] })),
    criarCena: vi.fn((_jogo: number, _nome: string) => of({ cenas: opcoes.cenas ?? [] })),
    mover: vi.fn((_jogo: number, _ids: number[], _cena: number | null) => of({ cenas: opcoes.cenas ?? [] })),
    ler: vi.fn((): Observable<Cena> => (opcoes.erroCena ? erro(500) : of(montarCena(naCena)))),
    porNpcs: vi.fn((_jogo: number, ids: number[], entra: boolean) =>
      of(montarCena(entra ? [...naCena, ...ids] : naCena.filter((id) => !ids.includes(id))))),
    porGrupo: vi.fn(() => of(montarCena([]))),
  };

  const sessaoApi = { buscar: vi.fn(() => opcoes.sessao ?? of({})), encerrar: vi.fn(), reabrir: vi.fn() };

  const mesaAberta = signal(opcoes.mesa === 'aberta');
  const mesaMudou = vi.fn((_jogo: number, aberta: boolean) => mesaAberta.set(aberta));
  const mesaApi = { abrir: vi.fn(() => of({ aberta: true })) };

  const tela = await render(DashboardMestreComponent, {
    deferBlockBehavior: DeferBlockBehavior.Playthrough,
    configureTestBed: (tb) =>
      tb.overrideComponent(DashboardMestreComponent, {
        remove: { imports: [BarraAcoesComponent, MesaNoPainelComponent] },
        add: { imports: [BarraStub, MesaStub] },
      }),
    providers: [
      provideRouter([]),
      { provide: TelaCelular, useValue: { celular: signal(!!opcoes.celular), deitado: signal(false) } },
      { provide: FichasApiService, useValue: fichasApi },
      { provide: FilaSessaoService, useValue: filas },
      { provide: MesaApiService, useValue: mesaApi },
      { provide: PartesJogoService, useValue: { ligada: (p: string) => p === 'MESA_ONLINE' ? !!opcoes.mesa : !opcoes.semCondicoes && !opcoes.desligadas?.includes(p), mesaAberta: () => !!opcoes.mesa && mesaAberta(), mesaMudou, reler: vi.fn(), subirRecupera: () => !!opcoes.recupera, dadoDosTestes: () => 20, evolucaoCompanheiro: () => (opcoes.xpProprio ? 'XP_PROPRIO' : 'NIVEL_DO_DONO') } },
      { provide: JogosApiService, useValue: jogosApi },
      { provide: ProspeccaoApiService, useValue: prospeccaoApi },
      { provide: CarteiraApiService, useValue: {
        moedas: vi.fn(() => of(opcoes.moedas ?? [])),
        movimentar: vi.fn(() => of({ moedas: [], podeEditar: true })),
      } },
      {
        provide: PainelLeituraService,
        useValue: {
          ...fichasApi,
          listParticipantes: jogosApi.listParticipantes,
          listarPendentesJogo: prospeccaoApi.listarPendentesJogo,
        },
      },
      {
        provide: CurrentGameService,
        useValue: {
          currentGameId: jogoId,
          currentGame: signal({ id: 10, nome: 'Klayrah' }),
        },
      },
      // O p-toast do "Desfazer" assina os dois canais
      { provide: MessageService, useValue: { add: vi.fn(), clear: vi.fn(), messageObserver: EMPTY, clearObserver: EMPTY } },
      { provide: FichaItemService, useValue: fichaItens },
      { provide: SessaoApiService, useValue: sessaoApi },
      { provide: CenaApiService, useValue: cenaApi },
      { provide: FichaBusinessService, useValue: { ligaNaConfiguracao: () => opcoes.mestre ?? true } },
    ],
  });

  const assentar = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
    tela.fixture.detectChanges();
  };
  await assentar();

  const barra = () => tela.fixture.debugElement.query(By.directive(BarraStub))?.componentInstance as BarraStub | undefined;
  const tocar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await assentar();
  };
  const darXp = async (valor: number) => {
    tela.fixture.componentInstance.valorXp.set(valor);
    await tocar(/^Dar XP$/);
  };
  const marcar = async (nome: string) => {
    fireEvent.click(screen.getByRole('checkbox', { name: nome }));
    await assentar();
  };
  const linha = (nome: string) => screen.getByRole('listitem', { name: nome });

  return { ...tela, mesaApi, mesaMudou, cenaApi, sessaoApi, fichaItens, fila, filas, fichasApi, jogosApi, prospeccaoApi, servidor, somar, assentar, barra, tocar, darXp, marcar, linha, jogoId };
}

describe('DashboardMestreComponent', () => {
  beforeAll(() => prepararAjuda());
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('(FE-218A) mesa online', () => {
    const mesa = () => document.querySelector('app-mesa-no-painel');

    it('parte desligada: nenhuma ação, nenhuma coluna e nenhum pedido à mesa', async () => {
      const t = await montar({ celular: true });
      expect(mesa()).toBeNull();
      expect(t.container.textContent).not.toMatch(/mesa online/i);
      expect(t.barra()!.mais.map((a) => a.id)).not.toContain('mesa');
      expect(t.container.querySelector('.lado')).toBeNull();
      expect(t.mesaApi.abrir).not.toHaveBeenCalled();
    });

    it('ligada e fechada: só a ação, que pergunta antes de abrir', async () => {
      const t = await montar({ mesa: 'fechada' });
      expect(mesa()).toBeNull();

      await t.tocar('Abrir mesa online');
      expect(t.mesaApi.abrir).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain('Os jogadores recebem o convite na ficha. Nada muda na ficha deles.');

      await t.tocar('Abrir mesa');
      expect(t.mesaApi.abrir).toHaveBeenCalledExactlyOnceWith(10);
      expect(t.mesaMudou).toHaveBeenCalledWith(10, true);
      expect(mesa()).not.toBeNull();
    });

    it('aberta: a coluna recebe o jogo e as fichas, e "Abrir" some', async () => {
      await montar({ mesa: 'aberta' });
      await vi.waitFor(() => expect(mesa()?.textContent).toBe('mesa do jogo 10 com 2'));
      // Na coluna, a mesa não passa na frente de "Esperando você"
      expect(mesa()!.classList).toContain('lg:flex-order-2');
      expect(screen.queryByRole('button', { name: 'Abrir mesa online' })).toBeNull();
    });

    it('no celular, abrir a mesa entra no "Mais" e o resto da barra não muda', async () => {
      const antes = await montar({ celular: true });
      const barra = antes.barra()!;
      const [principal, secundaria] = [barra.principal.id, barra.secundaria?.id];

      TestBed.resetTestingModule();
      const t = await montar({ celular: true, mesa: 'fechada' });
      expect(t.barra()!.principal.id).toBe(principal);
      expect(t.barra()!.secundaria?.id).toBe(secundaria);
      expect(t.barra()!.mais.map((a) => a.id)).toContain('mesa');
      expect(screen.queryByRole('button', { name: 'Abrir mesa online' })).toBeNull();
    });

    it('a mesa recebe os selecionados e, depois do dano, o Painel relê a linha', async () => {
      const t = await montar({ mesa: 'aberta' });
      await vi.waitFor(() => expect(mesa()).not.toBeNull());
      const stub = () => t.fixture.debugElement.query(By.directive(MesaStub)).componentInstance as MesaStub;
      t.fixture.componentInstance['marcar'](1, true);
      await t.assentar();
      expect(stub().marcados).toEqual([1]);

      t.fichasApi.getFichaResumo.mockClear();
      stub().danoGravado.emit(2);
      await t.assentar();
      expect(t.fichasApi.getFichaResumo).toHaveBeenCalledExactlyOnceWith(2);
    });
  });

  it('ao dar 100 XP à primeira de 2 fichas, só o resumo dela é relido e a linha mostra o novo nível', async () => {
    const t = await montar();
    t.fichasApi.getFichaResumo.mockClear();

    await t.tocar('Dar XP a Aria');
    await t.darXp(100);

    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(1, 100);
    expect(t.fichasApi.getFichaResumo.mock.calls.every(([id]) => id === 1)).toBe(true);
    expect(t.linha('Aria').textContent).toContain('Subiu para o nível 3');
    expect(t.linha('Aria').textContent).toContain('Nv 3');
    expect(t.linha('Bruno').textContent).toContain('Nv 2');
  });

  it.each([true, false])('(FE-171) a gaveta do bônus recebe se é Mestre do jogo: %s', async (mestre) => {
    const t = await montar({ mestre });
    t.fixture.componentInstance['bonus'].abrirConta(10, { id: 1, nome: 'Aria' }, { tipo: 'BONUS', nome: 'Bloqueio', total: 5, origens: [] });
    await t.assentar();

    const gaveta = t.fixture.debugElement.query(By.directive(GavetaDaContaComponent)).componentInstance as GavetaDaContaComponent;
    expect(gaveta.comLigacao()).toBe(mestre);
  });

  const veneno = (fichaId: number) => ({
    fichaId,
    condicoes: [{ id: fichaId, condicaoId: 1, nome: 'Envenenado', cor: '#2E7D32', duracaoTipo: 'RODADAS',
      rodadasRestantes: 2, acumulos: 1, efeitos: [], danoPorRodada: 1, podeRemover: true }],
  });

  it('condição: etiqueta na linha; parte desligada esconde e não lê', async () => {
    const t = await montar({ ativas: [veneno(1)] });
    expect(t.linha('Aria').textContent).toContain('Envenenado');
    expect(t.linha('Aria').textContent).toContain('2 rodadas');

    TestBed.resetTestingModule();
    const sem = await montar({ ativas: [veneno(1)], semCondicoes: true });
    expect(sem.linha('Aria').textContent).not.toContain('Envenenado');
    expect(sem.fichasApi.listCondicoesAtivas).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Avançar rodada' })).toBeNull();
  });

  it('condição do item na linha diz o item no lugar da duração, e não conta para a rodada', async () => {
    const t = await montar({ ativas: [{ fichaId: 1, condicoes: [{ id: -4, condicaoId: 4, nome: 'Enfurecido', cor: '#C8102E',
      duracaoTipo: 'ATE_RETIRAR', rodadasRestantes: null, acumulos: 1, efeitos: [], danoPorRodada: null,
      podeRemover: false, pelosItens: ['Anel da Força'] }] }] });
    expect(t.linha('Aria').textContent).toContain('Pelo item: Anel da Força. Sai ao desequipar.');
    expect(t.linha('Aria').textContent).not.toContain('até retirar');
    expect(screen.queryByRole('button', { name: 'Avançar rodada' })).toBeNull();
  });

  it('aplicar a 3 com 1 recusada mostra quem não recebeu e o motivo', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria'), ficha(2, 'Bruno'), ficha(3, 'Cora')] });
    await t.marcar('Selecionar todos');
    await t.tocar('Aplicar condição');
    await t.tocar(/^Caído/);
    await t.tocar('Aplicar a 3');

    expect(t.fichasApi.aplicarCondicaoEmLote).toHaveBeenCalledExactlyOnceWith(10, {
      fichaIds: [1, 2, 3], condicaoId: 2, duracaoTipo: 'ATE_RETIRAR', rodadas: null,
    });
    expect(document.body.textContent).toContain('Bruno: Só em personagem em jogo.');
  });

  it('avançar rodada: o reenvio usa o mesmo acaoId, um toque novo usa outro', async () => {
    const t = await montar({ ativas: [veneno(1)] });
    t.fichasApi.avancarRodada.mockReturnValueOnce(erro());
    t.fichasApi.avancarRodada.mockReturnValue(of([{ fichaId: 1, sairam: [], avisos: [] }]));

    await t.tocar('Avançar rodada');
    await t.tocar('Tentar de novo');
    const [primeiro, segundo] = t.fichasApi.avancarRodada.mock.calls.map(([, p]) => p);
    expect(segundo).toEqual(primeiro);
    expect(primeiro.fichaIds).toEqual([1]);
    expect(primeiro.acaoId).toMatch(/^[A-Za-z0-9-]{8,24}$/);

    await t.tocar('Entendi');
    await t.tocar('Avançar rodada');
    expect(t.fichasApi.avancarRodada.mock.calls[2][1].acaoId).not.toBe(primeiro.acaoId);
  });

  it('aviso de dano não aplica sozinho: o Mestre confirma a quantidade', async () => {
    const t = await montar({ ativas: [veneno(1)] });
    t.fichasApi.avancarRodada.mockReturnValue(
      of([{ fichaId: 1, sairam: ['Atordoado'], avisos: ['Envenenado: 1 de dano', 'Sangrando: 4 de dano'] }]));

    await t.tocar('Avançar rodada');
    expect(document.body.textContent).toContain('Saiu: Atordoado');
    expect(t.fila.aplicar).not.toHaveBeenCalled();

    await t.tocar('Aplicar dano em Aria');
    expect(t.fila.aplicar).not.toHaveBeenCalled();
    await t.tocar('Dano de 5');
    expect(t.fila.aplicar).toHaveBeenCalledExactlyOnceWith({ vida: -5 });
  });

  const danoEmDois = () => of([
    { fichaId: 1, sairam: [], avisos: ['Envenenado: 1 de dano'] },
    { fichaId: 2, sairam: ['Sangrando'], avisos: ['Sangrando: 4 de dano'] },
  ]);

  it('fechar a tela de dano volta à lista, e fechar a lista com dano por aplicar pergunta', async () => {
    const t = await montar({ ativas: [veneno(1), veneno(2)] });
    t.fichasApi.avancarRodada.mockReturnValueOnce(danoEmDois());
    await t.tocar('Avançar rodada');
    await t.tocar('Aplicar dano em Aria');
    await t.tocar('Fechar');
    expect(screen.getByRole('button', { name: 'Aplicar dano em Bruno' })).toBeTruthy();
    await t.tocar('Entendi');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await t.assentar();
    expect(screen.getByRole('button', { name: 'Aplicar dano em Bruno' })).toBeTruthy();
    await t.tocar('Entendi');
    expect(document.body.textContent).toContain('Falta aplicar o dano em Aria, Bruno. Se fechar, o aviso não volta.');
    await t.tocar('Voltar');
    expect(screen.getByRole('button', { name: 'Aplicar dano em Bruno' })).toBeTruthy();
    await t.tocar('Fechar');
    await t.tocar('Fechar mesmo assim');
    expect(screen.queryByRole('button', { name: 'Aplicar dano em Bruno' })).toBeNull();
    expect(t.fila.aplicar).not.toHaveBeenCalled();
  });

  it('reenvio sem resultado mostra só a ressalva', async () => {
    const t = await montar({ ativas: [veneno(1)] });
    t.fichasApi.avancarRodada.mockReturnValueOnce(erro());
    t.fichasApi.avancarRodada.mockReturnValue(of([]));
    await t.tocar('Avançar rodada');
    await t.tocar('Tentar de novo');
    expect(document.body.textContent).toContain('o resultado dele não volta');
    expect(document.body.textContent).not.toContain('Nenhuma condição saiu');
  });

  it('trocar de jogo fecha a rodada falhada', async () => {
    const t = await montar({ ativas: [veneno(1)] });
    t.fichasApi.avancarRodada.mockReturnValue(erro());
    await t.tocar('Avançar rodada');
    t.jogoId.set(11);
    await t.assentar();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('recusa antiga não vira "Não entrou" no dano novo, e a linha é relida', async () => {
    const t = await montar({ ativas: [veneno(1)] });
    t.fila.recusas.set([{ motivo: 'Item acabou.', parcial: false, acao: { id: 'x', tipo: 'ITEM' } }] as never);
    t.fichasApi.avancarRodada.mockReturnValue(of([{ fichaId: 1, sairam: [], avisos: ['Envenenado: 1 de dano'] }]));
    await t.tocar('Avançar rodada');
    await t.tocar('Aplicar dano em Aria');
    t.fichasApi.getFichaResumo.mockClear();
    await t.tocar('Dano de 1');
    expect(document.body.textContent).toContain('Dano aplicado.');
    expect(document.body.textContent).not.toContain('Não entrou');
    expect(t.fichasApi.getFichaResumo).toHaveBeenCalledWith(1);
  });

  it('aplicar condição relê as linhas de quem recebeu', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria'), ficha(2, 'Bruno'), ficha(3, 'Cora')] });
    await t.marcar('Selecionar todos');
    await t.tocar('Aplicar condição');
    await t.tocar(/^Caído/);
    t.fichasApi.getFichaResumo.mockClear();
    await t.tocar('Aplicar a 3');
    expect(t.fichasApi.getFichaResumo.mock.calls.length).toBeGreaterThan(0);
  });

  it('mostra nível, vida, essência e jogador de cada personagem', async () => {
    const t = await montar();

    const texto = t.linha('Aria').textContent;
    expect(texto).toContain('Nv 2');
    expect(texto).toContain('14/18');
    expect(texto).toContain('3/4');
    expect(texto).toContain('Carla');
  });

  it('com falha no 2º de 3, entrega aos outros dois e não repete quem já recebeu', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria'), ficha(2, 'Bruno'), ficha(3, 'Cora')] });
    t.fichasApi.concederXp.mockImplementation((id, xp) => (id === 2 ? erro() : t.somar(id, xp)));

    await t.marcar('Selecionar todos');
    await t.tocar('Dar XP a 3');
    await t.darXp(500);

    expect(t.fichasApi.concederXp.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
    expect(screen.getByRole('alert').textContent).toContain('Não foi para: Bruno');
    expect(t.linha('Bruno').textContent).toContain('XP não enviado');

    t.fichasApi.concederXp.mockClear();
    t.fichasApi.concederXp.mockImplementation(t.somar);
    await t.tocar('Tentar de novo');

    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(2, 500);
    expect(t.linha('Bruno').textContent).not.toContain('XP não enviado');
  });

  it('"Dar XP" abre vazio; "Repetir" preenche o último valor sem enviar', async () => {
    localStorage.setItem('painel-ultimo-xp', '3000');
    const t = await montar();

    await t.tocar('Dar XP a Aria');
    expect(t.fixture.componentInstance.valorXp()).toBeNull();
    await t.tocar('Repetir 3.000');

    expect(t.fixture.componentInstance.valorXp()).toBe(3000);
    expect((document.getElementById('painel-xp') as HTMLInputElement).value).toBe('3000');
    expect(t.fichasApi.concederXp).not.toHaveBeenCalled();
  });

  it('sem último valor, "Repetir" não aparece', async () => {
    const t = await montar();

    await t.tocar('Dar XP a Aria');

    expect(screen.queryByRole('button', { name: /Repetir/ })).toBeNull();
  });

  it('resposta perdida: se o XP já subiu, conta como entregue e não soma de novo', async () => {
    const t = await montar();
    t.fichasApi.concederXp.mockImplementation((id, xp) => {
      t.somar(id, xp);
      return erro();
    });

    await t.tocar('Dar XP a Aria');
    await t.darXp(100);

    expect(t.fichasApi.concederXp).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(t.servidor.get(1)!.xp).toBe(1100);
  });

  it('sem rede também para reler, ao tentar de novo confere antes de reenviar', async () => {
    const t = await montar();
    t.fichasApi.concederXp.mockImplementation((id, xp) => {
      t.somar(id, xp);
      t.fichasApi.getFichaResumo.mockImplementation(erro);
      return erro();
    });

    await t.tocar('Dar XP a Aria');
    await t.darXp(100);
    expect(screen.getByRole('alert').textContent).toContain('Não foi para: Aria');

    t.fichasApi.getFichaResumo.mockImplementation((id) => of(t.servidor.get(id)!));
    await t.tocar('Tentar de novo');

    expect(t.fichasApi.concederXp).toHaveBeenCalledOnce();
  });

  /** Grava no servidor, mas nem a resposta nem a releitura chegam */
  function perderResposta(t: Awaited<ReturnType<typeof montar>>) {
    t.fichasApi.concederXp.mockImplementationOnce((id, xp) => {
      t.somar(id, xp);
      t.fichasApi.getFichaResumo.mockImplementationOnce(erro);
      return erro();
    });
  }

  it('depois de falha ambígua e diálogo fechado, uma nova rodada igual envia', async () => {
    const t = await montar();
    perderResposta(t);
    await t.tocar('Dar XP a Aria');
    await t.darXp(100);
    await t.tocar('Fechar');

    await t.tocar('Dar XP a Aria');
    await t.darXp(100);

    expect(t.fichasApi.concederXp).toHaveBeenCalledTimes(2);
    expect(t.servidor.get(1)!.xp).toBe(1200);
    expect(t.linha('Aria').textContent).not.toContain('XP não enviado');
  });

  /** Falha ambígua que gravou, diálogo fechado; quem chama reabre */
  async function falharEFechar() {
    const t = await montar();
    perderResposta(t);
    await t.tocar('Dar XP a Aria');
    await t.darXp(100);
    await t.tocar('Fechar');
    return t;
  }
  const botaoDarXp = () => screen.getByRole('button', { name: /^Dar XP$/ }) as HTMLButtonElement;

  it('ao reabrir, avisa que o envio anterior chegou', async () => {
    const t = await falharEFechar();

    await t.tocar('Dar XP a Aria');

    expect(document.body.textContent).toContain('O envio anterior de Aria chegou. Dar XP agora soma de novo.');
    expect(botaoDarXp().disabled).toBe(false);
  });

  it('ao reabrir sem conseguir ler, avisa e libera o botão', async () => {
    const t = await falharEFechar();
    t.fichasApi.getFichaResumo.mockImplementationOnce(erro);

    await t.tocar('Dar XP a Aria');

    expect(document.body.textContent).toContain('Não deu para conferir o envio anterior de Aria.');
    expect(botaoDarXp().disabled).toBe(false);
  });

  it('enquanto confere o envio anterior não envia, nem pelo Enter', async () => {
    const t = await falharEFechar();
    t.fichasApi.getFichaResumo.mockReturnValueOnce(new Subject<FichaResumo>());
    t.fichasApi.concederXp.mockClear();

    await t.tocar('Dar XP a Aria');
    expect(botaoDarXp().disabled).toBe(true);
    fireEvent.submit(document.querySelector('.p-dialog form')!);
    await t.assentar();

    expect(t.fichasApi.concederXp).not.toHaveBeenCalled();
  });

  it('a leitura que mostra que o XP chegou tira a marca e não deixa reenviar', async () => {
    const t = await montar();
    perderResposta(t);
    await t.tocar('Dar XP a Aria');
    await t.darXp(100);
    expect(t.linha('Aria').textContent).toContain('XP não enviado');

    t.fixture.componentInstance['atualizar']();
    await t.assentar();

    expect(t.linha('Aria').textContent).not.toContain('XP não enviado');
    expect(t.linha('Aria').textContent).toContain('Subiu para o nível 3');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Dar XP$/ })).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('XP entregue a 1 ficha.');
    expect(t.fichasApi.concederXp).toHaveBeenCalledOnce();
  });

  it('trava o envio enquanto ele está em curso', async () => {
    const t = await montar();
    const resposta = new Subject<FichaResumo>();
    t.fichasApi.concederXp.mockReturnValue(resposta);

    await t.tocar('Dar XP a Aria');
    await t.darXp(100);

    const botao = screen.getByRole('button', { name: /^Dar XP$/ }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(document.body.textContent).toContain('Enviando 1 de 1');
  });

  it('morta não entra em "Todos" e fica recolhida em "Fora de jogo"', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria'), ficha(2, 'Bruno', { status: 'MORTA' })] });

    expect(screen.queryByRole('listitem', { name: 'Bruno' })).toBeNull();
    await t.marcar('Selecionar todos');
    await t.tocar('Dar XP a 1');
    await t.darXp(100);

    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(1, 100);
    await t.tocar(/Fora de jogo \(1\)/);
    expect(t.linha('Bruno').textContent).toContain('Fora de combate: morte');
  });

  const ogro = () => ficha(9, 'Ogro', { isNpc: true, jogadorId: null });

  it('os NPCs vêm da lista deles e não entram na conta de personagens', async () => {
    const t = await montar({ npcs: [ogro(), ficha(8, 'Lobo', { isNpc: true, jogadorId: null })] });

    expect(t.fichasApi.listNpcs).toHaveBeenCalledWith(10);
    expect(screen.getByRole('heading', { name: 'Personagens (2)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /NPCs \(2\)/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('jogo só com NPCs continua dizendo que não há personagem', async () => {
    const t = await montar({ fichas: [], npcs: [ogro()] });

    expect(t.container.textContent).toContain('Nenhum personagem ainda.');
    expect(screen.getByRole('button', { name: /NPCs \(1\)/ })).toBeTruthy();
  });

  it('NPC marcado continua marcado depois de reler', async () => {
    const t = await montar({ npcs: [ogro()] });
    await t.tocar(/NPCs \(1\)/);
    await t.marcar('Selecionar Ogro');

    t.fixture.componentInstance['atualizar']();
    await t.assentar();

    expect(t.fichasApi.listNpcs).toHaveBeenCalledTimes(2);
    expect((screen.getByRole('checkbox', { name: 'Selecionar Ogro' }) as HTMLInputElement).checked).toBe(true);
  });

  it('falha só nos NPCs: os que estavam ficam e os personagens são relidos', async () => {
    const t = await montar({ npcs: [ogro()] });
    t.fichasApi.listNpcs.mockReturnValue(erro(500));
    t.fichasApi.listFichas.mockReturnValue(of([ficha(1, 'Aria'), ficha(3, 'Caio')]));

    t.fixture.componentInstance['atualizar']();
    await t.assentar();

    expect(t.linha('Caio')).toBeTruthy();
    expect(screen.getByRole('button', { name: /NPCs \(1\)/ })).toBeTruthy();
  });

  it('falha nos NPCs na primeira leitura não esconde os personagens', async () => {
    const t = await montar();
    t.fichasApi.listNpcs.mockReturnValue(erro(500));
    t.jogoId.set(11);
    await t.assentar();

    expect(t.linha('Aria')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^NPCs/ })).toBeNull();
  });

  it.each([403, 404])('sem acesso aos NPCs (%i), eles saem da tela', async (status) => {
    const t = await montar({ npcs: [ogro()] });
    t.fichasApi.listNpcs.mockReturnValue(erro(status));

    t.fixture.componentInstance['atualizar']();
    await t.assentar();

    expect(t.linha('Aria')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^NPCs/ })).toBeNull();
  });

  it('sem acesso ao jogo, apaga personagens e NPCs', async () => {
    const t = await montar({ npcs: [ogro()] });
    t.fichasApi.listFichas.mockReturnValue(erro(403));
    t.fichasApi.listNpcs.mockReturnValue(erro(403));

    t.fixture.componentInstance['atualizar']();
    await t.assentar();

    expect(screen.queryByRole('button', { name: /^NPCs/ })).toBeNull();
    expect(screen.queryByRole('listitem', { name: 'Aria' })).toBeNull();
  });

  it('"Dar XP ao grupo" não inclui NPC', async () => {
    const t = await montar({ npcs: [ogro()] });

    await t.tocar('Dar XP ao grupo');
    await t.darXp(100);

    expect(t.fichasApi.concederXp.mock.calls.map(([id]) => id)).toEqual([1, 2]);
  });

  it('o aviso de XP não chama NPC de personagem', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria')], npcs: [ogro()] });
    await t.tocar(/NPCs \(1\)/);
    await t.marcar('Selecionar Ogro');
    await t.marcar('Selecionar Aria');
    await t.tocar('Dar XP a 2');
    await t.darXp(100);

    const toast = TestBed.inject(MessageService).add as ReturnType<typeof vi.fn>;
    expect(JSON.stringify(toast.mock.calls)).toContain('XP entregue a 2 fichas.');
  });

  const ouro = [{ id: 3, nome: 'Ouro', cor: '#fc0', ordemExibicao: 1 }];

  it('"Dinheiro (N)" conta só quem vai receber: o NPC marcado fica de fora', async () => {
    const t = await montar({ moedas: ouro, npcs: [ogro()] });
    await t.tocar(/NPCs \(1\)/);
    await t.marcar('Selecionar Ogro');
    await t.marcar('Selecionar Aria');

    expect(t.fixture.componentInstance['acaoDinheiro']()?.rotulo).toBe('Dinheiro (1)');
  });

  it('só com NPC marcado, o motivo diz que NPC não recebe dinheiro', async () => {
    const t = await montar({ moedas: ouro, npcs: [ogro()], celular: true, semCondicoes: true });
    await t.tocar(/NPCs \(1\)/);
    await t.marcar('Selecionar Ogro');

    const dinheiro = t.fixture.componentInstance['acaoDinheiro']()!;
    expect(dinheiro.rotulo).toBe('Dinheiro (0)');
    expect(dinheiro.desabilitada).toBe('NPC não entra');
  });

  it('NPCs ficam recolhidos e só são lidos ao abrir', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria')], npcs: [ficha(2, 'Ogro', { isNpc: true, jogadorId: null })] });

    expect(t.fichasApi.getFichaResumo).not.toHaveBeenCalledWith(2);
    await t.tocar(/NPCs \(1\)/);

    expect(t.fichasApi.getFichaResumo).toHaveBeenCalledWith(2);
    expect(t.linha('Ogro').textContent).toContain('14/18');
  });

  it('quem pede para entrar aparece com a foto', async () => {
    const t = await montar();
    t.jogosApi.listParticipantes.mockReturnValue(of([
      { id: 5, usuarioId: 99, nomeUsuario: 'Ana', role: 'JOGADOR', status: 'PENDENTE', fotoUrl: '/api/v1/usuarios/99/foto/arquivo?v=1' },
    ]) as never);
    await t.tocar('Atualizar');

    const linha = screen.getByText('Ana quer entrar').closest('li')!;
    expect(linha.querySelector('app-foto-usuario img')?.getAttribute('src')).toBe('/api/v1/usuarios/99/foto/arquivo?v=1');
  });

  it('aprovar tira a linha, e a leitura que saiu antes não a traz de volta', async () => {
    const t = await montar();
    const antiga = new Subject<unknown[]>();
    const lista = [{ id: 5, usuarioId: 99, nomeUsuario: 'Ana', role: 'JOGADOR', status: 'PENDENTE' }];
    t.jogosApi.listParticipantes.mockReturnValueOnce(antiga as never);
    await t.tocar('Atualizar');

    await t.tocar('Aprovar Ana');
    antiga.next(lista);
    await t.assentar();

    expect(t.jogosApi.aprovarParticipante).toHaveBeenCalledWith(10, 5);
    expect(screen.queryByText('Ana quer entrar')).toBeNull();
  });

  it('recusado que pede de novo reaparece na leitura seguinte', async () => {
    const t = await montar();
    await t.tocar('Recusar Ana');
    await t.tocar('Recusar pedido');
    expect(screen.queryByText('Ana quer entrar')).toBeNull();

    // O back reaproveita o registro: o pedido novo volta com o mesmo id
    await t.tocar('Atualizar');

    expect(screen.getByText('Ana quer entrar')).toBeTruthy();
  });

  it('recusar pede confirmação antes de chamar a API', async () => {
    const t = await montar();

    await t.tocar('Recusar Ana');
    expect(t.jogosApi.rejeitarParticipante).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Recusar o pedido de Ana?');

    await t.tocar('Recusar pedido');
    expect(t.jogosApi.rejeitarParticipante).toHaveBeenCalledWith(10, 5);
    expect(screen.queryByText('Ana quer entrar')).toBeNull();
  });

  it('dado de sessão encerrada: o Painel avisa que ele não volta', async () => {
    await montar({ devolve: false });
    expect(screen.getByText('A sessão desse dado já acabou: ele não volta.')).toBeTruthy();
  });

  it('o pedido à espera diz para que o dado foi usado', async () => {
    await montar({ motivo: 'arrombar a porta' });
    expect(screen.getByText('arrombar a porta')).toBeTruthy();
  });

  it('confirma e devolve o uso de prospecção sem abrir a ficha', async () => {
    const t = await montar();

    await t.tocar('Confirmar 1 d6 de Aria');

    expect(t.prospeccaoApi.confirmar).toHaveBeenCalledWith(1, 7);
    expect(screen.queryByText('Aria usou 1 d6')).toBeNull();
  });

  it('resumo que falha mostra "Não carregou" só na linha dele e deixa tentar de novo', async () => {
    const t = await montar({ fichas: [] });
    expect(document.body.textContent).toContain('Nenhum personagem ainda');
    t.fichasApi.listFichas.mockReturnValue(of([ficha(1, 'Aria'), ficha(2, 'Bruno')]));
    t.fichasApi.getFichaResumo.mockImplementation((id) => (id === 2 ? erro() : of(resumo(id))));

    await t.tocar('Atualizar');
    expect(t.linha('Aria').textContent).toContain('14/18');
    expect(t.linha('Bruno').textContent).toContain('Não carregou');

    t.fichasApi.getFichaResumo.mockImplementation((id) => of(resumo(id)));
    await t.tocar('Tentar de novo Bruno');
    expect(t.linha('Bruno').textContent).toContain('14/18');
  });

  it('etiqueta só o membro ferido ou perdido', async () => {
    const t = await montar({
      combate: {
        membros: [
          { membroCorpoConfigId: 1, nome: 'Cabeça', vida: 9, danoRecebido: 0, vidaRestante: 9, perdido: false },
          { membroCorpoConfigId: 2, nome: 'Braço direito', vida: 9, danoRecebido: 5, vidaRestante: 4, perdido: false },
          { membroCorpoConfigId: 3, nome: 'Perna', vida: 9, danoRecebido: 9, vidaRestante: 0, perdido: true },
        ],
      } as Partial<FichaEstadoCombate>,
    });

    const texto = t.linha('Aria').textContent;
    expect(texto).toContain('Braço direito 4/9');
    expect(texto).toContain('Perdido: Perna');
    expect(texto).not.toContain('Cabeça');
  });

  it('estado de combate atrasado não passa por cima do mais novo', async () => {
    const t = await montar();
    const ferido = (resta: number) =>
      ({ membros: [{ nome: 'Braço', vida: 9, danoRecebido: 9 - resta, vidaRestante: resta, perdido: false }] }) as unknown as FichaEstadoCombate;
    const atrasada = new Subject<FichaEstadoCombate>();
    t.fichasApi.getEstadoCombate.mockReturnValueOnce(atrasada as never);
    await t.tocar('Atualizar');
    t.fichasApi.getEstadoCombate.mockImplementation(() => of(ferido(4)));
    await t.tocar('Atualizar');

    atrasada.next(ferido(8));
    await t.assentar();

    expect(t.linha('Aria').textContent).toContain('Braço 4/9');
    expect(t.linha('Aria').textContent).not.toContain('Braço 8/9');
  });

  it('relê a cada 30 s e no foco, nunca com a aba escondida', async () => {
    const r = relogio();
    const aba = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const t = await montar();
    const leituras = () => t.fichasApi.listFichas.mock.calls.length;

    r.ciclo();
    expect(leituras()).toBe(2);
    r.passar(11);
    window.dispatchEvent(new Event('focus'));
    expect(leituras()).toBe(3);

    aba.mockReturnValue('hidden');
    r.ciclo();
    window.dispatchEvent(new Event('focus'));
    expect(leituras()).toBe(3);
  });

  it('foco repetido em menos de 10 s não relê', async () => {
    const r = relogio();
    const t = await montar();
    const leituras = () => t.fichasApi.listFichas.mock.calls.length;

    r.passar(9);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(leituras()).toBe(1);

    r.passar(1);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(leituras()).toBe(2);
  });

  it('leitura de fundo que falha avisa na tela, mantém os dados e tenta no ciclo seguinte', async () => {
    const r = relogio();
    const t = await montar();
    t.fichasApi.listFichas.mockReturnValueOnce(erro());

    r.ciclo();
    await t.assentar();
    expect(screen.getByRole('status').textContent).toContain('Sem conexão, última leitura às 21:14');
    expect(t.linha('Aria').textContent).toContain('14/18');

    r.ciclo();
    await t.assentar();
    expect(screen.queryByText(/Sem conexão/)).toBeNull();
  });

  it('em 429 não insiste: espera o próximo ciclo', async () => {
    const r = relogio();
    const t = await montar();
    const leituras = () => t.fichasApi.listFichas.mock.calls.length;
    t.fichasApi.listFichas.mockReturnValueOnce(erro(429));

    r.ciclo();
    await t.assentar();
    r.passar(15);
    window.dispatchEvent(new Event('focus'));
    expect(leituras()).toBe(2);
    expect(screen.queryByText(/Sem conexão/)).toBeNull();

    r.ciclo();
    expect(leituras()).toBe(3);
  });

  it('só lê o detalhe de quem está à vista', async () => {
    const r = relogio();
    const aVista = observador();
    const t = await montar();
    expect(t.fichasApi.getFichaResumo).not.toHaveBeenCalled();

    aVista('Aria', true);
    await t.assentar();
    r.ciclo();
    await t.assentar();

    expect(t.fichasApi.getFichaResumo.mock.calls).toEqual([[1], [1]]);
    expect(t.fichasApi.getEstadoCombate.mock.calls).toEqual([[1], [1]]);

    aVista('Aria', false);
    aVista('Bruno', true);
    t.fichasApi.getFichaResumo.mockClear();
    r.ciclo();
    await t.assentar();
    expect(t.fichasApi.getFichaResumo).not.toHaveBeenCalledWith(1);
  });

  it('XP ao grupo alcança também quem está fora da vista', async () => {
    const aVista = observador();
    const t = await montar();
    aVista('Aria', true);
    await t.assentar();
    expect(t.fichasApi.getFichaResumo).not.toHaveBeenCalledWith(2);

    await t.tocar('Dar XP ao grupo');
    await t.darXp(100);

    expect(t.fichasApi.concederXp.mock.calls).toEqual([[1, 100], [2, 100]]);
    expect(t.servidor.get(2)!.xp).toBe(1100);
  });

  it('NPC recolhido de novo deixa de ser lido', async () => {
    const r = relogio();
    const t = await montar({ fichas: [ficha(1, 'Aria')], npcs: [ficha(2, 'Ogro', { isNpc: true, jogadorId: null })] });
    await t.tocar(/NPCs \(1\)/);
    await t.tocar(/NPCs \(1\)/);
    t.fichasApi.getFichaResumo.mockClear();

    r.ciclo();
    await t.assentar();

    expect(t.fichasApi.getFichaResumo.mock.calls).toEqual([[1]]);
  });

  it('trocar de jogo recarrega o painel do jogo novo', async () => {
    const t = await montar();

    t.jogoId.set(11);
    await t.assentar();

    expect(t.fichasApi.listFichas).toHaveBeenLastCalledWith(11);
  });

  it('sem jogo pede para escolher um e não chama a API', async () => {
    const t = await montar({ semJogo: true, celular: true });

    expect(document.body.textContent).toContain('Escolha um jogo');
    expect(t.fichasApi.listFichas).not.toHaveBeenCalled();
    expect(t.barra()).toBeUndefined();
  });

  it('no celular o "Dar XP ao grupo" fica só na barra e conta a seleção', async () => {
    const t = await montar({ celular: true });

    expect(screen.queryByRole('button', { name: 'Dar XP ao grupo' })).toBeNull();
    expect(t.barra()!.principal.rotulo).toBe('Dar XP ao grupo');

    await t.marcar('Selecionar Bruno');
    expect(t.barra()!.principal.rotulo).toBe('Dar XP a 1');

    t.barra()!.principal.executar();
    await t.assentar();
    await t.darXp(100);
    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(2, 100);
  });

  it('sem personagem em jogo a barra fica desabilitada com o motivo', async () => {
    const t = await montar({ fichas: [], celular: true });

    expect(t.barra()!.principal.desabilitada).toBe('Nenhum personagem em jogo');
  });
});

describe('Painel do Mestre: motivo do XP', () => {
  afterEach(() => TestBed.resetTestingModule());

  const escrever = async (t: Awaited<ReturnType<typeof montar>>, motivo: string) => {
    await t.tocar(/^Dar XP ao grupo$/);
    fireEvent.input(screen.getByRole('textbox', { name: 'Motivo' }), { target: { value: motivo } });
    await t.assentar();
  };

  it('o mesmo motivo vai nas três chamadas do grupo', async () => {
    const t = await montar({ fichas: [ficha(1, 'Aria'), ficha(2, 'Bruno'), ficha(3, 'Caio')] });
    await escrever(t, ' Fim do arco ');
    await t.darXp(100);

    expect(t.fichasApi.concederXp.mock.calls).toEqual(
      [[1, 100, 'Fim do arco'], [2, 100, 'Fim do arco'], [3, 100, 'Fim do arco']],
    );
  });

  it('fechar com o motivo escrito pergunta antes de descartar', async () => {
    const t = await montar();
    await escrever(t, 'Fim do arco');
    await t.tocar(/^Cancelar$/);

    expect(screen.getByRole('button', { name: 'Descartar' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Motivo' })).toBeTruthy();
  });
});

describe('Painel do Mestre: dinheiro', () => {
  it('jogo sem moeda não tem a ação', async () => {
    await montar();
    expect(screen.queryByRole('button', { name: /^Dinheiro/ })).toBeNull();
  });

  it('com moedas, abre para o grupo em jogo', async () => {
    const t = await montar({ moedas: [{ id: 3, nome: 'Ouro', cor: '#fc0', ordemExibicao: 1 }] });
    await t.tocar(/^Dinheiro/);
    expect(document.body.textContent).toContain('Quantidade para cada um');
    expect(screen.getByRole('button', { name: 'Dar 1 Ouro' })).toBeTruthy();
  });

  it('tirar avisa que tirou', async () => {
    const t = await montar({ moedas: [{ id: 3, nome: 'Ouro', cor: '#fc0', ordemExibicao: 1 }] });
    await t.tocar(/Dinheiro/);
    await t.tocar('Tirar');
    await t.tocar('Tirar 1 Ouro');
    const toast = TestBed.inject(MessageService).add as ReturnType<typeof vi.fn>;
    expect(JSON.stringify(toast.mock.calls)).toContain('Dinheiro tirado de ');
  });
});

describe('Painel do Mestre: dano e cura', () => {
  beforeEach(() => localStorage.clear());

  it('dano pelo cartão envia a ação e relê só a linha do personagem', async () => {
    const t = await montar();
    t.fichasApi.getFichaResumo.mockClear();

    await t.tocar('Dano ou cura em Aria');
    fireEvent.input(document.querySelector('#painel-vida-quantia')!, { target: { value: '5' } });
    await t.assentar();
    await t.tocar('Dano');

    expect(t.fichaItens.agir).toHaveBeenCalledExactlyOnceWith(1, expect.objectContaining({ tipo: 'VIDA', valor: -5 }));
    expect(t.fichasApi.getFichaResumo.mock.calls).toEqual([[1]]);
  });
});
describe('Dar XP: aviso de que subir enche', () => {
  const FRASE = 'Quem subir de nível recupera vida e essência.';
  it.each([true, false])('regra ligada = %s', async (recupera) => {
    const t = await montar({ recupera });
    await t.tocar('Dar XP a Aria');
    expect(document.body.textContent!.includes(FRASE)).toBe(recupera);
  });
});

describe('Painel do Mestre: espaço e estados da linha', () => {
  beforeEach(() => localStorage.clear());

  const goblins = (n: number) =>
    Array.from({ length: n }, (_, i) => ficha(100 + i, `Goblin ${i + 1}`, { isNpc: true }));

  it('busca por nome nos NPCs só com mais de 8, sem acento nem caixa', async () => {
    const poucos = await montar({ npcs: goblins(8) });
    await poucos.tocar(/^NPCs/);
    expect(screen.queryByRole('searchbox', { name: 'Buscar NPC' })).toBeNull();

    TestBed.resetTestingModule();
    const t = await montar({ npcs: [...goblins(8), ficha(200, 'Capitão', { isNpc: true })] });
    await t.tocar(/^NPCs/);
    const busca = async (valor: string) => {
      fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar NPC' }), { target: { value: valor } });
      await t.assentar();
    };
    await busca('capitao');
    expect(t.linha('Capitão')).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Goblin 1' })).toBeNull();

    await busca('zzz');
    expect(document.body.textContent).toContain('Nenhum NPC com “zzz”');
    await t.tocar('Limpar busca');
    expect(t.linha('Goblin 1')).toBeTruthy();
  });

  it('grupo de até 4 numa lista; mais que isso, metade em cada uma', async () => {
    const t = await montar({ fichas: [1, 2, 3, 4].map((i) => ficha(i, `P${i}`)), npcs: goblins(5) });
    await t.tocar(/^NPCs/);
    const tamanhos = [...t.container.querySelectorAll('ul.lista')].map((ul) => ul.children.length);
    expect(tamanhos).toEqual([4, 3, 2]);
  });

  it('vida 0 diz "Caído" ao lado do nível', async () => {
    const t = await montar();
    expect(t.linha('Aria').textContent).not.toContain('Caído');
    t.servidor.set(1, resumo(1, { vidaAtual: 0 }));
    await t.tocar('Atualizar');
    t.fixture.componentInstance['lerLinha'](1);
    await t.assentar();
    expect(t.linha('Aria').textContent).toContain('Caído');
  });

  it('quem morreu: gênero só quando a ficha tem, e nenhuma barra cheia', async () => {
    const morto = (id: number, nome: string, generoNome: string | null) =>
      ficha(id, nome, { isNpc: true, status: 'MORTA', generoNome });
    const t = await montar({
      npcs: [morto(100, 'Velha', 'Feminino'), morto(101, 'Sal', 'Masculino'), morto(102, 'Sombra', null)],
    });
    await t.tocar(/Fora de jogo/);

    expect(t.linha('Velha').textContent).toContain('Morta');
    expect(t.linha('Sal').textContent).toContain('Morto');
    expect(t.linha('Sombra').textContent).toContain('Fora de combate: morte');
    expect(t.linha('Sal').querySelector('p-progressbar')).toBeNull();
  });

  it('só NPC escolhido: Dinheiro diz por quê e o XP não fala em histórico do jogador', async () => {
    const t = await montar({
      npcs: goblins(1),
      moedas: [{ id: 3, nome: 'Ouro', cor: '#fc0', ordemExibicao: 1 }],
    });
    await t.tocar(/^NPCs/);
    await t.marcar('Selecionar Goblin 1');
    expect(document.body.textContent).toContain('NPC não entra');

    await t.tocar('Dar XP a 1');
    expect(document.body.textContent).not.toContain('histórico do jogador');
    expect(document.body.textContent).toContain('Aparece no histórico de XP.');
  });
});

describe('Painel do Mestre: bônus na linha', () => {
  beforeEach(() => localStorage.clear());

  const comBonus = async () => {
    const t = await montar({ npcs: [ficha(100, 'Goblin', { isNpc: true })] });
    t.servidor.set(100, resumo(100, { bonusTotais: { Bloqueio: 5 } }));
    await t.tocar(/^NPCs/);
    t.fixture.componentInstance['lerLinha'](100);
    await t.assentar();
    return t;
  };
  const botao = () => screen.getByRole('button', { name: 'Bônus de Goblin' });

  it('abre "Bônus", toca no número: 20 casas, o 1 dá 6', async () => {
    const t = await comBonus();
    expect(t.linha('Goblin').textContent).not.toContain('Bloqueio');
    await t.tocar('Bônus de Goblin');
    expect(botao().getAttribute('aria-expanded')).toBe('true');
    await t.tocar('Bloqueio: +5. Ver com o dado');

    expect(document.body.textContent).toContain('Bloqueio +5');
    expect(document.body.textContent).toContain('Dado 1, total 6');
    expect(document.body.textContent).toContain('Dado 20, total 25');
  });

  it('a conta de quem ascendeu pede o dado da ascensão', async () => {
    const t = await comBonus();
    t.servidor.set(100, resumo(100, {
      bonusTotais: { Bloqueio: 5 },
      renascimento: {
        renascimentos: 1, ascensoes: 1, limiteRenascimentos: 3, limiteAscensoes: 3,
        dadoProspeccao: null, dadoAscensao: { id: 1, nome: 'd4', faces: 4 },
      },
    }));
    t.fixture.componentInstance['lerLinha'](100);
    await t.assentar();
    await t.tocar('Bônus de Goblin');
    await t.tocar('Bloqueio: +5. Ver com o dado');

    expect(document.body.textContent).toContain('Quanto saiu no d4?');
  });

  it('a releitura não fecha e muda o número; a troca de jogo fecha', async () => {
    const t = await comBonus();
    await t.tocar('Bônus de Goblin');
    t.servidor.set(100, resumo(100, { bonusTotais: { Bloqueio: 7 } }));
    await t.tocar('Atualizar');
    t.fixture.componentInstance['lerLinha'](100);
    await t.assentar();
    expect(t.linha('Goblin').textContent).toContain('+7');

    t.jogoId.set(11);
    await t.assentar();
    await t.tocar(/^NPCs/);
    expect(botao().getAttribute('aria-expanded')).toBe('false');
  });

  it('vantagens: lidas só ao abrir, a configuração uma vez por jogo, e título não aparece', async () => {
    const t = await comBonus();
    expect(t.fichasApi.listVantagens).not.toHaveBeenCalled();
    await t.tocar('Bônus de Goblin');
    await t.tocar('Bônus de Aria');
    expect(t.fichasApi.listVantagens).toHaveBeenCalledTimes(2);
    expect(t.fichasApi.listConfigVantagens).toHaveBeenCalledTimes(1);
    expect(t.linha('Goblin').textContent).toContain('Vantagens (1)');
    expect(screen.getByRole('button', { name: 'Fechar os 2 abertos' })).toBeTruthy();
  });

  it('falha nas vantagens não esconde os bônus', async () => {
    const t = await comBonus();
    t.fichasApi.listVantagens.mockReturnValue(erro());
    await t.tocar('Bônus de Goblin');
    expect(t.linha('Goblin').textContent).toContain('Vantagens não carregaram');
    expect(t.linha('Goblin').textContent).toContain('Bloqueio');
  });

  it('"Mostrar em todos" põe o número nas linhas lidas e some na troca de jogo', async () => {
    const t = await comBonus();
    t.fixture.componentInstance['comparado'].set('b:Bloqueio');
    await t.assentar();
    expect(t.linha('Goblin').textContent).toContain('+5');
    t.jogoId.set(11);
    await t.assentar();
    expect(t.fixture.componentInstance['comparado']()).toBeNull();
  });

  it('mesa com renascido no computador tem "Encerrar sessão" no cabeçalho', async () => {
    await montar({ renascidos: [1] });
    expect(screen.getByRole('button', { name: 'Encerrar sessão' })).toBeTruthy();
  });

  it.each([
    ['sem ninguém renascido ou com servidor antigo', {}],
    ['com o renascimento desligado', { renascidos: [1], desligadas: ['RENASCIMENTO'] }],
    ['com a prospecção desligada', { renascidos: [1], desligadas: ['PROSPECCAO'] }],
  ])('%s não há "Encerrar sessão"', async (_, opcoes: Opcoes) => {
    await montar(opcoes);
    expect(screen.queryByRole('button', { name: 'Encerrar sessão' })).toBeNull();
  });

  it('no celular fica por último no "Mais", nunca na barra', async () => {
    const t = await montar({
      celular: true, renascidos: [1],
      // Uma condição contada em rodadas põe "Avançar rodada" na barra
      ativas: [{ fichaId: 1, condicoes: [{ id: 1, condicaoId: 1, nome: 'Envenenado', cor: '#2E7D32', duracaoTipo: 'RODADAS',
        rodadasRestantes: 2, acumulos: 1, efeitos: [], danoPorRodada: 1, podeRemover: true }] }],
      moedas: [{ id: 1, nome: 'Ouro', cor: '#000', ordemExibicao: 1 }],
    });
    const barra = t.barra()!;
    expect(barra.mais.map((a) => a.id)).toEqual(['dinheiro', 'sessao']);
    expect(barra.secundaria?.id).toBe('rodada');
    expect(barra.principal.rotulo).toBe('Dar XP');
  });

  it('com o "Mais" só por causa da sessão, o principal usa o texto curto', async () => {
    const t = await montar({ celular: true, renascidos: [1], moedas: [{ id: 1, nome: 'Ouro', cor: '#000', ordemExibicao: 1 }] });
    expect(t.barra()!.secundaria?.id).toBe('dinheiro');
    expect(t.barra()!.mais.map((a) => a.id)).toEqual(['sessao']);
    expect(t.barra()!.principal.rotulo).toBe('Dar XP');
  });

  it('temRenascido mostra a ação mesmo sem nenhuma linha dizer, com uma leitura só', async () => {
    const t = await montar({ sessao: of({ temRenascido: true }) });
    expect(screen.getByRole('button', { name: 'Encerrar sessão' })).toBeTruthy();
    await t.tocar('Atualizar');
    expect(t.sessaoApi.buscar).toHaveBeenCalledExactlyOnceWith(10);
  });

  it('temRenascido falso esconde a ação', async () => {
    await montar({ renascidos: [1], sessao: of({ temRenascido: false }) });
    expect(screen.queryByRole('button', { name: 'Encerrar sessão' })).toBeNull();
  });

  it('leitura da sessão que falha: sem a ação e sem erro na tela', async () => {
    await montar({ renascidos: [1], sessao: throwError(() => ({ status: 500 })) });
    expect(screen.queryByRole('button', { name: 'Encerrar sessão' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('com o renascimento desligado não lê a sessão', async () => {
    const t = await montar({ desligadas: ['RENASCIMENTO'] });
    expect(t.sessaoApi.buscar).not.toHaveBeenCalled();
  });
});

describe('Painel do Mestre: companheiros (FE-142)', () => {
  beforeAll(() => prepararAjuda());
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  const kael = ficha(1, 'Kael');
  const companheiro = (id: number, nome: string, donoFichaId: number, extra: Partial<Ficha> = {}) =>
    ficha(id, nome, { donoFichaId, donoNome: 'Kael', tipoCompanheiro: 'Águia', jogadorId: 41, ...extra });
  const iris = companheiro(9, 'Íris', 1);
  const com = (extra: Opcoes = {}) => montar({ fichas: [kael], companheiros: [iris], ...extra });
  const itens = (nome: string) => screen.queryAllByRole('listitem', { name: nome });
  const titulo = (texto: string) => screen.getByRole('heading', { name: texto });
  const botao = (nome: string | RegExp) => screen.queryByRole('button', { name: nome }) as HTMLButtonElement | null;

  it('a águia fica dentro do item do dono, não conta e não recebe o XP do grupo', async () => {
    const t = await com();
    expect(titulo('Personagens (1)')).toBeTruthy();
    expect(t.linha('Kael').contains(t.linha('Íris'))).toBe(true);
    expect(t.linha('Íris').textContent).toContain('Águia');
    expect(t.linha('Íris').textContent).not.toContain('Nv ');
    expect(botao('Dar XP a Íris')).toBeNull();
    expect(botao('Dano ou cura em Íris')).not.toBeNull();

    await t.tocar('Dar XP ao grupo');
    await t.darXp(100);
    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(1, 100);
  });

  it('o nível só aparece quando é diferente do dono', async () => {
    const t = await com();
    t.servidor.set(9, resumo(9, { nivel: 3 }));
    await t.tocar('Atualizar');
    t.fixture.componentInstance['lerLinha'](9);
    await t.assentar();
    expect(t.linha('Íris').textContent).toContain('Nv 3');
  });

  it('os dois marcados: XP só a 1, condição nos dois', async () => {
    const t = await com();
    await t.marcar('Selecionar Kael');
    await t.marcar('Selecionar Íris');
    expect(botao('Dar XP a 1')).not.toBeNull();
    await t.tocar('Aplicar condição');
    await t.tocar(/^Caído/);
    await t.tocar('Aplicar a 2');
    expect(t.fichasApi.aplicarCondicaoEmLote.mock.calls[0][1].fichaIds.sort()).toEqual([1, 9]);
  });

  it('só ela marcada: XP e dinheiro desabilitados com o motivo, nunca "ao grupo"', async () => {
    const t = await com({ moedas: [{ id: 3, nome: 'Ouro', cor: '#fc0', ordemExibicao: 1 }] });
    await t.marcar('Selecionar Íris');
    expect(botao('Dar XP')!.disabled).toBe(true);
    expect(botao('Dar XP ao grupo')).toBeNull();
    expect(document.body.textContent).toContain('Companheiro acompanha o nível do dono');
    expect(botao(/^Dinheiro/)!.disabled).toBe(true);
    expect(document.body.textContent).toContain('Companheiro não recebe');
  });

  it('a marca sobrevive à releitura, e a vida dela atualiza', async () => {
    const t = await com();
    await t.marcar('Selecionar Íris');
    t.servidor.set(9, resumo(9, { vidaAtual: 5 }));
    t.fichasApi.getFichaResumo.mockClear();
    t.fixture.componentInstance['aVista'](9, true);
    await t.tocar('Atualizar');
    expect((screen.getByRole('checkbox', { name: 'Selecionar Íris' }) as HTMLInputElement).checked).toBe(true);
    expect(t.linha('Íris').textContent).toContain('Vida 5/18');
  });

  it('"Todos" não marca a águia', async () => {
    const t = await com();
    await t.marcar('Selecionar todos');
    expect((screen.getByRole('checkbox', { name: 'Selecionar Íris' }) as HTMLInputElement).checked).toBe(false);
    expect(botao('Dar XP a 1')).not.toBeNull();
  });

  it('"Avançar rodada" leva a águia com condição', async () => {
    const t = await com({ ativas: [{ fichaId: 9, condicoes: [{
      id: 1, condicaoId: 1, nome: 'Envenenado', cor: '#2E7D32', duracaoTipo: 'RODADAS', rodadasRestantes: 2,
      acumulos: 1, efeitos: [], danoPorRodada: 1, podeRemover: true,
    }] }] });
    t.fichasApi.avancarRodada.mockReturnValue(of([]));
    await t.tocar('Avançar rodada');
    expect(t.fichasApi.avancarRodada.mock.calls[0][1]).toMatchObject({ fichaIds: [9] });
    expect(t.linha('Íris').textContent).toContain('Envenenado');
  });

  it('dono morto: a águia vem em linha própria, sem somar no título', async () => {
    const t = await montar({ fichas: [ficha(1, 'Kael', { status: 'MORTA' }), ficha(2, 'Bruno')], companheiros: [iris] });
    expect(titulo('Personagens (1)')).toBeTruthy();
    expect(t.linha('Íris').textContent).toContain('Companheiro de Kael');
    expect(t.linha('Íris').parentElement!.closest('li')).toBeNull();
  });

  it('o de um NPC fica dentro de "NPCs", embaixo dele', async () => {
    const t = await com({
      npcs: [ficha(5, 'Ogro', { isNpc: true, jogadorId: null })],
      companheiros: [companheiro(8, 'Fenrir', 5, { isNpc: true, donoNome: 'Ogro', tipoCompanheiro: 'Lobo' })],
    });
    expect(itens('Fenrir')).toHaveLength(0);
    await t.tocar('NPCs (1)');
    expect(t.linha('Ogro').contains(t.linha('Fenrir'))).toBe(true);
  });

  it('morta vai para "Fora de jogo"', async () => {
    const t = await com({ companheiros: [companheiro(9, 'Íris', 1, { status: 'MORTA' })] });
    expect(itens('Íris')).toHaveLength(0);
    await t.tocar('Fora de jogo (1)');
    expect(t.linha('Íris').textContent).toContain('Companheiro de Kael');
    expect(t.linha('Kael').contains(t.linha('Íris'))).toBe(false);
  });

  it('servidor antigo (404): sem companheiros e sem aviso', async () => {
    const t = await com({ erroCompanheiros: 404 });
    expect(itens('Íris')).toHaveLength(0);
    expect(document.body.textContent).not.toContain('Sem conexão');
    expect(t.linha('Kael')).toBeTruthy();
  });

  it('erro 500 só nesta leitura: ficam os da tela e o painel segue', async () => {
    const t = await com();
    t.fichasApi.listCompanheiros.mockReturnValue(erro(500));
    await t.tocar('Atualizar');
    expect(t.linha('Íris')).toBeTruthy();
    expect(t.linha('Kael')).toBeTruthy();
  });

  it('parte desligada: condição de quem está escondido não traz "Avançar rodada"', async () => {
    await montar({ fichas: [kael], desligadas: ['COMPANHEIROS'], ativas: [{ fichaId: 9, condicoes: [{
      id: 1, condicaoId: 1, nome: 'Envenenado', cor: '#2E7D32', duracaoTipo: 'RODADAS', rodadasRestantes: 2,
      acumulos: 1, efeitos: [], danoPorRodada: 1, podeRemover: true,
    }] }] });
    expect(botao('Avançar rodada')).toBeNull();
  });

  it('o dono sobe de nível: o companheiro é relido na hora', async () => {
    const t = await com();
    t.fixture.componentInstance['lerLinha'](1);
    t.fixture.componentInstance['lerLinha'](9);
    await t.assentar();
    t.servidor.set(9, resumo(9, { nivel: 3 }));
    await t.tocar('Dar XP ao grupo');
    await t.darXp(100);
    expect(t.linha('Kael').textContent).toContain('Nv 3');
    expect(t.linha('Íris').textContent).not.toContain('Nv 2');
  });

  it('com mais de 8 NPCs, buscar o companheiro acha o dono com ele embaixo', async () => {
    const npcs = Array.from({ length: 9 }, (_, i) => ficha(20 + i, `Goblin ${i}`, { isNpc: true, jogadorId: null }));
    const t = await com({ npcs, companheiros: [companheiro(8, 'Fenrir', 20, { isNpc: true })] });
    await t.tocar('NPCs (9)');
    t.fixture.componentInstance['buscaNpc'].set('fenrir');
    await t.assentar();
    expect(itens('Fenrir')).toHaveLength(1);
    expect(t.linha('Goblin 0').contains(t.linha('Fenrir'))).toBe(true);
    expect(itens('Goblin 1')).toHaveLength(0);
  });

  it('(FE-143) parte desligada: nem pede a lista nem mostra', async () => {
    const t = await com({ desligadas: ['COMPANHEIROS'] });
    expect(t.fichasApi.listCompanheiros).not.toHaveBeenCalled();
    expect(itens('Íris')).toHaveLength(0);
  });

  it('(FE-143) XP próprio: a linha ganha "XP" e o marcado recebe; o grupo segue sem ela', async () => {
    const t = await com({ xpProprio: true });
    expect(botao('Dar XP a Íris')).not.toBeNull();
    await t.tocar('Dar XP ao grupo');
    await t.darXp(100);
    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(1, 100);

    t.fichasApi.concederXp.mockClear();
    await t.marcar('Selecionar Íris');
    await t.tocar('Dar XP a 1');
    await t.darXp(50);
    expect(t.fichasApi.concederXp).toHaveBeenCalledExactlyOnceWith(9, 50);
  });

  it('trocar de jogo limpa', async () => {
    const t = await com();
    t.fichasApi.listFichas.mockReturnValue(of([ficha(3, 'Outra')]));
    t.fichasApi.listCompanheiros.mockReturnValue(of([]));
    t.jogoId.set(11);
    await t.assentar();
    expect(itens('Íris')).toHaveLength(0);
  });
});

describe('Painel do Mestre: cena e grupos de NPC (FE-193)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const npcs = [ficha(10, 'Orc', { isNpc: true }), ficha(11, 'Lobo', { isNpc: true }), ficha(12, 'Guarda', { isNpc: true })];
  const grupo = (id: number, nome: string, fichaIds: number[], extra: Partial<GrupoNpc> = {}): GrupoNpc =>
    ({ id, nome, cor: '#D32F2F', emCena: true, fichaIds, ...extra });
  const doisGrupos = [grupo(1, 'Feras', [10, 11]), grupo(2, 'Vigias', [10, 12])];

  const abrir = async (t: { assentar(): Promise<void> }, id: number) => {
    fireEvent.click(document.getElementById(`faixa-grupo-${id}`)!);
    await t.assentar();
  };

  it('cena vazia avisa e não mostra NPC; o botão abre a escolha', async () => {
    const t = await montar({ npcs, emCena: [] });
    expect(screen.getByText('Nenhum NPC em cena')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^NPCs \(/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Escolher NPCs' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('listitem', { name: 'Aria' })).toBeTruthy();
    expect(t.cenaApi.ler).toHaveBeenCalled();
  });

  it('NPC em dois grupos aparece nos dois: marcar num marca no outro, com ids diferentes', async () => {
    const t = await montar({ npcs, grupos: doisGrupos });
    await abrir(t, 1);
    await abrir(t, 2);
    const caixas = screen.getAllByRole('checkbox', { name: 'Selecionar Orc' }) as HTMLInputElement[];
    expect(caixas).toHaveLength(2);
    expect(new Set(caixas.map((c) => c.id)).size).toBe(2);
    fireEvent.click(caixas[0]);
    await t.assentar();
    expect(caixas[1].checked).toBe(true);
  });

  it('sair da vista numa faixa não para a leitura da outra', async () => {
    const t = await montar({ npcs, grupos: doisGrupos });
    const tela = t.fixture.componentInstance as any;
    tela.aVista(10, true, 'grupo-1');
    tela.aVista(10, true, 'grupo-2');
    tela.aVista(10, false, 'grupo-1');
    expect(tela.visiveis.has(10)).toBe(true);
    tela.aVista(10, false, 'grupo-2');
    expect(tela.visiveis.has(10)).toBe(false);
  });

  it('a faixa soma pela cena antes de ler as linhas e pelo resumo depois', async () => {
    const t = await montar({ npcs, grupos: [grupo(1, 'Feras', [10, 11, 99])] });
    const faixa = () => document.getElementById('faixa-grupo-1')!.textContent!.replace(/\s+/g, ' ');
    expect(faixa()).toContain('2 de 2 de pé · Vida 20/40 · 1 fora de cena');
    await abrir(t, 1);
    (t.fixture.componentInstance as any).lerLinha(10);
    await t.assentar();
    expect(faixa()).toContain('Vida 28/36');
    // sem grupo sobrando, o nome da outra faixa é "Sem grupo"
    expect(screen.getByRole('button', { name: 'Sem grupo (1)' })).toBeTruthy();
  });

  it('marcar o grupo e dar XP manda uma vez por ficha', async () => {
    const t = await montar({ npcs, grupos: doisGrupos });
    await abrir(t, 1);
    await abrir(t, 2);
    await t.marcar('Marcar todos de Feras');
    await t.marcar('Marcar todos de Vigias');
    await t.tocar(/^Dar XP a 3$/);
    await t.darXp(100);
    expect(t.fichasApi.concederXp.mock.calls.map((c) => c[0]).sort()).toEqual([10, 11, 12]);
  });

  it('o atalho abre a faixa e põe o foco nela', async () => {
    const t = await montar({ npcs, grupos: doisGrupos });
    const nav = screen.getByRole('navigation', { name: 'Ir para o grupo' });
    fireEvent.click([...nav.querySelectorAll('button')].find((b) => b.textContent!.includes('Vigias'))!);
    await t.assentar();
    const faixa = document.getElementById('faixa-grupo-2')!;
    expect(faixa.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(faixa);
  });

  it('cena com erro avisa e os personagens continuam', async () => {
    await montar({ npcs, erroCena: true });
    expect(screen.getByText('Não foi possível carregar a cena')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Aria' })).toBeTruthy();
  });

  it('tirar de cena desmarca quem saiu', async () => {
    const t = await montar({ npcs });
    await t.tocar('NPCs (3)');
    await t.marcar('Selecionar Orc');
    const tela = t.fixture.componentInstance as any;
    tela.tirarDeCena(10);
    await t.assentar();
    expect(t.cenaApi.porNpcs).toHaveBeenCalledWith(10, [10], false);
    expect(tela.selecionados().size).toBe(0);
    expect(screen.queryByRole('listitem', { name: 'Orc' })).toBeNull();
  });

  it('trocar de jogo limpa a cena', async () => {
    const t = await montar({ npcs, grupos: doisGrupos });
    const tela = t.fixture.componentInstance as any;
    tela.escolhendo.set(true);
    t.jogoId.set(null);
    await t.assentar();
    expect(tela.cena()).toBeNull();
    expect(tela.escolhendo()).toBe(false);
  });

  it('"Dano ou cura" só aparece com dois ou mais marcados', async () => {
    const t = await montar({ npcs });
    await t.marcar('Selecionar Aria');
    expect(screen.queryByRole('button', { name: /^Dano ou cura \(/ })).toBeNull();
    await t.marcar('Selecionar Bruno');
    await t.tocar('Dano ou cura (2)');
    expect(document.body.textContent).toContain('Dano ou cura em 2');
  });
});

describe('Painel do Mestre: cenas separadas (FE-204)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const cenas = [{ id: 1, nome: 'Torre', fichaIds: [1] }, { id: 2, nome: 'Porão', fichaIds: [2] }];
  const escolher = async (t: { fixture: { componentInstance: unknown }; assentar(): Promise<void> }, id: number) => {
    (t.fixture.componentInstance as any).escolherCena(id);
    await t.assentar();
  };

  it('com uma cena só, o painel fica como era, com "Nova cena"', async () => {
    await montar({ cenas: [cenas[0]] });
    expect(screen.getByRole('button', { name: 'Nova cena' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Cena' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ações de Aria' })).toBeNull();
    expect(screen.getByRole('listitem', { name: 'Bruno' })).toBeTruthy();
  });

  it('escolhida uma cena, só quem está nela aparece, e a marca não vai junto', async () => {
    const t = await montar({ cenas });
    expect(screen.getByRole('combobox', { name: 'Cena' })).toBeTruthy();
    await t.marcar('Selecionar Bruno');
    await escolher(t, 1);
    expect(screen.getByRole('listitem', { name: 'Aria' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Bruno' })).toBeNull();
    expect((t.fixture.componentInstance as any).selecionados().size).toBe(0);
  });

  it('o menu do personagem move com um toque', async () => {
    const t = await montar({ cenas });
    await t.tocar('Ações de Aria');
    fireEvent.click(screen.getByText('Mover para Porão'));
    await t.assentar();
    expect(t.cenaApi.mover).toHaveBeenCalledWith(10, [1], 2);
  });

  it('"Nova cena" cria com o nome digitado', async () => {
    const t = await montar();
    await t.tocar('Nova cena');
    fireEvent.input(screen.getByRole('textbox', { name: 'Nome *' }), { target: { value: ' Torre ' } });
    await t.assentar();
    await t.tocar('Criar cena');
    expect(t.cenaApi.criarCena).toHaveBeenCalledWith(10, 'Torre');
  });

  it('com marcados, "Mover" leva todos de uma vez', async () => {
    const t = await montar({ cenas });
    await t.marcar('Selecionar Aria');
    await t.marcar('Selecionar Bruno');
    await t.tocar('Mover (2)');
    fireEvent.click(screen.getByText('Mover para Porão'));
    await t.assentar();
    expect(t.cenaApi.mover).toHaveBeenCalledWith(10, [1, 2], 2);
  });
});
