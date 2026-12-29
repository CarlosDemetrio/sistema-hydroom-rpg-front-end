/**
 * Casca da ficha: aba inicial, carga só do que foi aberto, papel no jogo da ficha
 * e as ações. O template é trocado por um vazio (input.required em JIT); o que os
 * filhos pedem ao servidor é conferido na tela.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { vi } from 'vitest';

import { FichaDetailComponent } from './ficha-detail.component';
import { RolagensService } from '@core/services/rolagens.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { TextoPreservadoService } from '@core/services/texto-preservado.service';
import { AcessoNegadoService } from '@core/services/acesso-negado.service';
import { FilaSessaoService } from './components/ficha-sessao-tab/fila-sessao.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { lerUltimaTela } from '@core/services/ultima-tela';

interface Opcoes {
  ficha?: Record<string, unknown>;
  resumo?: Record<string, unknown>;
  aba?: string;
  /** Jogo aberto no topo */
  jogoAtivo?: number;
  /** Jogos em que a pessoa é Mestre */
  mestreEm?: number[];
  /** Jogos em que a pessoa é Jogador */
  jogadorEm?: number[];
  url?: string;
  /** É Mestre no jogo, mas está no papel de Jogador */
  modoJogador?: boolean;
  celular?: boolean;
  largo?: boolean;
  parte?: string;
  erro?: number;
  /** A ficha e o resumo ainda não responderam */
  pendente?: boolean;
  query?: Record<string, string>;
}

function montar(o: Opcoes = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Aldric', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...o.ficha };
  const resumo = {
    pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0, ...o.resumo,
  };
  const jogoAtivo = o.jogoAtivo ?? 10;
  const mestreEm = o.mestreEm ?? [];
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const router = { navigate: vi.fn(), url: o.url ?? '/jogador/fichas/1' };
  const selecionar = vi.fn();
  const toast = { success: vi.fn(), error: vi.fn(), levelUp: vi.fn() };
  const api = {
    getAparencia: vi.fn(() => of({ altura: 172, foraDaRaca: [] })),
    getFichaResumo: vi.fn(() => of(resumo)),
    concederXp: vi.fn(() => of(ficha)),
    renascimentos: vi.fn(() => of([])),
    resetarEstado: vi.fn(() => of({ ...resumo, vidaAtual: 50 })),
    atualizarStatus: vi.fn(() => of(ficha)),
    reabrirCriacao: vi.fn(() => of(ficha)),
    listCompanheiros: vi.fn(() => of([])),
  };
  Object.assign(api, { sondarFicha: vi.fn(() => of(ficha)) });
  const participantes = { meuStatus: vi.fn(() => of(null as { status: string } | null)) };
  const loader = { carregar: vi.fn(() => of(undefined)), adiantar: vi.fn(), descartarAdiantado: vi.fn() };
  const resposta = new Subject<unknown>();
  const usuario = signal<{ id: string; role: string } | null>({ id: '1', role: 'MESTRE' });

  TestBed.overrideComponent(FichaDetailComponent, { set: { template: '' } });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FichasApiService, useValue: api },
      { provide: ConfigLoaderService, useValue: loader },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: usuario, isMestre: () => true, getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: participantes },
      { provide: CurrentGameService, useValue: {
        currentGameId: () => jogoAtivo,
        availableGames: () => [...mestreEm, ...(o.jogadorEm ?? [])].map((id) => ({ id })),
      } },
      {
        provide: ContextService,
        useValue: {
          // sem usuário não há papel, como no serviço de verdade
          ehMestreAtivo: () => !!usuario() && !o.modoJogador && mestreEm.includes(jogoAtivo),
          contextOptions: () => (usuario() ? [
            ...mestreEm.map((id) => ({ key: `${id}-MESTRE`, type: 'MESTRE', jogoId: id })),
            ...(o.jogadorEm ?? []).map((id) => ({ key: `${id}-JOGADOR`, type: 'JOGADOR', jogoId: id })),
          ] : []),
          selecionar,
        },
      },
      { provide: ToastService, useValue: toast },
      { provide: TelaCelular, useValue: { celular: signal(!!o.celular), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(!!o.largo) } },
      { provide: Router, useValue: router },
      {
        provide: ActivatedRoute,
        useValue: { paramMap: params, snapshot: { queryParamMap: convertToParamMap({ ...(o.aba && { aba: o.aba }), ...(o.parte && { parte: o.parte }), ...o.query }) } },
      },
    ],
  });

  const negocio = TestBed.inject(FichaBusinessService);
  const carga = vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(
    o.erro ? throwError(() => ({ status: o.erro }))
      : o.pendente ? (resposta as never) : (of({ ficha, resumo }) as never),
  );
  const atributos = vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([{ base: 3, nivel: 1 }]) as never);
  const aptidoes = vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));
  const excluir = vi.spyOn(negocio, 'deleteFicha').mockReturnValue(of(undefined) as never);
  const duplicar = vi.spyOn(negocio, 'duplicarFicha').mockReturnValue(of({ fichaId: 99, nome: 'Cópia' }) as never);

  const fixture = TestBed.createComponent(FichaDetailComponent);
  fixture.detectChanges();
  const tela = fixture.componentInstance as unknown as Record<string, any>;
  return { fixture, tela, selecionar, responder: () => resposta.next({ ficha, resumo }), participantes, usuario, router, api: api as typeof api & { sondarFicha: ReturnType<typeof vi.fn> }, loader, toast, params, carga, atributos, aptidoes, excluir, duplicar };
}

