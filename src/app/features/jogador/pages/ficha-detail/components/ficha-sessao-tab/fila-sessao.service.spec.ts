import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FichaEstadoCombate } from '@core/models/ficha.model';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { FilaFicha, FilaSessaoService } from './fila-sessao.service';

const URL_ESTADO = '/api/v1/fichas/7/estado-combate';
const URL_VIDA = '/api/v1/fichas/7/vida';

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
    membros: [{ membroCorpoConfigId: 2, nome: 'Braço direito', vida: 9, danoRecebido: danoBraco, vidaRestante: 9 - danoBraco }],
    ...p,
  };
}

describe('FilaSessaoService', () => {
  let http: HttpTestingController;
  let guardado: Storage;
  const usuario = signal<{ id: number } | null>({ id: 3 });

  function configurar(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: usuario, expirarSessao: vi.fn() } },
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
  const semRede = () => http.expectOne(URL_ESTADO).error(new ProgressEvent('error'), { status: 0 });
  function gravar() {
    const req = http.expectOne(URL_VIDA);
    expect(req.request.method).toBe('PUT');
    return req;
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

  it('(1) dez toques em −1 geram um PUT só', () => {
    const fila = aberta();
    for (let i = 0; i < 10; i++) {
      fila.aplicar({ vida: -1 });
      passar(100);
    }
    expect(fila.estado()!.vidaAtual).toBe(8);

    passar();
    ler(estado());
    const put = gravar();
    expect(put.request.body).toEqual({ vidaAtual: 8 });
    put.flush({});

    passar(60_000);
    http.verify();
    expect(fila.pendentes()).toBe(0);
    expect(fila.salvoEm()).not.toBeNull();
  });

  it('(2) servidor mudou de 18 para 12 com −5 pendente: resulta 7', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado({ vidaAtual: 12 }));
    const put = gravar();
    expect(put.request.body).toEqual({ vidaAtual: 7 });
    put.flush({});
    expect(fila.estado()!.vidaAtual).toBe(7);
  });

  it('(3) resposta perdida não aplica duas vezes', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado());
    gravar().error(new ProgressEvent('error'), { status: 0 });
    expect(fila.estado()!.vidaAtual).toBe(13);

    passar(2000);
    ler(estado({ vidaAtual: 13 }));
    http.expectNone(URL_VIDA);
    expect(fila.pendentes()).toBe(0);
    expect(fila.estado()!.vidaAtual).toBe(13);
  });

  it('(3b) resposta perdida sem gravação: grava o mesmo alvo', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado());
    gravar().error(new ProgressEvent('error'), { status: 0 });

    passar(2000);
    ler(estado());
    expect(gravar().request.body).toEqual({ vidaAtual: 13 });
  });

  it('(3c) valor que não é a base nem o alvo: não adivinha, pergunta', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado());
    gravar().error(new ProgressEvent('error'), { status: 0 });

    passar(2000);
    ler(estado({ vidaAtual: 12 }));
    http.expectNone(URL_VIDA);
    expect(fila.situacao()).toBe('conflito');
    expect(fila.estado()!.vidaAtual).toBe(12);
    expect(fila.conflito()).toContain('12');
    expect(fila.conflito()).toContain('−5');

    fila.aplicarConflito();
    ler(estado({ vidaAtual: 12 }));
    expect(gravar().request.body).toEqual({ vidaAtual: 7 });
  });

  it('(3d) conflito descartado não grava nada', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado());
    gravar().error(new ProgressEvent('error'), { status: 0 });
    passar(2000);
    ler(estado({ vidaAtual: 12 }));

    fila.descartar();
    passar(60_000);
    http.verify();
    expect(fila.pendentes()).toBe(0);
    expect(fila.estado()!.vidaAtual).toBe(12);
  });

  it('(4) sem rede a fila persiste e sobrevive à recriação do serviço', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    fila.aplicar({ vida: -1 });
    fila.aplicar({ essencia: -1 });
    passar();
    semRede();
    expect(fila.situacao()).toBe('sem-conexao');
    expect(fila.pendentes()).toBe(3);
    expect(guardado.getItem('sessao:3:7')).toContain('pendentes');

    TestBed.resetTestingModule();
    configurar();
    const nova = abrir();
    expect(nova.pendentes()).toBe(3);
    expect(nova.estado()!.vidaAtual).toBe(16);
    expect(nova.estado()!.essenciaAtual).toBe(3);
    expect(nova.lidoEm()).not.toBeNull();

    passar(0);
    ler(estado());
    expect(gravar().request.body).toEqual({ vidaAtual: 16, essenciaAtual: 3 });
  });

  it('tenta de novo em 2, 5, 15 e depois a cada 30 s', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    semRede();
    for (const espera of [2000, 5000, 15000, 30000, 30000]) {
      passar(espera - 1);
      http.expectNone(URL_ESTADO);
      passar(1);
      semRede();
    }
  });

  it('tenta na hora quando a rede volta', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    semRede();
    window.dispatchEvent(new Event('online'));
    ler(estado());
    gravar();
  });

  it('erro 4xx para, mostra a mensagem do servidor e permite descartar', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    ler(estado());
    gravar().flush({ message: 'Ficha encerrada.' }, { status: 409, statusText: 'Conflict' });
    expect(fila.situacao()).toBe('recusada');
    expect(fila.mensagem()).toBe('Ficha encerrada.');
    passar(60_000);
    http.expectNone(URL_ESTADO);

    fila.descartar();
    expect(fila.pendentes()).toBe(0);
    expect(fila.estado()!.vidaAtual).toBe(18);
  });

  it('(5) desfazer devolve a variação efetiva, também depois de gravado', () => {
    const fila = aberta(estado({ vidaAtual: 4 }));
    fila.aplicar({ vida: -10 });
    expect(fila.estado()!.vidaAtual).toBe(0);
    passar();
    ler(estado({ vidaAtual: 4 }));
    gravar().flush({});

    fila.desfazer();
    expect(fila.estado()!.vidaAtual).toBe(4);
    passar();
    ler(estado({ vidaAtual: 0 }));
    expect(gravar().request.body).toEqual({ vidaAtual: 4 });
  });

  it('desfazer antes de gravar não chama o PUT', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    fila.desfazer();
    expect(fila.pendentes()).toBe(0);
    passar();
    http.expectNone(URL_VIDA);
  });

  it('(6) 5 no braço com vida 14: um PUT com braço 5 e vida 9, e o reenvio não muda', () => {
    const inicial = estado({ vidaAtual: 14 });
    const fila = aberta(inicial);
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    expect(fila.estado()!.vidaAtual).toBe(9);
    expect(fila.estado()!.membros[0].vidaRestante).toBe(4);
    passar();
    ler(inicial);
    const corpo = { vidaAtual: 9, membros: [{ membroCorpoConfigId: 2, danoRecebido: 5 }] };
    const put = gravar();
    expect(put.request.body).toEqual(corpo);
    put.error(new ProgressEvent('error'), { status: 0 });

    passar(2000);
    ler(inicial);
    const reenvio = gravar();
    expect(reenvio.request.body).toEqual(corpo);
    reenvio.flush({});
    http.verify();
  });

  it('(7) desfazer o dano no braço volta braço 0 e vida 14', () => {
    const fila = aberta(estado({ vidaAtual: 14 }));
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    passar();
    ler(estado({ vidaAtual: 14 }));
    gravar().flush({});

    fila.desfazer();
    passar();
    ler(estado({ vidaAtual: 9 }, 5));
    expect(gravar().request.body).toEqual({ vidaAtual: 14, membros: [{ membroCorpoConfigId: 2, danoRecebido: 0 }] });
  });

  it('vida 3, dano 5 no braço, desfazer: volta a 3', () => {
    const fila = aberta(estado({ vidaAtual: 3 }));
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    expect(fila.estado()!.vidaAtual).toBe(0);
    passar();
    ler(estado({ vidaAtual: 3 }));
    gravar().flush({});

    fila.desfazer();
    passar();
    ler(estado({ vidaAtual: 0 }, 5));
    expect(gravar().request.body).toEqual({ vidaAtual: 3, membros: [{ membroCorpoConfigId: 2, danoRecebido: 0 }] });
  });

  it('curar o membro devolve o mesmo tanto, sem passar do total', () => {
    const fila = aberta(estado({ vidaAtual: 17 }, 5));
    fila.aplicar({ membro: { id: 2, dano: -9 } });
    expect(fila.estado()!.membros[0].danoRecebido).toBe(0);
    expect(fila.estado()!.vidaAtual).toBe(18);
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
    passar();
    ler(estado());
    expect(gravar().request.body).toEqual({ vidaAtual: 18, membros: [{ membroCorpoConfigId: 2, danoRecebido: 5 }] });
  });

  it('(10) dano por membro desligado com mudança na fila: o PUT não leva membros', () => {
    const fila = aberta();
    fila.aplicar({ membro: { id: 2, dano: 5 } });
    fila.definirRegras({ usaDanoPorMembro: false, danoMembroAfetaVidaTotal: true });
    passar();
    ler(estado());
    expect(gravar().request.body).toEqual({ vidaAtual: 13 });
  });

  it('toque durante o envio entra na leva seguinte, sem contar duas vezes', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado());
    const primeiro = gravar();
    fila.aplicar({ vida: -1 });
    passar(5000);
    http.expectNone(URL_ESTADO);
    expect(fila.estado()!.vidaAtual).toBe(12);
    primeiro.flush({});

    passar();
    ler(estado({ vidaAtual: 13 }));
    expect(gravar().request.body).toEqual({ vidaAtual: 12 });
  });

  it('avisa quando o servidor mudou sem nada pendente', () => {
    const fila = aberta();
    expect(fila.mudancaExterna()).toBeNull();
    fila.ler();
    ler(estado({ vidaAtual: 12 }));
    expect(fila.mudancaExterna()).toMatchObject({ de: 18, para: 12 });
  });

  it('não grava a fila de um usuário com a sessão de outro', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    usuario.set({ id: 9 });
    passar(60_000);
    http.expectNone(URL_ESTADO);
    expect(abrir().pendentes()).toBe(0);
  });

  it('armazenamento cheio ou bloqueado não derruba a sessão', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('cheio'); } });
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    expect(fila.estado()!.vidaAtual).toBe(17);
  });

  it('restaurar tudo limpa a fila depois de o servidor confirmar', () => {
    const fila = aberta(estado({ vidaAtual: 4 }));
    fila.aplicar({ vida: -1 });
    fila.restaurar();
    http.expectOne('/api/v1/fichas/7/resetar-estado').flush({});
    ler(estado());
    passar(60_000);
    http.verify();
    expect(fila.pendentes()).toBe(0);
    expect(fila.proximoDesfazer()).toBeNull();
    expect(fila.estado()!.vidaAtual).toBe(18);
  });

  it('desfazer e depois conflito: descartar leva também a volta', () => {
    const fila = aberta();
    fila.aplicar({ vida: -5 });
    passar();
    ler(estado());
    gravar().error(new ProgressEvent('error'), { status: 0 });
    fila.desfazer();
    passar();
    ler(estado({ vidaAtual: 12 }));
    expect(fila.situacao()).toBe('conflito');
    expect(fila.estado()!.vidaAtual).toBe(12);

    fila.descartar();
    passar(60_000);
    http.verify();
    expect(fila.pendentes()).toBe(0);
  });

  it('recusada: mostra o servidor, a leitura seguinte não muda isso e descartar só leva o recusado', () => {
    const fila = aberta();
    fila.aplicar({ vida: -1 });
    passar();
    ler(estado());
    gravar().flush({ message: 'Não.' }, { status: 400, statusText: 'Bad Request' });
    expect(fila.estado()!.vidaAtual).toBe(18);
    fila.ler();
    ler(estado());
    expect(fila.situacao()).toBe('recusada');
    fila.aplicar({ essencia: -1 });

    fila.descartar();
    expect(fila.pendentes()).toBe(1);
    passar(0);
    ler(estado());
    expect(gravar().request.body).toEqual({ essenciaAtual: 3 });
  });

});
