import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationError, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RECARREGAR, SERVIDOR_RESPONDE, VersaoNovaService } from '@core/services/versao-nova.service';
import { AcaoSessao, FichaEstadoCombate, ResultadoAcaoSessao } from '@core/models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { FilaFicha, FilaSessaoService } from './fila-sessao.service';

const URL_ESTADO = '/api/v1/fichas/7/estado-combate';
const URL_ACOES = '/api/v1/fichas/7/sessao/acoes';
const URL_REGRAS = '/api/v1/jogos/1/regras';

/** localStorage de mentira: o do Node 26 não existe no jsdom */
function armazenamento(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() { return dados.size; },
    key: (i: number) => [...dados.keys()][i] ?? null,
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, String(v)),
    removeItem: (k: string) => void dados.delete(k),
    clear: () => dados.clear(),
  };
}

function estado(p: Partial<FichaEstadoCombate> = {}, danoBraco = 0): FichaEstadoCombate {
  return {
    vidaAtual: 18,
    vidaTotal: 18,
    essenciaAtual: 4,
    essenciaTotal: 4,
    podeEditar: true,
    membros: [{ membroCorpoConfigId: 2, nome: 'Braço direito', vida: 9, danoRecebido: danoBraco, vidaRestante: 9 - danoBraco }],
    ...p,
  };
}