describe('FichaDetailComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.documentElement.style.removeProperty('--barra-abas-altura');
  });

  describe('reabrir criação', () => {
    const mestre = { mestreEm: [10] };

    it.each([
      ['ficha ativa que nunca renasceu', {}, true],
      ['ficha com renascimento zerado', { resumo: { renascimento: { renascimentos: 0, ascensoes: 0 } } }, true],
      ['rascunho', { ficha: { status: 'RASCUNHO' } }, false],
      ['NPC', { ficha: { isNpc: true } }, false],
      ['companheiro', { ficha: { donoFichaId: 5 } }, false],
      ['quem já renasceu', { resumo: { renascimento: { renascimentos: 1, ascensoes: 0 } } }, false],
      ['quem já ascendeu', { resumo: { renascimento: { renascimentos: 0, ascensoes: 1 } } }, false],
    ])('%s', (_caso, extra, aparece) => {
      const t = montar({ ...mestre, ...extra } as never);
      expect(t.tela['podeReabrir']()).toBe(aparece);
    });

    it('não aparece para o jogador', () => {
      expect(montar({ jogadorEm: [10] } as never).tela['podeReabrir']()).toBe(false);
    });

    it('confirma, reabre e relê a ficha', () => {
      const t = montar(mestre as never);
      const perguntar = vi.spyOn(t.fixture.debugElement.injector.get(ConfirmationService), 'confirm')
        .mockImplementation(function (this: ConfirmationService) { return this; });
      t.tela['abrirReabertura']();

      const dialogo = perguntar.mock.calls[0][0];
      expect(dialogo.message).toBe(
        'Reabrir a criação de Aldric? A ficha volta a rascunho e o jogador pode refazer as compras até finalizar de novo.',
      );
      expect(t.api.reabrirCriacao).not.toHaveBeenCalled();
      const leituras = t.carga.mock.calls.length;
      dialogo.accept!();
      expect(t.api.reabrirCriacao).toHaveBeenCalledWith(1);
      expect(t.carga.mock.calls.length).toBeGreaterThan(leituras);
    });
  });

  it('lê a aparência e "Editar aparência" abre o passo 1', () => {
    const t = montar();
    expect(t.api.getAparencia).toHaveBeenCalledWith(1);

    t.tela['editarAparencia']();

    expect(t.router.navigate).toHaveBeenCalledWith(['/jogador', 'fichas', 1, 'edit'], {
      queryParams: { passo: 1 },
    });
  });

  describe('ficha de outro jogo (FE-110)', () => {
    it.each([
      ['/jogador/fichas/1', { jogadorEm: [10, 20] }, '20-JOGADOR', { ficha: { jogoId: 20 } }],
      ['/mestre/fichas/1', { mestreEm: [10, 20] }, '20-MESTRE', { ficha: { jogoId: 20 } }],
    ])('em %s passa o seletor para o jogo da ficha, sem sair dela', (url, papeis, key, extra) => {
      const t = montar({ url, ...papeis, ...extra });

      expect(t.selecionar).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ key }));
      expect(t.router.navigate).not.toHaveBeenCalledWith(expect.arrayContaining(['fichas']), expect.anything());
      expect(t.tela['jogoDaTela']()).toBe(20);
    });

    it('com outro papel no jogo da ficha, usa o papel de lá e fica no mesmo endereço', () => {
      const t = montar({ url: '/jogador/fichas/1', mestreEm: [20], jogadorEm: [10], ficha: { jogoId: 20 } });

      expect(t.selecionar).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ key: '20-MESTRE' }));
      expect(t.router.navigate).not.toHaveBeenCalledWith(expect.arrayContaining(['fichas']), expect.anything());
    });

    it('sem acesso ao jogo não troca nada', () => {
      const t = montar({ erro: 403, jogadorEm: [10] });

      expect(t.selecionar).not.toHaveBeenCalled();
      expect(t.tela['erro']()).toBe('sem-acesso');
    });
  });

  describe('resposta atrasada e "Voltar ao jogo" (FE-110)', () => {
    beforeEach(() => sessionStorage.clear());

    it('ficha que responde depois de a pessoa sair não troca o seletor', () => {
      const t = montar({ pendente: true, jogadorEm: [10, 20], ficha: { jogoId: 20 } });

      t.fixture.destroy();
      t.responder();

      expect(t.selecionar).not.toHaveBeenCalled();
    });

    it('antes de a ficha chegar, não há de que jogo guardar', () => {
      montar({ url: '/mestre/fichas/1', pendente: true, mestreEm: [10, 20], ficha: { jogoId: 20 } });

      expect(lerUltimaTela()).toBeNull();
    });

    it.each([
      ['com o seletor passando para ele', { mestreEm: [10, 20] }],
      ['sem o seletor poder passar (ADMIN de fora)', { mestreEm: [10] }],
    ])('guarda a tela com o jogo da ficha, %s', (_caso, papeis) => {
      montar({ url: '/mestre/fichas/1', ...papeis, ficha: { jogoId: 20 } });

      expect(lerUltimaTela()).toEqual({ jogoId: 20, url: '/mestre/fichas/1' });
    });
  });

  it('jogador olhando NPC não pede a aparência', () => {
    const t = montar({ ficha: { isNpc: true } });
    expect(t.api.getAparencia).not.toHaveBeenCalled();
  });

  it('sessão que cai não troca a ficha de NPC do Mestre para o resumo do jogador', () => {
    const t = montar({ ficha: { isNpc: true }, mestreEm: [10] });
    expect(t.tela['somenteResumo']()).toBe(false);
    t.usuario.set(null);
    expect(t.tela['somenteResumo']()).toBe(false);
  });

  it('NPC travado: fica só na tela de nome e imagem, sem pedir mais nada', () => {
    const t = montar({ ficha: { isNpc: true, jogadorTemAcessoStats: false } });

    expect(t.tela['travada']()).toBe(true);
    expect(t.tela['erro']()).toBeNull();
    t.tela['relerResumo']();
    t.tela['aoMudarEstado']();

    expect(t.api.getFichaResumo).not.toHaveBeenCalled();
    expect(t.api.getAparencia).not.toHaveBeenCalled();
    expect(t.atributos).not.toHaveBeenCalled();
    expect(t.loader.carregar).not.toHaveBeenCalled();
  });

  it('ficha já aberta por inteiro segue pedindo ficha e resumo juntos ao reler', () => {
    const t = montar();

    t.tela['atualizarTudo']();
    expect(t.carga).toHaveBeenLastCalledWith(1, true);
    t.tela['relerDeFora'](false);
    expect(t.carga).toHaveBeenLastCalledWith(1, true);
    localStorage.clear();
  });

  it('NPC liberado não é travado', () => {
    const t = montar({ ficha: { isNpc: true, jogadorTemAcessoStats: null } });
    expect(t.tela['travada']()).toBe(false);
  });

  it.each([['Pista no poço'], [null]])(
    '(FE-67) conta bloqueada ou sessão vencida com o editor aberto (%s): sai sem perguntar e leva o texto', (texto) => {
      const t = montar({ aba: 'diario' });
      const perguntar = vi.fn(() => false);
      t.tela['diario'] = () => ({ textoNaoSalvo: () => texto, podeSair: perguntar });
      t.usuario.set(null);

      expect(t.tela['podeSair']()).toBe(true);
      expect(perguntar).not.toHaveBeenCalled();
      expect(TestBed.inject(TextoPreservadoService).texto()).toBe(texto);
    });

  describe('conceder XP com motivo (FE-35)', () => {
    const abrirDialogo = (motivo: string) => {
      const t = montar({ mestreEm: [10] });
      t.tela['dialogXpVisivel'].set(true);
      t.tela['quantidadeXp'].set(500);
      t.tela['motivoXp'].set(motivo);
      const perguntar = vi.spyOn(t.fixture.debugElement.injector.get(ConfirmationService), 'confirm');
      return { ...t, perguntar };
    };

    it('manda o motivo, e um segundo toque durante o envio não concede de novo', () => {
      const t = abrirDialogo(' Matou o chefe ');
      t.api.concederXp.mockReturnValue(new Subject() as never);
      t.tela['concederXp']();
      t.tela['concederXp']();

      expect(t.api.concederXp).toHaveBeenCalledExactlyOnceWith(1, 500, 'Matou o chefe');
    });

    it('fechar com motivo escrito pergunta; enviando, não oferece descartar', () => {
      const t = abrirDialogo('Matou o chefe');
      t.tela['fecharDialogXp']();
      expect(t.perguntar.mock.lastCall![0].acceptButtonProps.label).toBe('Descartar');

      t.api.concederXp.mockReturnValue(new Subject() as never);
      t.tela['concederXp']();
      t.tela['fecharDialogXp']();
      expect(t.perguntar.mock.lastCall![0].header).toBe('Ainda salvando');
      expect(t.perguntar.mock.lastCall![0].acceptButtonProps.label).toBe('Sair');
    });

    it('o campo de XP abre vazio, não com 0, e volta vazio depois de conceder', () => {
      const t = montar({ mestreEm: [10] });
      expect(t.tela['quantidadeXp']()).toBeNull();

      t.tela['concederXp']();
      expect(t.api.concederXp).not.toHaveBeenCalled();

      t.tela['quantidadeXp'].set(500);
      t.tela['concederXp']();
      expect(t.tela['quantidadeXp']()).toBeNull();
    });

    it('sem motivo escrito, fecha sem perguntar', () => {
      const t = abrirDialogo('');
      t.tela['fecharDialogXp']();

      expect(t.perguntar).not.toHaveBeenCalled();
      expect(t.tela['dialogXpVisivel']()).toBe(false);
    });
  });

  describe('quem perdeu o acesso (FE-57)', () => {
    const saiu = () => throwError(() => ({ status: 403, error: { message: 'Você não participa mais deste jogo.' } }));
    const negar = (avisar = vi.fn()) => {
      TestBed.inject(AcessoNegadoService).negado(avisar);
      return avisar;
    };

    it('403 numa aba e a ficha também recusada: some tudo, sem o aviso solto', () => {
      const t = montar({ aba: 'mochila' });
      t.api.sondarFicha.mockReturnValue(saiu());
      const avisar = negar();
      expect(t.tela['erro']()).toBe('saiu');
      expect(t.tela['ficha']()).toBeNull();
      expect(t.tela['resumo']()).toBeNull();
      expect(t.tela['aparencia']()).toBeNull();
      expect(t.tela['aguardandoMestre']()).toBe(false);
      expect(avisar).not.toHaveBeenCalled();
      expect(t.participantes.meuStatus).toHaveBeenCalledWith(10);
      t.tela['irParaMeusJogos']();
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/jogador/jogos']);
    });

    it('texto do Diário em edição fica na tela de quem saiu, para copiar', async () => {
      const t = montar({ aba: 'diario' });
      t.tela['diario'] = () => ({ textoNaoSalvo: () => 'Pista\n\nA chave está no poço' });
      t.api.sondarFicha.mockReturnValue(saiu());
      negar();
      expect(t.tela['textoPerdido']()).toBe('Pista\n\nA chave está no poço');
      expect(t.tela['seguraTela']()).toBe(true);
    });

    it('releitura do canal recusada antes da sonda responder: pendente não vira "saiu do jogo"', () => {
      const t = montar({ aba: 'mochila' });
      const sonda = new Subject<never>();
      t.api.sondarFicha.mockReturnValue(sonda);
      t.participantes.meuStatus.mockReturnValue(of({ status: 'PENDENTE' }));
      vi.spyOn(TestBed.inject(FichaBusinessService), 'loadFichaCompleta').mockReturnValue(saiu());
      negar();
      t.tela['relerDeFora'](false);
      expect(t.tela['erro']()).toBeNull();
      sonda.error({ status: 403, error: { message: 'Você não participa mais deste jogo.' } });
      expect(t.tela['erro']()).toBe('saiu');
      expect(t.tela['aguardandoMestre']()).toBe(true);
    });

    it('pendente lê que está aguardando o Mestre', () => {
      const t = montar();
      t.api.sondarFicha.mockReturnValue(saiu());
      t.participantes.meuStatus.mockReturnValue(of({ status: 'PENDENTE' }));
      negar();
      expect(t.tela['aguardandoMestre']()).toBe(true);
    });

    it('403 de outra coisa: a ficha fica e o aviso sai como antes', () => {
      const t = montar();
      const avisar = negar();
      expect(t.tela['erro']()).toBeNull();
      expect(avisar).toHaveBeenCalledTimes(1);
    });
  });

  describe('ficha excluída com a tela aberta (FE-174)', () => {
    const sumiu = () => throwError(() => ({ status: 404, error: { message: 'Ficha não encontrada' } }));
    const gravacaoRecusada = () => TestBed.inject(AcessoNegadoService).naoAchado();

    it('gravação recusada com 404 e a ficha também: tela de ficha indisponível, sem "Tentar de novo"', () => {
      const t = montar();
      const fila = TestBed.inject(FilaSessaoService).abrir(1);
      const descartar = vi.spyOn(fila, 'descartar');
      t.api.sondarFicha.mockReturnValue(sumiu());
      gravacaoRecusada();
      expect(t.tela['erro']()).toBe('sem-acesso');
      expect(t.tela['ficha']()).toBeNull();
      expect(descartar).toHaveBeenCalledTimes(1);
    });

    it('não mexe na fila de outra ficha', () => {
      const t = montar();
      const outra = vi.spyOn(TestBed.inject(FilaSessaoService).abrir(2), 'descartar');
      t.api.sondarFicha.mockReturnValue(sumiu());
      gravacaoRecusada();
      expect(outra).not.toHaveBeenCalled();
    });

    it('404 de outra coisa: a ficha fica', () => {
      const t = montar();
      gravacaoRecusada();
      expect(t.tela['erro']()).toBeNull();
      expect(t.tela['ficha']()).not.toBeNull();
    });

    const leitura = (fichaId = 1) => {
      const avisar = vi.fn();
      TestBed.inject(AcessoNegadoService).fichaNaoAchada(fichaId, avisar);
      return avisar;
    };

    it('leitura dela com 404: a tela diz, o aviso não sai por cima', () => {
      const t = montar();
      t.api.sondarFicha.mockReturnValue(sumiu());
      const avisar = leitura();
      const atrasada = leitura();
      expect(t.tela['erro']()).toBe('sem-acesso');
      expect(avisar).not.toHaveBeenCalled();
      expect(atrasada).not.toHaveBeenCalled();
    });

    it('leituras que chegam antes da resposta da conferência também esperam', () => {
      const t = montar();
      const sonda = new Subject<never>();
      t.api.sondarFicha.mockReturnValue(sonda);
      const avisos = [leitura(), leitura()];
      avisos.forEach((a) => expect(a).not.toHaveBeenCalled());
      sonda.error({ status: 404 });
      avisos.forEach((a) => expect(a).not.toHaveBeenCalled());
      expect(t.api.sondarFicha).toHaveBeenCalledTimes(1);
    });

    it('404 de outra coisa dentro da ficha: avisa como sempre', () => {
      montar();
      expect(leitura()).toHaveBeenCalledTimes(1);
    });

    it('404 de outra ficha continua avisando, mesmo com esta indisponível', () => {
      const t = montar();
      t.api.sondarFicha.mockReturnValue(sumiu());
      leitura();
      expect(leitura(2)).toHaveBeenCalledTimes(1);
    });

    it('conferência que falha por outro motivo: os avisos saem e a ficha fica', () => {
      const t = montar();
      const sonda = new Subject<never>();
      t.api.sondarFicha.mockReturnValue(sonda);
      const avisos = [leitura(), leitura()];
      sonda.error({ status: 500 });
      avisos.forEach((a) => expect(a).toHaveBeenCalledTimes(1));
      expect(t.tela['erro']()).toBeNull();
    });

    it('gravação e leitura recusadas juntas: uma conferência só', () => {
      const t = montar();
      const sonda = new Subject<never>();
      t.api.sondarFicha.mockReturnValue(sonda);
      gravacaoRecusada();
      const avisar = leitura();
      sonda.error({ status: 404 });
      expect(t.api.sondarFicha).toHaveBeenCalledTimes(1);
      expect(avisar).not.toHaveBeenCalled();
      expect(t.tela['erro']()).toBe('sem-acesso');
    });

    it('sair da tela com a conferência no ar solta os avisos segurados, uma vez', () => {
      const t = montar();
      t.api.sondarFicha.mockReturnValue(new Subject<never>());
      const avisos = [leitura(), leitura()];
      t.fixture.destroy();
      avisos.forEach((a) => expect(a).toHaveBeenCalledTimes(1));
    });

    it('texto do Diário em edição continua à vista', () => {
      const t = montar({ aba: 'diario' });
      t.tela['diario'] = () => ({ textoNaoSalvo: () => 'A chave está no poço' });
      t.api.sondarFicha.mockReturnValue(sumiu());
      gravacaoRecusada();
      expect(t.tela['textoPerdido']()).toBe('A chave está no poço');
    });
  });

  describe('aba inicial', () => {
    it('ficha ativa abre em Sessão, sem pedir atributos nem aptidões', () => {
      const t = montar();
      expect(t.tela['abaAtiva']()).toBe('sessao');
      expect([...t.tela['visitadas']()]).toEqual(['sessao']);
      expect(t.atributos).not.toHaveBeenCalled();
      expect(t.aptidoes).not.toHaveBeenCalled();
      expect(t.loader.carregar).toHaveBeenCalledWith(10);
    });

    it('?aba=mochila abre a Mochila', () => {
      const t = montar({ aba: 'mochila' });
      expect([...t.tela['visitadas']()]).toEqual(['mochila']);
    });

    it('rascunho, morta e abandonada abrem em Ficha', () => {
      for (const status of ['RASCUNHO', 'MORTA', 'ABANDONADA']) {
        expect(montar({ ficha: { status } }).tela['abaAtiva']()).toBe('ficha');
        TestBed.resetTestingModule();
      }
    });

    it('o toque no retrato abre o Diário em Imagens', () => {
      const t = montar();
      t.tela['abrirImagens']();
      expect(t.tela['abaAtiva']()).toBe('diario');
      expect(t.tela['secaoDoDiario']()).toBe('imagens');
    });

    it('já no Diário, o retrato só muda a parte', () => {
      const t = montar({ aba: 'diario' });
      t.router.navigate.mockClear();
      t.tela['abrirImagens']();
      expect(t.tela['secaoDoDiario']()).toBe('imagens');
      expect(t.router.navigate).not.toHaveBeenCalled();
    });

    it.each([
      [{ aba: 'diario', query: { secao: 'imagens' } }, 'imagens'],
      [{ aba: 'diario', query: { secao: 'outra' } }, 'anotacoes'],
      [{ aba: 'mochila', query: { secao: 'imagens' } }, 'anotacoes'],
    ])('o endereço %o abre o Diário em %s', (opcoes, secao) => {
      expect(montar(opcoes).tela['secaoDoDiario']()).toBe(secao);
    });

    it('trocar de aba grava ?aba= sem criar histórico', () => {
      const t = montar();
      t.tela['onTabChange']('diario');
      expect(t.router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
        queryParams: { aba: 'diario' }, replaceUrl: true,
      }));
    });

    it('NPC visto por jogador não tem abas nem pede mais nada', () => {
      const t = montar({ ficha: { isNpc: true, jogadorId: null } });
      expect(t.tela['somenteResumo']()).toBe(true);
      expect(t.tela['visitadas']().size).toBe(0);
      expect(t.loader.carregar).not.toHaveBeenCalled();
      expect(t.atributos).not.toHaveBeenCalled();
    });
  });

  describe('partes da aba Ficha (FE-120)', () => {
    afterEach(() => localStorage.clear());

    const desligarAptidoes = () =>
      localStorage.setItem('regras:10', JSON.stringify({ desligadas: ['APTIDOES'], afetaVida: true }));
    const rotulos = (t: ReturnType<typeof montar>) => t.tela['opcoesDeParte']().map((o: { rotulo: string }) => o.rotulo);

    it('abre em Números, com as três partes', () => {
      const t = montar({ aba: 'ficha' });
      expect(t.tela['parteAberta']()).toBe('numeros');
      expect(rotulos(t)).toEqual(['Números', 'Aptidões', 'Personagem']);
    });

    it('?parte=aptidoes abre direto', () => {
      const t = montar({ aba: 'ficha', parte: 'aptidoes' });
      expect(t.tela['parteAberta']()).toBe('aptidoes');
    });

    it('endereço ruim cai em Números', () => {
      const t = montar({ aba: 'ficha', parte: 'xyz' });
      expect(t.tela['parteAberta']()).toBe('numeros');
    });

    it('trocar de parte grava no endereço sem criar histórico, e não repete as listas', () => {
      const t = montar({ aba: 'ficha' });

      t.tela['trocarParte']('personagem');

      expect(t.router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
        queryParams: { aba: 'ficha', parte: 'personagem' }, replaceUrl: true,
      }));
      expect(t.atributos).toHaveBeenCalledTimes(1);
      expect(t.aptidoes).toHaveBeenCalledTimes(1);
    });

    it('sair da aba Ficha tira a parte do endereço, e voltar a põe de novo', () => {
      const t = montar({ aba: 'ficha', parte: 'personagem' });

      t.tela['onTabChange']('diario');
      expect(t.router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
        queryParams: { aba: 'diario', parte: null },
      }));
      t.tela['onTabChange']('ficha');
      expect(t.router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
        queryParams: { aba: 'ficha', parte: 'personagem' },
      }));
    });

    it('aptidões desligadas com a parte pedida: vai para Números e a opção não existe', () => {
      desligarAptidoes();
      const t = montar({ aba: 'ficha', parte: 'aptidoes' });
      TestBed.tick();

      expect(t.tela['parteAberta']()).toBe('numeros');
      expect(rotulos(t)).toEqual(['Números', 'Personagem']);
      expect(t.router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
        queryParams: { aba: 'ficha', parte: null },
      }));
    });

    it('largo: Números fica à parte e o seletor abre em Aptidões, mesmo com ?parte=numeros', () => {
      const t = montar({ aba: 'ficha', parte: 'numeros', largo: true });
      expect(t.tela['emColunas']()).toBe(true);
      expect(t.tela['parteAberta']()).toBe('aptidoes');
      expect(rotulos(t)).toEqual(['Aptidões', 'Personagem']);
    });

    it('largo sem aptidões no jogo: Personagem', () => {
      desligarAptidoes();
      const t = montar({ aba: 'ficha', largo: true });
      expect(t.tela['parteAberta']()).toBe('personagem');
      expect(rotulos(t)).toEqual(['Personagem']);
    });

    it('largo com o painel de NPC: uma coluna só', () => {
      const t = montar({ aba: 'ficha', largo: true, mestreEm: [10], ficha: { isNpc: true } });
      expect(t.tela['emColunas']()).toBe(false);
      expect(rotulos(t)).toEqual(['Números', 'Aptidões', 'Personagem']);
    });
  });

  describe('regras pedidas junto com a ficha', () => {
    afterEach(() => localStorage.clear());

    it('Mestre: pede antes de a ficha responder', () => {
      const t = montar({ mestreEm: [10], pendente: true });
      expect(t.loader.adiantar).toHaveBeenCalledWith(10);
      expect(t.loader.carregar).not.toHaveBeenCalled();
      t.responder();
      expect(t.loader.carregar).toHaveBeenCalledWith(10);
      expect(t.loader.descartarAdiantado).toHaveBeenCalled();
    });

    it('ficha de outro jogo: carrega o certo e descarta o adiantado', () => {
      const t = montar({ mestreEm: [10], ficha: { jogoId: 2 }, pendente: true });
      t.responder();
      expect(t.loader.carregar).toHaveBeenCalledWith(2);
      expect(t.loader.descartarAdiantado).toHaveBeenCalled();
    });

    it('jogador sem saber se a ficha é completa: espera a ficha', () => {
      const t = montar({ pendente: true });
      expect(t.loader.adiantar).not.toHaveBeenCalled();
    });

    it('jogador que já abriu a ficha completa neste aparelho: pede junto', () => {
      montar();
      TestBed.resetTestingModule();
      const t = montar({ pendente: true });
      expect(t.loader.adiantar).toHaveBeenCalledWith(10);
    });

    it('só resumo não pede, nem na segunda vez', () => {
      montar({ ficha: { isNpc: true, jogadorId: null } });
      TestBed.resetTestingModule();
      const t = montar({ ficha: { isNpc: true, jogadorId: null }, pendente: true });
      t.responder();
      expect(t.loader.adiantar).not.toHaveBeenCalled();
      expect(t.loader.carregar).not.toHaveBeenCalled();
    });

    it('trocar de ficha descarta o adiantado da anterior, mesmo sem ter o que adiantar', () => {
      const t = montar({ pendente: true });
      t.loader.descartarAdiantado.mockClear();
      t.params.next(convertToParamMap({ id: '2' }));
      expect(t.loader.adiantar).not.toHaveBeenCalled();
      expect(t.loader.descartarAdiantado).toHaveBeenCalled();
    });

    it('ficha que falha descarta o adiantado', () => {
      const t = montar({ mestreEm: [10], erro: 500 });
      expect(t.loader.descartarAdiantado).toHaveBeenCalled();
    });
  });

  describe('papel no jogo da ficha', () => {
    it('Mestre no jogo do topo, jogador no jogo da ficha: sem ações de Mestre', () => {
      const t = montar({ ficha: { jogoId: 2 }, jogoAtivo: 1, mestreEm: [1] });
      expect(t.tela['isMestre']()).toBe(false);
      expect(t.tela['podeResetar']()).toBe(false);
      expect(t.tela['userRole']()).toBe('JOGADOR');
    });

    it('jogador no jogo do topo, Mestre no jogo da ficha: com ações de Mestre', () => {
      const t = montar({ ficha: { jogoId: 2 }, jogoAtivo: 1, mestreEm: [2] });
      expect(t.tela['isMestre']()).toBe(true);
      expect(t.tela['userRole']()).toBe('MESTRE');
    });

    it('só NPC pode ser excluído', () => {
      expect(montar({ mestreEm: [10] }).tela['podeDeletar']()).toBe(false);
      TestBed.resetTestingModule();
      expect(montar({ mestreEm: [10], ficha: { isNpc: true } }).tela['podeDeletar']()).toBe(true);
    });
  });

  describe('releituras', () => {
    it('outra pessoa mexeu: a aparência é relida junto', () => {
      const t = montar();
      t.api.getAparencia.mockReturnValue(of({ altura: 188, foraDaRaca: [] }));

      t.tela['relerDeFora'](false);

      expect(t.tela['aparencia']()).toMatchObject({ altura: 188 });
    });

    it('abrir a aba Ficha relê atributos a cada visita e soma os pontos', () => {
      const t = montar({ resumo: { pontosAtributoDisponiveis: 2 } });
      t.tela['onTabChange']('ficha');
      t.tela['onTabChange']('sessao');
      t.tela['onTabChange']('ficha');
      expect(t.atributos).toHaveBeenCalledTimes(2);
      expect(t.tela['pontosAtributo']()).toEqual({ usados: 4, total: 6 });
    });

    it('mudança na Sessão relê o resumo e avisa a prospecção', () => {
      const t = montar();
      t.tela['aoMudarEstado']();
      expect(t.api.getFichaResumo).toHaveBeenCalledWith(1);
      expect(t.tela['estadoMudou']()).toBe(1);
    });

    it('depois de conceder XP, só a aba aberta continua montada', () => {
      const t = montar({ mestreEm: [10] });
      t.tela['onTabChange']('vantagens');
      t.tela['quantidadeXp'].set(100);
      t.tela['concederXp']();
      expect(t.api.concederXp).toHaveBeenCalledWith(1, 100);
      expect([...t.tela['visitadas']()]).toEqual(['vantagens']);
      expect(t.tela['loading']()).toBe(false);
    });

    it('não concede XP zerado', () => {
      const t = montar({ mestreEm: [10] });
      t.tela['concederXp']();
      expect(t.api.concederXp).not.toHaveBeenCalled();
    });

    it('trocar o id da rota carrega a outra ficha e zera as abas', () => {
      const t = montar({ aba: 'mochila' });
      t.params.next(convertToParamMap({ id: '99' }));
      expect(t.carga).toHaveBeenLastCalledWith(99);
      expect(t.tela['fichaId']()).toBe(99);
    });
  });

  describe('pontos e ações do celular', () => {
    const resumo = { pontosAtributoDisponiveis: 1, pontosAptidaoDisponiveis: 2, pontosVantagemDisponiveis: 1 };

    it('o aviso soma os saldos e só a aba Ficha tem a ação de distribuir', () => {
      const t = montar({ resumo, celular: true });
      expect(t.tela['textoDosPontos']()).toBe('Você tem 1 ponto de atributo, 2 de aptidão e 1 de vantagem para usar.');
      expect(t.tela['acaoDaTela']()).toBeNull();
      t.tela['onTabChange']('ficha');
      expect(t.tela['acaoDaTela']().rotulo).toBe('Distribuir pontos');
    });

    it('um tipo só de ponto: o botão diz quantos', () => {
      const t = montar({ resumo: { pontosAptidaoDisponiveis: 3 }, celular: true });
      t.tela['onTabChange']('ficha');
      expect(t.tela['acaoDaTela']().rotulo).toBe('Distribuir pontos (3)');
    });

    it('saldo negativo pede para retirar', () => {
      const t = montar({ resumo: { pontosAptidaoDisponiveis: -2 } });
      expect(t.tela['textoDosPontos']()).toBe('Retire 2 pontos de aptidão.');
    });

    it('rascunho oferece continuar no assistente', () => {
      const t = montar({ ficha: { status: 'RASCUNHO' }, celular: true });
      t.tela['acaoDaTela']().executar();
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/jogador/fichas/criar'], { queryParams: { fichaId: 1 } });
    });

    it('reserva a altura da barra de abas no celular e devolve ao sair', () => {
      const t = montar({ celular: true });
      TestBed.tick();
      const raiz = document.documentElement.style;
      expect(raiz.getPropertyValue('--barra-abas-altura')).toContain('56px');
      t.fixture.destroy();
      expect(raiz.getPropertyValue('--barra-abas-altura')).toBe('');
    });
  });

  describe('ações', () => {
    it('excluir NPC volta para a lista de NPCs', () => {
      const t = montar({ mestreEm: [10], ficha: { isNpc: true } });
      t.tela['deletarFicha']();
      expect(t.excluir).toHaveBeenCalledWith(1);
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/mestre', 'npcs']);
    });

    it('duplicar avisa que a cópia é rascunho e abre a cópia', () => {
      const t = montar();
      t.tela['novoNomeDuplicar'].set(' Cópia ');
      t.tela['confirmarDuplicar']();
      expect(t.duplicar).toHaveBeenCalledWith(1, { novoNome: 'Cópia', manterJogador: false });
      expect(t.toast.success).toHaveBeenCalledWith(expect.stringContaining('rascunho'));
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/jogador', 'fichas', 99]);
    });

    it('marcar como morto pede confirmação antes de gravar', () => {
      const t = montar({ mestreEm: [10] });
      const confirmar = vi.spyOn(t.fixture.debugElement.injector.get(ConfirmationService), 'confirm');
      t.tela['abrirConfirmacaoStatus']('MORTA');
      expect(t.api.atualizarStatus).not.toHaveBeenCalled();
      confirmar.mock.calls[0][0].accept!();
      expect(t.api.atualizarStatus).toHaveBeenCalledWith(1, 'MORTA');
    });

    it('restaurar troca o resumo pela resposta', () => {
      const t = montar({ mestreEm: [10] });
      t.tela['executarResetarEstado']();
      expect(t.tela['resumo']().vidaAtual).toBe(50);
    });
  });

  describe('visibilidade do NPC', () => {
    const update = { visivelGlobalmente: true, jogadoresComAcesso: [2] };

    it('salvar pelo diálogo refaz o painel lateral', () => {
      const t = montar({ mestreEm: [10], ficha: { isNpc: true } });
      t.tela['drawerVisibilidadeAberto'].set(true);
      t.tela['onVisibilidadeAtualizada'](update);
      expect(t.tela['versaoVisibilidade']()).toBe(1);
    });

    it('salvar pelo painel lateral não o refaz, para o aviso não sumir', () => {
      const t = montar({ mestreEm: [10], ficha: { isNpc: true } });
      t.tela['onVisibilidadeAtualizada'](update);
      expect(t.tela['versaoVisibilidade']()).toBe(0);
    });
  });

  describe('falha ao ler atributos e aptidões', () => {
    const falha = () => throwError(() => ({ status: 500 }));

    it('marca o erro, e tentar de novo limpa', () => {
      const t = montar();
      t.atributos.mockReturnValueOnce(falha() as never);
      t.aptidoes.mockReturnValueOnce(falha() as never);
      t.tela['onTabChange']('ficha');
      expect(t.tela['erroAtributos']()).toBe(true);
      expect(t.tela['erroAptidoes']()).toBe(true);
      expect(t.tela['loadingAtributos']()).toBe(false);
      t.tela['carregarListas'](1);
      expect(t.tela['erroAtributos']()).toBe(false);
      expect(t.tela['erroAptidoes']()).toBe(false);
    });

    it('erro atrasado da ficha anterior não mexe na atual', () => {
      const t = montar();
      const atributos = new Subject<never>();
      const aptidoes = new Subject<never>();
      t.atributos.mockReturnValueOnce(atributos);
      t.aptidoes.mockReturnValueOnce(aptidoes);
      t.tela['onTabChange']('ficha');
      t.tela['fichaId'].set(99);
      atributos.error({ status: 500 });
      aptidoes.error({ status: 500 });
      expect(t.tela['erroAtributos']()).toBe(false);
      expect(t.tela['erroAptidoes']()).toBe(false);
      expect(t.tela['loadingAtributos']()).toBe(true);
      expect(t.tela['loadingAptidoes']()).toBe(true);
    });
  });

  describe('resumo fora de ordem', () => {
    it('a resposta antiga não sobrescreve a nova', () => {
      const t = montar();
      const primeiro = new Subject<never>();
      const segundo = new Subject<never>();
      t.api.getFichaResumo.mockReturnValueOnce(primeiro).mockReturnValueOnce(segundo);
      t.tela['relerResumo']();
      t.tela['relerResumo']();
      segundo.next({ vidaAtual: 5 } as never);
      primeiro.next({ vidaAtual: 9 } as never);
      expect(t.tela['resumo']().vidaAtual).toBe(5);
    });

    it('releitura pendente não desfaz o que o restaurar gravou', () => {
      const t = montar({ mestreEm: [10] });
      const antigo = new Subject<never>();
      t.api.getFichaResumo.mockReturnValueOnce(antigo);
      t.tela['relerResumo']();
      t.tela['executarResetarEstado']();
      antigo.next({ vidaAtual: 1 } as never);
      expect(t.tela['resumo']().vidaAtual).toBe(50);
    });

    it('nem o que o atualizarTudo gravou', () => {
      const t = montar({ resumo: { vidaAtual: 30 } });
      const antigo = new Subject<never>();
      t.api.getFichaResumo.mockReturnValueOnce(antigo);
      t.tela['relerResumo']();
      t.tela['atualizarTudo']();
      antigo.next({ vidaAtual: 1 } as never);
      expect(t.tela['resumo']().vidaAtual).toBe(30);
    });
  });

  describe('restaurar e trocar de ficha', () => {
    it('a resposta da ficha anterior não entra na atual', () => {
      const t = montar({ mestreEm: [10] });
      const resposta = new Subject<never>();
      t.api.resetarEstado.mockReturnValueOnce(resposta);
      t.tela['executarResetarEstado']();
      t.tela['fichaId'].set(99);
      resposta.next({ vidaAtual: 50 } as never);
      expect(t.tela['resumo']().vidaAtual).toBeUndefined();
      expect(t.tela['resetando']()).toBe(false);
      expect(t.toast.success).not.toHaveBeenCalled();
    });
  });

  describe('rótulo com saldo negativo', () => {
    it('com algum saldo negativo vira "Ajustar pontos", sem contagem', () => {
      const t = montar({ resumo: { pontosAtributoDisponiveis: 1, pontosAptidaoDisponiveis: -3 }, celular: true });
      t.tela['onTabChange']('ficha');
      expect(t.tela['rotuloDosPontos']()).toBe('Ajustar pontos');
      expect(t.tela['acaoDaTela']().rotulo).toBe('Ajustar pontos');
    });
  });

  describe('erro ao abrir', () => {
    it('404 e 403 dizem que não há acesso; o resto oferece tentar de novo', () => {
      expect(montar({ erro: 404 }).tela['erro']()).toBe('sem-acesso');
      TestBed.resetTestingModule();
      expect(montar({ erro: 500 }).tela['erro']()).toBe('falha');
    });
  });

  describe('NPC e a trava de pontos (FE-111, FE-206)', () => {
    it('sem limite, saldo negativo de atributo e de aptidão não vira "Retire"', () => {
      const t = montar({ ficha: { isNpc: true, status: 'ATIVA', semLimiteDePontos: true }, mestreEm: [10],
        resumo: { pontosAtributoDisponiveis: -3, pontosAptidaoDisponiveis: -1, pontosVantagemDisponiveis: 6 } });

      expect(t.tela['textoDosPontos']()).toBe('O personagem tem 6 pontos de vantagem para usar.');
    });

    it('com a trava, o que passou aparece como em ficha de jogador', () => {
      const t = montar({ ficha: { isNpc: true, status: 'ATIVA', semLimiteDePontos: false }, mestreEm: [10],
        resumo: { pontosAtributoDisponiveis: -3, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0 } });

      expect(t.tela['textoDosPontos']()).toContain('3 pontos de atributo');
    });

    it('o interruptor grava, e se falhar volta ao que estava', () => {
      const t = montar({ ficha: { isNpc: true, status: 'ATIVA', semLimiteDePontos: false }, mestreEm: [10] });
      const resposta = new Subject<unknown>();
      const updateFicha = vi.fn(() => resposta);
      Object.assign(t.tela['fichasApiService'], { updateFicha });

      t.tela['mudarLimite'](true);
      expect(updateFicha).toHaveBeenCalledWith(1, { semLimiteDePontos: true });
      expect(t.tela['semLimite']()).toBe(true);
      expect(t.tela['mudandoLimite']()).toBe(true);

      resposta.error({ status: 500 });
      expect(t.tela['semLimite']()).toBe(false);
      expect(t.tela['mudandoLimite']()).toBe(false);
    });

    it('jogador olhando o NPC não vê interruptor nem quadro', () => {
      const t = montar({ ficha: { isNpc: true, status: 'ATIVA' }, resumo: { pontos: null } });
      expect(t.tela['ehNpcDoMestre']()).toBe(false);
      expect(t.tela['aMais']()).toEqual([]);
    });
  });

  describe('sem rede, o topo mostra a vida guardada (FE-111)', () => {
    afterEach(() => localStorage.clear());

    it('toque ainda por enviar aparece no cabeçalho; sem ele, vale o resumo', () => {
      const visto = { vidaAtual: 2, vidaTotal: 3, essenciaAtual: null, essenciaTotal: null, membros: [] };
      localStorage.setItem('sessao:1:1', JSON.stringify({ desfazer: [], visto, lidoEm: 1, salvoEm: 1, regras: { usaDanoPorMembro: true, danoMembroAfetaVidaTotal: true }, ficha: null }));
      localStorage.setItem('sessao:1:1:acao:a', JSON.stringify({ id: `${Date.now().toString(36)}-001-x`, tipo: 'VIDA', valor: -1 }));

      const t = montar({ resumo: { vidaAtual: 2, vidaTotal: 3, essenciaAtual: null, essenciaTotal: null } });
      expect(t.tela['resumoDoCabecalho']().vidaAtual).toBe(1);

      localStorage.clear();
      TestBed.resetTestingModule();
      expect(montar({ resumo: { vidaAtual: 2 } }).tela['resumoDoCabecalho']().vidaAtual).toBe(2);
    });
  });
});

describe('FichaDetailComponent: tags do NPC', () => {
  it('salvar as tags atualiza a ficha em memória', () => {
    const t = montar({ mestreEm: [10], ficha: { isNpc: true, tags: [] } });
    t.tela['aoMudarTags'](['Cidade X']);
    expect(t.tela['ficha']().tags).toEqual(['Cidade X']);
    expect(t.toast.success).toHaveBeenCalledWith('Tags salvas.');
  });

  it('tags que chegam com o diálogo fechado entram na ficha e avisam', () => {
    const t = montar({ mestreEm: [10], ficha: { isNpc: true, tags: [] } });
    t.tela['tagsChegaram'](1, ['Cidade X']);
    expect(t.tela['ficha']().tags).toEqual(['Cidade X']);
    expect(t.toast.success).toHaveBeenCalledWith('Tags salvas.');
  });

  it('tags de outra ficha avisam, sem mexer na atual', () => {
    const t = montar({ mestreEm: [10], ficha: { isNpc: true, tags: [] } });
    t.tela['tagsChegaram'](2, ['Cidade X']);
    expect(t.tela['ficha']().tags).toEqual([]);
    expect(t.toast.success).toHaveBeenCalledWith('Tags salvas.');
  });

  it('Mestre no modo Jogador não tem o painel nem o item de tags', () => {
    const t = montar({ mestreEm: [10], modoJogador: true, ficha: { isNpc: true } });
    expect(t.tela['mostrarPainelNpc']()).toBe(false);
  });

  it('Jogador não tem o painel do NPC', () => {
    const t = montar({ ficha: { isNpc: true } });
    expect(t.tela['mostrarPainelNpc']()).toBe(false);
  });
});