describe('FilaSessaoService', () => {
  let http: HttpTestingController;
  let guardado: Storage;
  const usuario = signal<{ id: number } | null>({ id: 3 });
  const recarregar = vi.fn();
  const expirarSessao = vi.fn();
  const bloqueada = vi.fn(() => false);

  function configurar(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
        { provide: RECARREGAR, useValue: recarregar },
        { provide: SERVIDOR_RESPONDE, useValue: () => Promise.resolve(true) },
        { provide: AuthService, useValue: { currentUser: usuario, expirarSessao, bloqueada } },
        { provide: ToastService, useValue: { info: vi.fn(), error: vi.fn(), success: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function abrir(): FilaFicha {
    return TestBed.inject(FilaSessaoService).abrir(7);
  }

  /** Abre a fila e responde a primeira leitura */
  function aberta(inicial = estado()): FilaFicha {
    const fila = abrir();
    fila.ler();
    http.expectOne(URL_ESTADO).flush(inicial);
    return fila;
  }

  const passar = (ms = 800) => vi.advanceTimersByTime(ms);
  const ler = (resposta: FichaEstadoCombate) => http.expectOne(URL_ESTADO).flush(resposta);

  function envio() {
    const req = http.expectOne(URL_ACOES);
    expect(req.request.method).toBe('POST');
    const acoes = req.request.body.acoes as AcaoSessao[];
    return {
      req,
      acoes,
      ids: acoes.map((a) => a.id),
      /** corpo sem os ids, que são sorteados */
      corpo: acoes.map(({ id: _id, ...resto }) => resto),
      falhar: (status = 0, message = 'x') => (status
        ? req.flush({ message }, { status, statusText: 'x' })
        : req.error(new ProgressEvent('error'), { status: 0 })),
      /** resposta do servidor: o estado de agora e o efeito real de cada ação */
      ok(depois: FichaEstadoCombate, efeitos: Partial<ResultadoAcaoSessao>[] = []) {
        req.flush({
          estado: depois,
          resultados: acoes.map((a, i) => ({
            id: a.id, vida: 0, essencia: 0, membroId: null, membro: 0, motivo: null,
            ...(efeitos[i] ?? {
              vida: a.tipo === 'VIDA' || a.tipo === 'MEMBRO' ? a.valor : 0,
              essencia: a.tipo === 'ESSENCIA' ? a.valor : 0,
              membro: a.tipo === 'MEMBRO' ? a.valor : 0,
            }),
          })),
        });
      },
    };
  }

  const chavesDeAcao = () => Array.from({ length: guardado.length }, (_, i) => guardado.key(i)!)
    .filter((k) => k.startsWith('sessao:3:7:acao:'));

  function aba(): FilaFicha {
    return new FilaFicha(7, 3, TestBed.inject(HttpClient), () => 3, vi.fn(), TestBed.inject(PartesJogoService));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    guardado = armazenamento();
    vi.stubGlobal('localStorage', guardado);
    usuario.set({ id: 3 });
    configurar();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('(FE-110) outra aba entrou com outra conta: a mudança por enviar não sobe como ela', () => {
    const fila = aberta();
    guardado.setItem('usuarioId', '9');

    fila.aplicar({ vida: -1 });
    passar();

    http.expectNone(URL_ACOES);
    expect(chavesDeAcao()).toHaveLength(1);
  });

  it('conta pendente (403 CONTA_PENDENTE) guarda a fila, sem marcar como recusada', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    envio().req.flush({ codigo: 'CONTA_PENDENTE' }, { status: 403, statusText: 'x' });

    expect(fila.pendentes()).toBe(1);
    expect(fila.naoSalvas()).toEqual([]);
    expect(chavesDeAcao()).toHaveLength(1);
  });

  const comGolpe = () => estado({ habilidades: [{ id: 5, nome: 'Golpe', danoEfeito: null, descricao: null, custoEssencia: 3 }] });

  it('habilidade: vai sem valor, fica pendente sem rede e sobe com o mesmo id', () => {
    const fila = aberta(comGolpe());
    fila.aplicar({ habilidade: { id: 5 } });
    expect(fila.estado()?.essenciaAtual).toBe(1);
    passar();
    const primeiro = envio();
    expect(primeiro.corpo).toEqual([{ tipo: 'HABILIDADE', habilidadeId: 5 }]);
    primeiro.falhar(0);
    expect(fila.pendentes()).toBe(1);

    fila.tentarAgora();
    expect(envio().ids).toEqual(primeiro.ids);
  });

  it('habilidade: desfazer manda DESFAZER com o alvo e devolve a essência', () => {
    const fila = aberta(comGolpe());
    fila.aplicar({ habilidade: { id: 5 } });
    passar();
    const uso = envio();
    uso.ok({ ...comGolpe(), essenciaAtual: 1 }, [{ essencia: -3 }]);
    fila.desfazer();
    expect(fila.estado()?.essenciaAtual).toBe(4);
    passar();
    expect(envio().corpo).toEqual([{ tipo: 'DESFAZER', alvo: uso.ids[0] }]);
  });

  it('habilidade: sem essência para o custo, nada entra na fila', () => {
    const fila = aberta(comGolpe());
    fila.aplicar({ habilidade: { id: 5 } });
    fila.aplicar({ habilidade: { id: 5 } });
    expect(fila.pendentes()).toBe(1);
  });

  it('pendente não envia a fila; liberada, envia o que ficou guardado', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    const primeiro = envio();
    usuario.set({} as { id: number });
    primeiro.req.flush({ codigo: 'CONTA_PENDENTE' }, { status: 403, statusText: 'x' });
    passar(120_000);
    fila.tentarAgora();
    http.expectNone(URL_ACOES);

    usuario.set({ id: 3 });
    fila.ler();

    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -1 }]);
  });

  it('(FE-57) ação recusada não volta sozinha ao reabrir: mostra a faixa e espera o toque', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    const primeiro = envio();
    primeiro.falhar(403, 'Você não participa mais deste jogo.');
    ler(estado());

    // app fechado e aberto de novo
    TestBed.resetTestingModule();
    configurar();
    const nova = abrir();
    passar(120_000);
    nova.tentarAgora();
    http.expectNone(URL_ACOES);
    expect(nova.situacao()).toBe('recusada');
    expect(nova.naoSalvas()).toHaveLength(1);
    expect(nova.mensagem()).toContain('Você não participa mais deste jogo.');

    nova.repetir();
    expect(envio().ids).toEqual(primeiro.ids);
  });

  it('(FE-57) depois de "Tentar de novo" sem rede, a ação volta a ser só fila e sai sozinha', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    envio().falhar(403, 'Acesso negado');
    ler(estado());
    fila.repetir();
    envio().falhar(0);

    TestBed.resetTestingModule();
    configurar();
    const nova = abrir();
    passar(1);
    expect(nova.situacao()).not.toBe('recusada');
    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -1 }]);
  });

  it('(FE-57) 401 de conta bloqueada: não diz que a sessão expirou nem guarda destino', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    bloqueada.mockReturnValueOnce(true);
    expirarSessao.mockClear();
    envio().falhar(401);

    expect(expirarSessao).not.toHaveBeenCalled();
    expect(TestBed.inject(ToastService).info).not.toHaveBeenCalled();
  });

  it('(1) dez toques em −1 geram um POST só, sem GET antes', () => {
    const fila = aberta();
    for (let i = 0; i < 10; i++) {
      fila.aplicar({ vida: -1 });
      passar(100);
    }
    expect(fila.estado()!.vidaAtual).toBe(8);

    passar();
    const p = envio();
    expect(p.corpo).toEqual(Array(10).fill({ tipo: 'VIDA', valor: -1 }));
    expect(new Set(p.ids).size).toBe(10);
    expect(p.ids.every((id) => /^[A-Za-z0-9-]{8,40}$/.test(id))).toBe(true);
    p.ok(estado({ vidaAtual: 8 }));

    passar(60_000);
    http.verify();
    expect(fila.pendentes()).toBe(0);
    expect(fila.salvoEm()).not.toBeNull();
    expect(chavesDeAcao()).toEqual([]);
  });

  it('a ordem dos ids é a ordem dos toques, mesmo no mesmo milissegundo', () => {
    const fila = aberta();
    for (let i = 1; i <= 5; i++) fila.aplicar({ vida: -i });
    passar();
    const p = envio();
    expect(p.acoes.map((a) => a.valor)).toEqual([-1, -2, -3, -4, -5]);
    expect([...p.ids].sort()).toEqual(p.ids);
  });

  it('(2) e (3) resposta perdida: repete o mesmo id, e o número é o do servidor', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    const primeiro = envio();
    primeiro.falhar();
    expect(fila.estado()!.vidaAtual).toBe(13);

    passar(2000);
    const segundo = envio();
    expect(segundo.ids).toEqual(primeiro.ids);
    segundo.ok(estado({ vidaAtual: 13 }));
    expect(fila.estado()!.vidaAtual).toBe(13);
    expect(fila.pendentes()).toBe(0);
  });

  it('(S14) resposta perdida e o Mestre devolve: o reenvio leva o mesmo id', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    const primeiro = envio();
    primeiro.falhar();
    passar(2000);
    const segundo = envio();
    expect(segundo.ids).toEqual(primeiro.ids);
    segundo.ok(estado(), [{ vida: -5 }]);
    expect(fila.estado()!.vidaAtual).toBe(18);
  });

  it('(4) sem rede a fila persiste e sobrevive à recriação do serviço', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    fila.aplicar({ vida: -1 });
    fila.aplicar({ essencia: -1 });
    passar();
    envio().falhar();
    expect(fila.situacao()).toBe('sem-conexao');
    expect(chavesDeAcao()).toHaveLength(3);

    TestBed.resetTestingModule();
    configurar();
    const nova = abrir();
    expect(nova.pendentes()).toBe(3);
    expect(nova.estado()!.vidaAtual).toBe(16);
    expect(nova.estado()!.essenciaAtual).toBe(3);
    expect(nova.lidoEm()).not.toBeNull();

    passar(0);
    expect(envio().acoes).toHaveLength(3);
  });

  it('(S5) repete o mesmo lote em 2, 5, 15 e depois a cada 30 s, mesmo com toque novo', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    const primeiro = envio();
    primeiro.falhar(500);
    fila.aplicar({ vida: -1 });
    for (const espera of [2000, 5000, 15000, 30000, 30000]) {
      passar(espera - 1);
      fila.ler();
      http.expectNone(URL_ACOES);
      passar(1);
      const p = envio();
      expect(p.ids).toEqual(primeiro.ids);
      p.falhar(500);
    }
    passar(30_000);
    envio().ok(estado({ vidaAtual: 17 }));
    passar();
    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -1 }]);
  });

  it('(S6) chamada pendurada: depois de 15 s repete com os mesmos ids', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    const preso = envio();
    passar(15_000);
    expect(preso.req.cancelled).toBe(true);
    expect(fila.situacao()).toBe('sem-conexao');
    passar(2000);
    expect(envio().ids).toEqual(preso.ids);
  });

  it('manda no máximo 50 por vez', () => {
    const fila = aberta(estado({ vidaAtual: 100, vidaTotal: 100 }));
    for (let i = 0; i < 60; i++) fila.aplicar({ vida: -1 });
    passar();
    const p = envio();
    expect(p.acoes).toHaveLength(50);
    p.ok(estado({ vidaAtual: 50, vidaTotal: 100 }));
    passar();
    expect(envio().acoes).toHaveLength(10);
  });

  it('tenta na hora quando a rede volta', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    envio().falhar();
    window.dispatchEvent(new Event('online'));
    envio();
  });

  it('(S1) duas abas mandam o mesmo id', () => {
    const a = aba();
    a.ler();
    ler(estado());
    a.aplicar({ vida: -5 });
    passar();
    envio().falhar();
    const b = aba();
    expect(b.pendentes()).toBe(1);
    a.tentarAgora();
    const pa = envio();
    b.tentarAgora();
    const pb = envio();
    expect(pb.ids).toEqual(pa.ids);
    pa.ok(estado({ vidaAtual: 13 }));
    pb.ok(estado({ vidaAtual: 13 }), [{ vida: -5 }]);
    expect(aba().estado()!.vidaAtual).toBe(13);
  });

  it('(S2) uma aba não apaga a fila da outra', () => {
    const a = aba();
    a.ler();
    ler(estado());
    const b = aba();
    b.ler();
    ler(estado());
    a.aplicar({ vida: -5 });
    b.ler();
    http.match(URL_ESTADO).forEach((r) => r.flush(estado()));
    a.encerrar();
    b.encerrar();
    expect(aba().pendentes()).toBe(1);
  });

  it('o evento storage tira a ação que outra aba confirmou, sem mostrar valor errado', () => {
    const b = aberta();
    const a = aba();
    a.aplicar({ vida: -5 });
    b.aoMudarGuardado(chavesDeAcao()[0]);
    expect(b.estado()!.vidaAtual).toBe(13);
    passar();
    envio().ok(estado({ vidaAtual: 13 }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'sessao:3:7' }));
    expect(b.pendentes()).toBe(0);
    expect(b.estado()!.vidaAtual).toBe(13);
    passar(60_000);
    http.expectNone(URL_ACOES);
  });

  it('(S3) o envio leva o pedido inteiro, sem corte, e a tela passa ao estado da resposta', () => {
    const fila = aberta(estado({ vidaAtual: 3 }));
    fila.aplicar({ vida: -5 });
    expect(fila.estado()!.vidaAtual).toBe(0);
    passar();
    const p = envio();
    expect(p.corpo).toEqual([{ tipo: 'VIDA', valor: -5 }]);
    p.ok(estado({ vidaAtual: 13 }));
    expect(fila.estado()!.vidaAtual).toBe(13);
  });

  it('toque sem efeito na tela também é enviado', () => {
    const fila = aberta(estado({ vidaAtual: 0 }));
    fila.aplicar({ vida: -5 });
    passar();
    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -5 }]);
  });

  it('(S4) desfazer manda DESFAZER com o alvo, e o número vem do efeito real', () => {
    const fila = aberta(estado({ vidaAtual: 10 }));
    fila.aplicar({ vida: -5 });
    passar();
    const dano = envio();
    dano.ok(estado({ vidaAtual: 0 }), [{ vida: -3 }]);
    expect(fila.proximoDesfazer()!.vida).toBe(-3);

    fila.desfazer();
    expect(fila.estado()!.vidaAtual).toBe(3);
    expect(fila.proximoDesfazer()).toBeNull();
    passar();
    const volta = envio();
    expect(volta.corpo).toEqual([{ tipo: 'DESFAZER', alvo: dano.ids[0] }]);
    volta.ok(estado({ vidaAtual: 3 }), [{ vida: 3 }]);
    expect(fila.estado()!.vidaAtual).toBe(3);
  });

  it('desfazer antes de enviar põe as duas ações na fila e não apaga nada', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    fila.desfazer();
    expect(fila.pendentes()).toBe(2);
    expect(fila.estado()!.vidaAtual).toBe(18);
    passar();
    const p = envio();
    expect(p.corpo).toEqual([{ tipo: 'VIDA', valor: -5 }, { tipo: 'DESFAZER', alvo: p.ids[0] }]);
  });

  it('ação confirmada sem efeito nenhum sai da pilha de desfazer', () => {
    const fila = aberta();
    fila.aplicar({ vida: 5 });
    passar();
    envio().ok(estado(), [{ vida: 0 }]);
    expect(fila.proximoDesfazer()).toBeNull();
  });

  it('(6) 5 no braço com vida 14: vai como MEMBRO −5 e o reenvio leva o mesmo id', () => {
    const fila = aberta(estado({ vidaAtual: 14 }));
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    expect(fila.estado()!.vidaAtual).toBe(9);
    expect(fila.estado()!.membros[0].vidaRestante).toBe(4);
    passar();
    const p = envio();
    expect(p.corpo).toEqual([{ tipo: 'MEMBRO', valor: -5, membroId: 2 }]);
    p.falhar();
    passar(2000);
    expect(envio().ids).toEqual(p.ids);
  });

  it('(7) desfazer o dano no braço devolve braço e vida', () => {
    const fila = aberta(estado({ vidaAtual: 3 }));
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    passar();
    envio().ok(estado({ vidaAtual: 0 }, 5), [{ vida: -3, membro: -5 }]);

    fila.desfazer();
    expect(fila.estado()!.vidaAtual).toBe(3);
    expect(fila.estado()!.membros[0].danoRecebido).toBe(0);
  });

  it('curar o membro na tela não passa do dano que há', () => {
    const fila = aberta(estado({ vidaAtual: 10 }, 5));
    fila.aplicar({ membro: { id: 2, dano: -9 } });
    expect(fila.estado()!.membros[0].danoRecebido).toBe(0);
    expect(fila.estado()!.vidaAtual).toBe(15);
  });

  it('(8) dano igual à vida do membro: avisa que ficou perdido', () => {
    const fila = aberta();
    expect(fila.aplicar({ membro: { id: 2, dano: 9 } })).toBe('Braço direito');
    expect(fila.estado()!.membros[0].perdido).toBe(true);
  });

  it('(9) desconto desligado não muda a vida', () => {
    const fila = aberta();
    fila.definirRegras({ usaDanoPorMembro: true, danoMembroAfetaVidaTotal: false });
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    expect(fila.estado()!.vidaAtual).toBe(18);
  });

  it('(10) dano por membro desligado com ação na fila: a tela só mexe na vida', () => {
    const fila = aberta();
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    fila.definirRegras({ usaDanoPorMembro: false, danoMembroAfetaVidaTotal: true });
    expect(fila.estado()!.vidaAtual).toBe(13);
    expect(fila.estado()!.membros[0].danoRecebido).toBe(0);
  });

  it.each([
    [404, true],
    [500, false],
  ])('(S9) regras com %i: religa o desconto? %s', (status, religa) => {
    const fila = aberta();
    fila.definirRegras({ usaDanoPorMembro: true, danoMembroAfetaVidaTotal: false });
    fila.lerRegras(1);
    http.expectOne(URL_REGRAS).flush({}, { status, statusText: 'x' });
    expect(fila.regras().danoMembroAfetaVidaTotal).toBe(religa);
  });

  it('(S10) envio recusado: mostra o servidor sem as pendentes e não tenta sozinho', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    envio().falhar(403, 'Acesso negado');
    ler(estado());
    expect(fila.situacao()).toBe('recusada');
    expect(fila.mensagem()).toBe('Acesso negado');
    expect(fila.estado()!.vidaAtual).toBe(18);
    expect(fila.naoSalvas()).toHaveLength(1);
    expect(fila.aplicar({ essencia: -1 })).toBeNull();
    fila.desfazer();
    expect(fila.pendentes()).toBe(1);
    passar(60_000);
    fila.ler();
    ler(estado());
    expect(fila.situacao()).toBe('recusada');

    fila.descartar();
    expect(fila.pendentes()).toBe(0);
    expect(fila.proximoDesfazer()).toBeNull();
    expect(chavesDeAcao()).toEqual([]);
  });

  it('recusado: "Tentar de novo" reenvia o mesmo id', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    const p = envio();
    p.falhar(409);
    ler(estado());
    fila.repetir();
    expect(envio().ids).toEqual(p.ids);
  });

  it('motivo numa ação do meio não prende as outras', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    fila.aplicar({ essencia: -1 });
    passar();
    envio().ok(estado({ vidaAtual: 17, essenciaAtual: 3 }), [
      { vida: -1 }, { motivo: 'Esse membro do corpo não existe mais nesta ficha.' }, { essencia: -1 },
    ]);
    expect(fila.pendentes()).toBe(0);
    expect(fila.recusas()).toHaveLength(1);
    expect(fila.recusas()[0]).toMatchObject({ parcial: false, acao: { tipo: 'MEMBRO', nome: 'Braço direito' } });
    fila.entendi();
    expect(fila.recusas()).toEqual([]);
  });

  it('(S12) 401 e volta: o mesmo id depois do login', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    const p = envio();
    p.falhar(401);
    passar(60_000);
    http.expectNone(URL_ACOES);

    TestBed.resetTestingModule();
    configurar();
    const nova = abrir();
    passar(0);
    const de = envio();
    expect(de.ids).toEqual(p.ids);
    de.ok(estado({ vidaAtual: 13 }));
    expect(nova.pendentes()).toBe(0);
  });

  it('pendência com mais de 25 dias é descartada com aviso, sem enviar', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    vi.setSystemTime(Date.now() + 26 * 24 * 60 * 60 * 1000);
    fila.encerrar();
    const nova = aba();
    expect(nova.pendentes()).toBe(0);
    expect(nova.recusas()[0].motivo).toContain('25 dias');
    passar(60_000);
    http.expectNone(URL_ACOES);
    expect(chavesDeAcao()).toEqual([]);
  });

  it('toque durante o envio entra no seguinte, sem contar duas vezes', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    const primeiro = envio();
    fila.aplicar({ vida: -1 });
    passar(5000);
    http.expectNone(URL_ACOES);
    expect(fila.estado()!.vidaAtual).toBe(12);
    primeiro.ok(estado({ vidaAtual: 13 }));
    expect(fila.estado()!.vidaAtual).toBe(12);
    passar();
    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -1 }]);
  });

  it('avisa quando o servidor mudou sem nada pendente', () => {
    const fila = aberta();
    expect(fila.mudancaExterna()).toBeNull();
    fila.ler();
    ler(estado({ vidaAtual: 12 }));
    expect(fila.mudancaExterna()).toMatchObject({ de: 18, para: 12 });
  });

  it('leitura que falha fica marcada até a próxima boa', () => {
    const fila = aberta();
    fila.ler();
    http.expectOne(URL_ESTADO).flush({}, { status: 403, statusText: 'x' });
    expect(fila.leituraFalhou()).toBe(true);
    fila.ler();
    ler(estado());
    expect(fila.leituraFalhou()).toBe(false);
  });

  it('toque durante uma leitura que falha ainda é enviado', () => {
    const fila = aberta();
    fila.ler();
    fila.aplicar({ vida: -1 });
    http.expectOne(URL_ESTADO).error(new ProgressEvent('error'), { status: 0 });
    passar(2000);
    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -1 }]);
  });

  it('não envia a fila de um usuário com a sessão de outro', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    usuario.set({ id: 9 });
    passar(60_000);
    http.expectNone(URL_ACOES);
    expect(abrir().pendentes()).toBe(0);
  });

  it('armazenamento cheio ou bloqueado não derruba a sessão: a ação sai da memória', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('cheio'); } });
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    expect(fila.estado()!.vidaAtual).toBe(17);
    passar();
    envio().ok(estado({ vidaAtual: 17 }));
    expect(fila.pendentes()).toBe(0);
  });

  it('restaurar tudo vai junto das pendentes, no mesmo POST, e limpa o desfazer', () => {
    const fila = aberta(estado({ vidaAtual: 4 }));
    fila.aplicar({ vida: -1 });
    fila.restaurar();
    const p = envio();
    expect(p.corpo).toEqual([{ tipo: 'VIDA', valor: -1 }, { tipo: 'RESTAURAR' }]);
    expect(Array.from({ length: guardado.length }, (_, i) => guardado.getItem(guardado.key(i)!)).join()).not.toContain('RESTAURAR');
    p.ok(estado());
    expect(fila.restaurando()).toBe(false);
    expect(fila.proximoDesfazer()).toBeNull();
    expect(fila.estado()!.vidaAtual).toBe(18);
    passar(60_000);
    http.verify();
  });

  it('(S11) restaurar durante uma leitura sai depois dela', () => {
    const fila = aberta(estado({ vidaAtual: 4 }));
    fila.ler();
    fila.restaurar();
    http.expectNone(URL_ACOES);
    ler(estado({ vidaAtual: 4 }));
    expect(envio().corpo).toEqual([{ tipo: 'RESTAURAR' }]);
  });

  it('restaurar que falha não se repete: avisa e lê', () => {
    const fila = aberta(estado({ vidaAtual: 4 }));
    const aoFalhar = vi.fn();
    fila.restaurar(aoFalhar);
    envio().falhar();
    expect(aoFalhar).toHaveBeenCalledOnce();
    ler(estado({ vidaAtual: 4 }));
    passar(60_000);
    http.expectNone(URL_ACOES);
    expect(fila.restaurando()).toBe(false);
  });

  it.each([
    ['rede', 0],
    ['401', 401],
    ['4xx', 403],
    ['500', 500],
  ])('(A1) restaurar pedido durante um envio que falha (%s) não sai depois sozinho', (_nome, status) => {
    const fila = aberta(estado({ vidaAtual: 10 }));
    fila.aplicar({ vida: -1 });
    passar();
    const p = envio();
    const aoFalhar = vi.fn();
    fila.restaurar(aoFalhar);
    p.falhar(status);
    expect(aoFalhar).toHaveBeenCalledOnce();
    expect(fila.restaurando()).toBe(false);

    http.match(URL_ESTADO).forEach((r) => r.flush(estado({ vidaAtual: 10 })));
    if (status === 403) {
      // recusado: nem o "Tentar de novo" leva o restaurar junto
      fila.repetir();
    } else fila.tentarAgora();
    expect(envio().corpo).toEqual([{ tipo: 'VIDA', valor: -1 }]);
  });

  it('(A1) trocar de conta com o restaurar à espera larga o pedido', () => {
    const fila = aberta(estado({ vidaAtual: 10 }));
    fila.aplicar({ vida: -1 });
    passar();
    const p = envio();
    fila.restaurar();
    usuario.set({ id: 9 });
    p.ok(estado({ vidaAtual: 9 }));
    expect(fila.restaurando()).toBe(false);
    usuario.set({ id: 3 });
    fila.ler();
    ler(estado({ vidaAtual: 9 }));
    passar(60_000);
    http.expectNone(URL_ACOES);
  });

  it('(A1) leitura com 401 não manda o restaurar', () => {
    const fila = aberta(estado({ vidaAtual: 10 }));
    const aoFalhar = vi.fn();
    fila.ler();
    fila.restaurar(aoFalhar);
    http.expectOne(URL_ESTADO).flush({}, { status: 401, statusText: 'x' });
    http.expectNone(URL_ACOES);
    expect(aoFalhar).toHaveBeenCalledOnce();
    expect(fila.restaurando()).toBe(false);
  });

  /** Um toque de −5 confirmado quando a restauração vigente era `id` */
  function tocadoEConfirmado(id: number | null | undefined): FilaFicha {
    const fila = aberta(estado({ restauracaoId: id }));
    fila.aplicar({ vida: -5 });
    passar();
    envio().ok(estado({ vidaAtual: 13, restauracaoId: id }), [{ vida: -5, restauracaoId: id }]);
    return fila;
  }

  it.each([
    [1, 2],
    [null, 1],
  ])('(M1) restauração em outro aparelho (%s → %s) limpa o desfazer do que é anterior', (antes, depois) => {
    const fila = tocadoEConfirmado(antes);
    fila.ler();
    ler(estado({ restauracaoId: depois }));
    expect(fila.proximoDesfazer()).toBeNull();
  });

  it.each([
    ['mesma restauração', 1],
    ['sem o campo', undefined],
  ])('(M1) cura até encher não tira o desfazer: %s', (_nome, id) => {
    const fila = tocadoEConfirmado(id);
    fila.ler();
    ler(estado({ restauracaoId: id }));
    expect(fila.proximoDesfazer()).not.toBeNull();
  });

  it('(M1) toque feito durante a leitura ou o restaurar não perde o desfazer', () => {
    const fila = tocadoEConfirmado(1);
    fila.ler();
    fila.aplicar({ essencia: -1 });
    ler(estado({ restauracaoId: 2 }));
    expect(fila.proximoDesfazer()!.essencia).toBe(-1);
    fila.desfazer();
    expect(fila.proximoDesfazer()).toBeNull();
  });

  it('(M1) toque durante o restaurar deste aparelho continua desfazível', () => {
    const fila = tocadoEConfirmado(1);
    fila.restaurar();
    const p = envio();
    fila.aplicar({ essencia: -1 });
    p.ok(estado({ restauracaoId: 2 }), [{ restauracaoId: 2 }]);
    expect(fila.proximoDesfazer()!.essencia).toBe(-1);
    fila.desfazer();
    expect(fila.proximoDesfazer()).toBeNull();
  });

  it('(M2) depois da recusa do lote lê o servidor na hora', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    envio().falhar(403, 'Acesso negado');
    ler(estado({ vidaAtual: 7 }));
    expect(fila.situacao()).toBe('recusada');
    expect(fila.estado()!.vidaAtual).toBe(7);
  });

  it('(M3) duas abas: leitura pedida antes da gravação da outra é ignorada e refeita', () => {
    const a = aba();
    a.ler();
    ler(estado());
    const b = aba();
    a.ler();
    const velha = http.expectOne(URL_ESTADO);
    passar(100);
    b.aplicar({ vida: -5 });
    passar();
    envio().ok(estado({ vidaAtual: 13 }));
    velha.flush(estado());
    expect(a.estado()!.vidaAtual).toBe(13);
    ler(estado({ vidaAtual: 13 }));
    expect(a.estado()!.vidaAtual).toBe(13);
    expect(a.mudancaExterna()).toBeNull();
  });

  it('(M4) acima de 100000 o pedido é cortado, para o lote não ser recusado', () => {
    const fila = aberta();
    fila.aplicar({ vida: -999999 });
    fila.aplicar({ essencia: 999999 });
    fila.aplicar({ membro: { id: 2, dano: 999999 } });
    passar();
    expect(envio().acoes.map((a) => a.valor)).toEqual([-100000, 100000, -100000]);
  });

  it('(B1) uma ação ilegível não esconde as outras', () => {
    guardado.setItem('sessao:3:7:acao:ruim', '{');
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    fila.encerrar();
    expect(aba().pendentes()).toBe(1);
  });

  it('(B2) sem pendentes sai de "recusada"', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    envio().falhar(403);
    ler(estado());
    chavesDeAcao().forEach((k) => guardado.removeItem(k));
    fila.aoMudarGuardado('sessao:3:7');
    expect(fila.situacao()).toBe('parada');
    expect(fila.mensagem()).toBe('');
  });

  it('(B3) envia ao esconder o app, sem esperar o relógio', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    envio();
  });

  it.each([
    ['erro de leitura do corpo', (p: ReturnType<typeof envio>) => p.req.error(new ProgressEvent('error'), { status: 200 })],
    ['corpo que não é o esperado', (p: ReturnType<typeof envio>) => p.req.flush('<html></html>')],
    ['corpo vazio', (p: ReturnType<typeof envio>) => p.req.flush(null)],
  ])('(B5) 200 inválido (%s) vale como falha de rede', (_nome, responder) => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    const p = envio();
    responder(p);
    expect(fila.situacao()).toBe('sem-conexao');
    passar(2000);
    expect(envio().ids).toEqual(p.ids);
  });

  it('(B5) leitura com corpo inválido não vira estado', () => {
    const fila = aberta();
    fila.ler();
    http.expectOne(URL_ESTADO).flush('<html></html>');
    expect(fila.estado()!.vidaAtual).toBe(18);
    expect(fila.leituraFalhou()).toBe(true);
  });

  it('(B6) 401 no restaurar não lê de novo', () => {
    const fila = aberta(estado({ vidaAtual: 4 }));
    fila.restaurar();
    envio().falhar(401);
    http.expectNone(URL_ESTADO);
  });

  it('(A1) conta trocada quando a leitura velha seria refeita: larga o restaurar', () => {
    const a = new FilaFicha(7, 3, TestBed.inject(HttpClient), () => usuario()!.id, vi.fn(), TestBed.inject(PartesJogoService));
    a.ler();
    ler(estado());
    a.ler();
    const velha = http.expectOne(URL_ESTADO);
    a.restaurar();
    passar(100);
    const b = aba();
    b.aplicar({ vida: -5 });
    passar();
    envio().ok(estado({ vidaAtual: 13 }));
    usuario.set({ id: 9 });
    velha.flush(estado());
    http.expectNone(URL_ESTADO);
    expect(a.restaurando()).toBe(false);
  });

  describe('versão nova publicada: grava antes de recarregar', () => {
    async function comUmToque() {
      const fila = aberta();
      fila.aplicar({ vida: -1 });
      recarregar.mockClear();
      sessionStorage.clear();
      const falha = TestBed.inject(VersaoNovaService).aoFalhar(new NavigationError(
        1, '/jogador/fichas', new TypeError('Failed to fetch dynamically imported module')));
      await vi.advanceTimersByTimeAsync(0);
      return { fila, falha };
    }

    it('envia a fila na hora e só recarrega com a confirmação', async () => {
      const { falha } = await comUmToque();
      const post = envio();
      expect(recarregar).not.toHaveBeenCalled();

      post.ok(estado({ vidaAtual: 17 }));
      await vi.advanceTimersByTimeAsync(200);
      await falha;

      expect(recarregar).toHaveBeenCalledExactlyOnceWith('/jogador/fichas');
      expect(chavesDeAcao()).toEqual([]);
    });

    it('sem rede não recarrega e a ação continua na fila', async () => {
      const { falha } = await comUmToque();

      envio().falhar();
      await vi.advanceTimersByTimeAsync(200);
      await falha;

      expect(recarregar).not.toHaveBeenCalled();
      expect(TestBed.inject(VersaoNovaService).erro()).toBe('perder');
      expect(chavesDeAcao()).toHaveLength(1);
    });

    it('envio recusado pelo servidor: diz que foi recusado', async () => {
      const { falha } = await comUmToque();

      envio().falhar(422);
      await vi.advanceTimersByTimeAsync(200);
      await falha;

      expect(recarregar).not.toHaveBeenCalled();
      expect(TestBed.inject(VersaoNovaService).erro()).toBe('recusada');
    });
  });

  describe('(FE-72) cura guardada pela penalidade', () => {
    /** Vida cheia no total reduzido pela penalidade */
    const cheia = () => estado({ vidaAtual: 12, vidaTotal: 12 });

    function curou(resultado: Partial<ResultadoAcaoSessao>, toque: 'vida' | 'essencia' = 'vida', inicial = cheia()) {
      const fila = aberta(inicial);
      fila.aplicar({ [toque]: 3 });
      passar();
      envio().ok(cheia(), [resultado]);
      return fila;
    }

    it('a cura que não aparece continua no desfazer e o desfazer não mexe no número', () => {
      const fila = curou({ vida: 0, vidaGuardada: 2 });

      expect(fila.proximoDesfazer()).toMatchObject({ vida: 0, vidaGuardada: 2 });
      fila.desfazer();
      expect(fila.estado()!.vidaAtual).toBe(12);
      passar();
      expect(envio().corpo).toMatchObject([{ tipo: 'DESFAZER' }]);
    });

    it('vale também para a essência', () => {
      const fila = curou({ essencia: 0, essenciaGuardada: 2 }, 'essencia');

      expect(fila.proximoDesfazer()).toMatchObject({ essencia: 0, essenciaGuardada: 2 });
      fila.desfazer();
      expect(fila.estado()!.essenciaAtual).toBe(4);
    });

    it('cura que apareceu em parte: o desfazer simulado baixa só a parte que apareceu', () => {
      const fila = curou({ vida: 1, vidaGuardada: 3 });

      fila.desfazer();

      expect(fila.estado()!.vidaAtual).toBe(11);
    });

    it('depois de outra perda não há mais nada guardado: o desfazer tira o valor inteiro', () => {
      const fila = curou({ vida: 0, vidaGuardada: 2 });
      fila.ler();
      ler(estado({ vidaAtual: 10, vidaTotal: 12 }));

      fila.desfazer();

      expect(fila.estado()!.vidaAtual).toBe(8);
    });

    it('desfazer um dano sob penalidade continua devolvendo o que ele tirou da tela', () => {
      const fila = aberta(cheia());
      fila.aplicar({ vida: -1 });
      passar();
      envio().ok(estado({ vidaAtual: 11, vidaTotal: 12 }), [{ vida: -1, vidaGuardada: -7 }]);

      fila.desfazer();

      expect(fila.estado()!.vidaAtual).toBe(12);
    });

    it('desfazer tocado antes da resposta recebe o valor guardado quando ela chega', () => {
      const fila = aberta(cheia());
      fila.aplicar({ vida: 2 });
      passar();
      const primeiro = envio();
      fila.desfazer();
      primeiro.ok(cheia(), [{ vida: 0, vidaGuardada: 2 }]);

      expect(fila.pendentes()).toBe(1);
      expect(fila.estado()!.vidaAtual).toBe(12);
    });

    it('recusa que ainda guardou alguma coisa é parcial', () => {
      const fila = curou({ vida: 0, vidaGuardada: 1, motivo: 'Entrou só uma parte' });
      expect(fila.recusas()).toMatchObject([{ parcial: true }]);
    });

    it('recusa que só guardou essência também é parcial', () => {
      const fila = curou({ essencia: 0, essenciaGuardada: 1, motivo: 'Entrou só uma parte' }, 'essencia');
      expect(fila.recusas()).toMatchObject([{ parcial: true }]);
    });

    it('servidor antigo, sem os campos: a cura sem efeito sai do desfazer como antes', () => {
      const fila = curou({ vida: 0 });
      expect(fila.proximoDesfazer()).toBeNull();
    });

    it('fila guardada por uma versão anterior continua abrindo e desfaz como antes', () => {
      guardado.setItem('sessao:3:7', JSON.stringify({
        desfazer: [{ acao: { id: 'a-1', tipo: 'VIDA', valor: -5 }, efeito: { vida: -5, essencia: 0, membro: 0 } }],
        visto: estado({ vidaAtual: 13 }), lidoEm: 1, salvoEm: 1,
        regras: { usaDanoPorMembro: true, danoMembroAfetaVidaTotal: true }, ficha: null,
      }));

      const fila = abrir();

      expect(fila.proximoDesfazer()).toMatchObject({ vida: -5 });
      fila.desfazer();
      expect(fila.estado()!.vidaAtual).toBe(18);
    });
  });

  describe('lerDeNovo: leitura pedida depois de gravar por fora da fila', () => {
    it('com uma leitura no ar, sai outra quando ela acaba, e só uma', () => {
      const fila = aberta();
      fila.ler();
      const velha = http.expectOne(URL_ESTADO);
      fila.lerDeNovo();
      fila.lerDeNovo();
      http.expectNone(URL_ESTADO);
      velha.flush(estado());
      ler(estado({ vidaAtual: 10 }));
      expect(fila.estado()!.vidaAtual).toBe(10);
      passar(60_000);
      http.expectNone(URL_ESTADO);
    });

    it('com o envio no ar, lê depois dele sem apagar o toque que ainda não saiu', () => {
      const fila = aberta();
      fila.aplicar({ vida: -1 });
      passar();
      const primeiro = envio();
      fila.aplicar({ vida: -2 });
      fila.lerDeNovo();
      primeiro.ok(estado({ vidaAtual: 17 }));
      expect(fila.pendentes()).toBe(1);
      passar();
      const segundo = envio();
      expect(segundo.corpo).toEqual([{ tipo: 'VIDA', valor: -2 }]);
      segundo.ok(estado({ vidaAtual: 15 }));
      passar(60_000);
      http.expectNone(URL_ESTADO);
    });
  });
});