describe('FichaDetailComponent: atalho dos dados', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  const ascendido = {
    renascimento: {
      renascimentos: 5, ascensoes: 1, limiteRenascimentos: 5, limiteAscensoes: 5,
      dadoProspeccao: null, dadoAscensao: { id: 1, nome: 'd4', faces: 4 },
    },
  };
  const atalho = () => {
    TestBed.tick();
    return TestBed.inject(RolagensService).atalho();
  };

  it('grava o personagem que tem dado da ficha', () => {
    montar({ resumo: ascendido });
    expect(atalho()).toMatchObject({ fichaId: 1, nome: 'Aldric', dado: 20, daFicha: { ascensao: { faces: 4 } } });
  });

  it.each<[string, Opcoes]>([
    ['NPC', { resumo: ascendido, ficha: { isNpc: true }, mestreEm: [10] }],
    ['companheiro', { resumo: ascendido, ficha: { donoFichaId: 8 } }],
    ['sem ascensão nem sorte', {}],
  ])('não grava: %s', (_nome, opcoes) => {
    montar(opcoes);
    expect(atalho()).toBeNull();
  });

  it('não grava com o dado nos testes desligado', () => {
    vi.spyOn(PartesJogoService.prototype, 'dadoDosTestes').mockReturnValue(null);
    montar({ resumo: ascendido });
    expect(atalho()).toBeNull();
  });

  it('ficha sem o dado não apaga o que outra gravou', () => {
    montar({});
    TestBed.inject(RolagensService).guardarAtalho({
      fichaId: 7, nome: 'Outro', dado: 20, daFicha: { ascensao: null, anulaCom: null, sorte: 3 },
    });
    expect(atalho()?.nome).toBe('Outro');
  });
});

describe('FichaDetailComponent: cena (FE-193)', () => {
  afterEach(() => TestBed.resetTestingModule());
  const daCena = () => TestBed.inject(HttpTestingController).match((r) => r.url.endsWith('/jogos/10/cena'));

  it('jogador nunca chama a rota da cena', () => {
    montar({ ficha: { isNpc: true }, jogadorEm: [10] });
    TestBed.tick();
    expect(daCena()).toHaveLength(0);
  });

  it('Mestre olhando um NPC lê se ele está em cena', () => {
    const t = montar({ ficha: { isNpc: true }, mestreEm: [10] });
    TestBed.tick();
    daCena()[0].flush({ npcs: [{ fichaId: 1 }], grupos: [] });
    expect(t.tela['emCena']()).toBe(true);
  });

  describe('do número à edição (FE-225)', () => {
    const origens = { atributos: [], aptidoes: [], bonus: [] };
    const mestre = { mestreEm: [10], resumo: { origens, essenciaTotal: 3, ameacaTotal: 1 } };
    const bonus = { alvo: 'BONUS', configId: 4, nome: 'Ataque' };

    it('o Mestre abre o Dar ajuste já escolhido e vai para a regra no item', () => {
      const t = montar(mestre);
      const acoes = t.tela['acoesDoNumero'](bonus);
      acoes.ajustar();
      expect(t.tela['pedidoDeAjuste']()).toEqual({ fichaId: 1, alvo: 'BONUS', alvoConfigId: 4 });
      acoes.regra();
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/mestre/config', 'bonus'], { queryParams: { busca: 'Ataque' } });
      t.tela['acoesDoNumero']({ alvo: 'ATRIBUTO', configId: 2, nome: 'Vigor' }).regra();
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/mestre/config', 'atributos'], { queryParams: { busca: 'Vigor' } });
    });

    it.each(['VIDA', 'ESSENCIA', 'AMEACA'])('a regra de %s está em Regras', (alvo) => {
      const t = montar(mestre);
      t.tela['acoesDoNumero']({ alvo }).regra();
      expect(t.router.navigate).toHaveBeenLastCalledWith(['/mestre/config', 'regras'], {});
    });

    it('o jogador não ganha nada, nem com o endereço na mão', () => {
      const t = montar({ modoJogador: true, query: { ajustar: 'VIDA' } });
      expect(t.tela['acoesDoNumero']({ alvo: 'VIDA' })).toBeNull();
      expect(t.tela['ajusteAberto']()).toBeNull();
    });

    it('personagem encerrado só tem a regra', () => {
      const t = montar({ ...mestre, ficha: { status: 'MORTA' }, query: { ajustar: 'VIDA' } });
      expect(t.tela['acoesDoNumero']({ alvo: 'VIDA' }).ajustar).toBeNull();
      expect(t.tela['ajusteAberto']()).toBeNull();
    });

    it('?ajustar=VIDA abre o Dar ajuste e já limpa o endereço: nem o "voltar" deixa reabrir (FE-232)', () => {
      const t = montar({ ...mestre, query: { ajustar: 'VIDA' } });
      expect(t.tela['ajusteAberto']()).toMatchObject({ alvo: 'VIDA', alvoConfigId: null });
      expect(t.router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
        queryParams: { ajustar: null, config: null }, queryParamsHandling: 'merge', replaceUrl: true,
      }));
      t.tela['aoFecharAjuste']();
      expect(t.tela['ajusteAberto']()).toBeNull();
    });
  });

  it('(FE-225) a faixa de pontos fala do personagem para o Mestre', () => {
    const t = montar({ mestreEm: [10], resumo: { pontosVantagemDisponiveis: 2 } });
    expect(t.tela['textoDosPontos']()).toBe('O personagem tem 2 pontos de vantagem para usar.');
  });
});