describe('(FE-192) dano por parte do corpo', () => {
  let http: HttpTestingController;
  let guardado: Storage;

  beforeEach(() => {
    vi.useFakeTimers();
    guardado = armazenamento();
    vi.stubGlobal('localStorage', guardado);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: RECARREGAR, useValue: vi.fn() },
        { provide: SERVIDOR_RESPONDE, useValue: () => Promise.resolve(true) },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 3 }), expirarSessao: vi.fn(), bloqueada: () => false } },
        { provide: ToastService, useValue: { info: vi.fn(), error: vi.fn(), success: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const parte = (id: number, nome: string, vida: number, dano = 0) =>
    ({ membroCorpoConfigId: id, nome, vida, danoRecebido: dano, vidaRestante: Math.max(0, vida - dano) });
  const corpo = (vidaAtual = 100, braco = 0): FichaEstadoCombate => ({
    vidaAtual, vidaTotal: 100, essenciaAtual: 4, essenciaTotal: 4, podeEditar: true,
    membros: [parte(1, 'Cabeça', 75), parte(2, 'Braço direito', 10, braco), parte(3, 'Tronco', 35)],
  });

  function aberta(inicial = corpo(), regras: Partial<{ usaDanoPorMembro: boolean; danoExcedenteContinua: boolean }> = {}) {
    const fila = TestBed.inject(FilaSessaoService).abrir(7);
    fila.definirRegras({ usaDanoPorMembro: true, danoMembroAfetaVidaTotal: true, ...regras });
    fila.ler();
    http.expectOne(URL_ESTADO).flush(inicial);
    return fila;
  }

  const vida = (f: FilaFicha) => f.estado()!.vidaAtual;
  const dano = (f: FilaFicha, id: number) => f.estado()!.membros.find((m) => m.membroCorpoConfigId === id)!.danoRecebido;
  const enviar = () => {
    vi.advanceTimersByTime(800);
    return http.expectOne(URL_ACOES);
  };

  it('golpe de 100 no braço de 10: mostra 90, braço perdido, envia -100 e desfaz antes da resposta', () => {
    const fila = aberta();
    expect(fila.aplicar({ membro: { id: 2, dano: 100 } })).toBe('Braço direito');
    expect(vida(fila)).toBe(90);
    expect(dano(fila, 2)).toBe(10);
    fila.desfazer();
    expect(vida(fila)).toBe(100);
    expect(dano(fila, 2)).toBe(0);
    expect(enviar().request.body.acoes[0]).toEqual(expect.objectContaining({ tipo: 'MEMBRO', valor: -100, membroId: 2 }));
  });

  it('desfazer depois da resposta volta a 100', () => {
    const fila = aberta();
    fila.aplicar({ membro: { id: 2, dano: 100 } });
    const req = enviar();
    req.flush({ estado: corpo(90, 10), resultados: [{ id: req.request.body.acoes[0].id, vida: -10, essencia: 0, membroId: 2, membro: -10, motivo: null }] });
    fila.desfazer();
    expect(vida(fila)).toBe(100);
    expect(dano(fila, 2)).toBe(0);
  });

  it('segundo golpe no braço perdido não entra na fila', () => {
    const fila = aberta();
    fila.aplicar({ membro: { id: 2, dano: 100 } });
    expect(fila.aplicar({ membro: { id: 2, dano: 5 } })).toBeNull();
    expect(fila.pendentes()).toBe(1);
    expect(vida(fila)).toBe(90);
  });

  it('regra "continua": o que passa do membro leva a vida a 0, e desfazer devolve', () => {
    const fila = aberta(corpo(), { danoExcedenteContinua: true });
    fila.aplicar({ membro: { id: 2, dano: 100 } });
    expect(vida(fila)).toBe(0);
    expect(dano(fila, 2)).toBe(10);
    fila.desfazer();
    expect(vida(fila)).toBe(100);
    expect(dano(fila, 2)).toBe(0);
  });

  it('cabeça 75 e tronco 35 dão 0 e desfazem até 100', () => {
    const fila = aberta();
    fila.aplicar({ membro: { id: 1, dano: 75 } });
    fila.aplicar({ membro: { id: 3, dano: 35 } });
    expect(vida(fila)).toBe(0);
    expect(dano(fila, 3)).toBe(35);
    fila.desfazer();
    fila.desfazer();
    expect(vida(fila)).toBe(100);
    expect(dano(fila, 1) + dano(fila, 3)).toBe(0);
  });

  it('cura de 30 com 10 de dano devolve 10', () => {
    const fila = aberta(corpo(50, 10));
    fila.aplicar({ membro: { id: 2, dano: -30 } });
    expect(vida(fila)).toBe(60);
    expect(dano(fila, 2)).toBe(0);
  });

  it('dano antigo 100 num braço de 10: curar 5 e desfazer volta a 100', () => {
    const fila = aberta(corpo(20, 100));
    fila.aplicar({ membro: { id: 2, dano: -5 } });
    expect(vida(fila)).toBe(25);
    expect(dano(fila, 2)).toBe(5);
    fila.desfazer();
    expect(vida(fila)).toBe(20);
    expect(dano(fila, 2)).toBe(100);
  });

  it('CURAR_TUDO enche a vida e as partes, não muda essência, envia só id e tipo, e desfaz', () => {
    const fila = aberta({ ...corpo(40, 10), essenciaAtual: 1 });
    fila.aplicar({ curarTudo: true });
    expect(vida(fila)).toBe(100);
    expect(dano(fila, 2)).toBe(0);
    expect(fila.estado()!.essenciaAtual).toBe(1);
    expect(fila.proximoDesfazer()?.curarTudo).toBe(true);
    const req = enviar();
    const { id } = req.request.body.acoes[0];
    expect(req.request.body.acoes[0]).toEqual({ id, tipo: 'CURAR_TUDO' });
    req.flush({ estado: { ...corpo(100, 0), essenciaAtual: 1 }, resultados: [
      { id, vida: 60, essencia: 0, membroId: null, membro: 0, motivo: null, membros: [{ membroId: 2, valor: 10 }] },
    ] });
    expect(fila.proximoDesfazer()?.curarTudo).toBe(true);
    fila.desfazer();
    expect(vida(fila)).toBe(40);
    expect(dano(fila, 2)).toBe(10);
    expect(fila.estado()!.essenciaAtual).toBe(1);
  });

  it('dano por membro desligado: como antes, só a vida', () => {
    const fila = aberta(corpo(), { usaDanoPorMembro: false });
    fila.aplicar({ membro: { id: 2, dano: 100 } });
    expect(vida(fila)).toBe(0);
    expect(dano(fila, 2)).toBe(0);
  });

  it('depois da resposta, desfaz pelo quanto o servidor mudou o dano guardado', () => {
    const fila = aberta(corpo(20, 100));
    fila.aplicar({ membro: { id: 2, dano: -5 } });
    const req = enviar();
    const { id } = req.request.body.acoes[0];
    req.flush({ estado: corpo(25, 5), resultados: [
      { id, vida: 5, essencia: 0, membroId: 2, membro: 5, membroGuardado: 95, motivo: null },
    ] });
    fila.desfazer();
    expect(vida(fila)).toBe(20);
    expect(dano(fila, 2)).toBe(100);
  });

  it('CURAR_TUDO desfeito antes da resposta continua "curar tudo" e volta depois de confirmado', () => {
    const fila = aberta(corpo(40, 10));
    fila.aplicar({ curarTudo: true });
    const req = enviar();
    const { id } = req.request.body.acoes[0];
    fila.desfazer();
    req.flush({ estado: corpo(100, 0), resultados: [
      { id, vida: 60, essencia: 0, membroId: null, membro: 0, motivo: null, membros: [{ membroId: 2, valor: 10 }] },
    ] });
    expect(vida(fila)).toBe(40);
    expect(dano(fila, 2)).toBe(10);
  });

  it('lê a regra "continua" do jogo', () => {
    const fila = aberta();
    fila.lerRegras(1);
    http.expectOne(URL_REGRAS).flush({ danoExcedenteContinua: true });
    expect(fila.regras().danoExcedenteContinua).toBe(true);
  });
});
