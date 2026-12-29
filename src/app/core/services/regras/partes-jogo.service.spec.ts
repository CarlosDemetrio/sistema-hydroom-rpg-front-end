import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { TempoRealService, type Evento } from '@core/services/tempo-real/tempo-real.service';
import { PartesJogoService } from './partes-jogo.service';

const URL = '/api/v1/jogos/1/regras';

describe('PartesJogoService', () => {
  const usuario = signal<{ id: number } | null>({ id: 3 });
  const saiu = signal(false);
  const jogoAtual = signal<number | null>(1);
  let http: HttpTestingController;
  let avisos: Subject<Evento | 'tudo'>;
  let mesas: Subject<number>;

  function servico(): PartesJogoService {
    TestBed.resetTestingModule();
    avisos = new Subject();
    mesas = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: usuario, saiu } },
        { provide: CurrentGameService, useValue: { currentGameId: jogoAtual } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => avisos, mesas: () => mesas } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(PartesJogoService);
  }

  const ler = (partes: PartesJogoService, corpo: object, jogoId = 1) => {
    partes.carregar(jogoId).subscribe({ error: () => undefined });
    http.expectOne(`/api/v1/jogos/${jogoId}/regras`).flush(corpo);
  };

  beforeEach(() => {
    localStorage.clear();
    usuario.set({ id: 3 });
    saiu.set(false);
    jogoAtual.set(1);
  });

  afterEach(() => http.verify());

  it('(FE-184) a Influência, ao contrário das outras, só liga se o servidor disser', () => {
    const partes = servico();
    expect(partes.ligada('INFLUENCIA', 1)).toBe(false);
    ler(partes, {});
    expect(partes.ligada('INFLUENCIA', 1)).toBe(false);
    ler(partes, { partes: { INFLUENCIA: true } });
    expect(partes.ligada('INFLUENCIA', 1)).toBe(true);
    expect(servico().ligada('INFLUENCIA', 1)).toBe(true);
  });

  it('guarda o modo de custo das vantagens; sem o campo, é por nível', () => {
    const partes = servico();
    expect(partes.modoCusto(1)).toBe('POR_NIVEL');
    ler(partes, { modoCustoVantagem: 'TOTAL' });
    expect(partes.modoCusto(1)).toBe('TOTAL');
    ler(partes, {});
    expect(partes.modoCusto(1)).toBe('POR_NIVEL');
    ler(partes, { modoCustoVantagem: 'TOTAL' });
    expect(servico().modoCusto(1)).toBe('TOTAL');
  });

  it('(FE-143) guarda a evolução e o limite dos companheiros, só do jogo lido', () => {
    const partes = servico();
    ler(partes, { evolucaoCompanheiro: 'XP_PROPRIO', limiteCompanheiros: 2 });

    expect(partes.evolucaoCompanheiro(1)).toBe('XP_PROPRIO');
    expect(partes.limiteCompanheiros(1)).toBe(2);
    expect(partes.evolucaoCompanheiro(2)).toBe('NIVEL_DO_DONO');
    expect(partes.limiteCompanheiros(2)).toBeNull();
    expect(servico().limiteCompanheiros(1)).toBe(2);
  });

  it('(FE-143) o que o aparelho guardou antes, sem os campos, usa os padrões', () => {
    localStorage.setItem('regras:1', JSON.stringify({ desligadas: [], afetaVida: true }));
    const partes = servico();

    expect(partes.evolucaoCompanheiro(1)).toBe('NIVEL_DO_DONO');
    expect(partes.limiteCompanheiros(1)).toBeNull();
  });

  it('guarda se subir de nível recupera; sem o campo (servidor antigo), não', () => {
    const partes = servico();
    expect(partes.subirRecupera(1)).toBe(false);
    ler(partes, { subirNivelRecupera: true });
    expect(partes.subirRecupera(1)).toBe(true);
    ler(partes, {});
    expect(partes.subirRecupera(1)).toBe(false);
    ler(partes, { subirNivelRecupera: true });
    expect(servico().subirRecupera(1)).toBe(true);
  });

  it('pedidos ao mesmo tempo viram um só; depois de respondido, pede de novo', () => {
    const partes = servico();
    let respostas = 0;
    partes.carregar(1).subscribe(() => respostas++);
    partes.carregar(1).subscribe(() => respostas++);
    http.expectOne(URL).flush({});
    expect(respostas).toBe(2);
    ler(partes, {});
  });

  it('depois de uma recusa não aproveita o pedido que já estava no ar', () => {
    const partes = servico();
    ler(partes, {});
    partes.carregar(1).subscribe();
    partes.relerLidas();
    const pedidos = http.match(URL);
    expect(pedidos).toHaveLength(2);
    pedidos.forEach((p) => p.flush({}));
  });

  it('sem resposta, e com chave ausente, a parte está ligada', () => {
    const partes = servico();
    expect(partes.ligada('ESSENCIA')).toBe(true);
    ler(partes, { partes: { AMEACA: false } });
    expect(partes.ligada('AMEACA')).toBe(false);
    expect(partes.ligada('ESSENCIA')).toBe(true);
    expect(partes.danoMembroAfetaVidaTotal()).toBe(true);
  });

  it('erro na leitura deixa a última lida; 404 volta tudo a ligado', () => {
    const partes = servico();
    ler(partes, { partes: { ESSENCIA: false } });

    partes.carregar(1).subscribe({ error: () => undefined });
    http.expectOne(URL).flush({}, { status: 500, statusText: 'x' });
    expect(partes.ligada('ESSENCIA')).toBe(false);

    partes.carregar(1).subscribe({ error: () => undefined });
    http.expectOne(URL).flush({}, { status: 404, statusText: 'x' });
    expect(partes.ligada('ESSENCIA')).toBe(true);
  });

  it('erro na primeira leitura: tudo ligado', () => {
    const partes = servico();
    partes.carregar(1).subscribe({ error: () => undefined });
    http.expectOne(URL).error(new ProgressEvent('error'));
    expect(partes.ligada('APTIDOES')).toBe(true);
  });

  it('regra mudada pelo canal: relê as partes do jogo, e todas ao reconectar', () => {
    const partes = servico();
    ler(partes, { partes: {} });

    avisos.next({ tipo: 'regras', jogoId: 1 });
    http.expectOne(URL).flush({ partes: { APTIDOES: false } });
    expect(partes.ligada('APTIDOES', 1)).toBe(false);

    avisos.next('tudo');
    http.expectOne(URL).flush({ partes: {} });
    expect(partes.ligada('APTIDOES', 1)).toBe(true);

    // Jogo que este aparelho nunca leu: nada a atualizar
    avisos.next({ tipo: 'regras', jogoId: 9 });
  });

  it('guarda no aparelho e relê ao abrir de novo', () => {
    ler(servico(), { usaDanoPorMembro: false, danoMembroAfetaVidaTotal: false, partes: {} });

    const depois = servico();
    expect(depois.ligada('DANO_MEMBRO', 1)).toBe(false);
    expect(depois.danoMembroAfetaVidaTotal(1)).toBe(false);
  });

  it('cada jogo tem as suas; sem jogoId vale o jogo atual', () => {
    const partes = servico();
    ler(partes, { partes: { PROSPECCAO: false } }, 2);
    expect(partes.ligada('PROSPECCAO')).toBe(true);
    expect(partes.ligada('PROSPECCAO', 2)).toBe(false);
    jogoAtual.set(2);
    expect(partes.ligada('PROSPECCAO')).toBe(false);
  });

  it('troca de usuário apaga o guardado', () => {
    const partes = servico();
    ler(partes, { partes: { ESSENCIA: false } });
    TestBed.tick();

    usuario.set({ id: 4 });
    TestBed.tick();

    expect(partes.ligada('ESSENCIA')).toBe(true);
    expect(localStorage.getItem('regras:1')).toBeNull();
  });

  it('saída apaga o guardado; sessão vencida não', () => {
    const partes = servico();
    ler(partes, { partes: { ESSENCIA: false } });
    TestBed.tick();

    usuario.set(null);
    TestBed.tick();
    expect(partes.ligada('ESSENCIA')).toBe(false);

    saiu.set(true);
    TestBed.tick();
    expect(partes.ligada('ESSENCIA')).toBe(true);
    expect(localStorage.getItem('regras:1')).toBeNull();
  });

  it('o dado dos testes: d20 sem resposta, o do jogo quando vem, nulo com a parte desligada', () => {
    const partes = servico();
    expect(partes.dadoDosTestes(1)).toBe(20);
    ler(partes, { dadoTeste: 12 });
    expect(partes.dadoDosTestes(1)).toBe(12);
    ler(partes, { partes: { DADO_TESTE: false }, dadoTeste: 12 });
    expect(partes.dadoDosTestes(1)).toBeNull();
    ler(partes, { dadoTeste: null });
    expect(partes.dadoDosTestes(1)).toBe(20);
    ler(partes, { dadoTeste: 8 });
    // Outra visita: vale o que ficou no aparelho
    expect(servico().dadoDosTestes(1)).toBe(8);
  });

  it('(FE-217A) a mesa online só vale ligada quando o servidor diz', () => {
    const partes = servico();
    expect(partes.ligada('MESA_ONLINE', 1)).toBe(false);
    ler(partes, {});
    expect(partes.ligada('MESA_ONLINE', 1)).toBe(false);
    ler(partes, { partes: { MESA_ONLINE: true } });
    expect(partes.ligada('MESA_ONLINE', 1)).toBe(true);
    expect(servico().ligada('MESA_ONLINE', 1)).toBe(true);
  });

  it('(FE-217A) regras sem `mesaAberta` não apagam a dica, e a dica não vai ao aparelho', () => {
    const partes = servico();
    ler(partes, { partes: { MESA_ONLINE: true }, mesaAberta: true });
    expect(partes.mesaAberta(1)).toBe(true);
    expect(localStorage.getItem('regras:1')).not.toContain('mesaAberta');
    expect(servico().mesaAberta(1)).toBe(false);

    const outra = servico();
    ler(outra, { partes: { MESA_ONLINE: true }, mesaAberta: true });
    outra.aplicar(1, { partes: { MESA_ONLINE: true } });
    expect(outra.mesaAberta(1)).toBe(true);
    ler(outra, { partes: { MESA_ONLINE: true }, mesaAberta: false });
    expect(outra.mesaAberta(1)).toBe(false);
  });

  it('(FE-217A) o aviso `mesa` abre a dica; com a parte desligada, não abre nada', () => {
    const partes = servico();
    ler(partes, { partes: {} });
    mesas.next(1);
    partes.mesaMudou(1, true);
    expect(partes.mesaAberta(1)).toBe(false);
    partes.mesaMudou(1, false);

    ler(partes, { partes: { MESA_ONLINE: true } });
    expect(partes.mesaAberta(1)).toBe(false);
    mesas.next(1);
    expect(partes.mesaAberta(1)).toBe(true);
    partes.mesaMudou(1, false);
    expect(partes.mesaAberta(1)).toBe(false);
  });

  it('(FE-217A) sair da conta apaga a dica', () => {
    const partes = servico();
    ler(partes, { partes: { MESA_ONLINE: true }, mesaAberta: true });
    TestBed.tick();

    saiu.set(true);
    TestBed.tick();
    saiu.set(false);
    ler(partes, { partes: { MESA_ONLINE: true } });
    expect(partes.mesaAberta(1)).toBe(false);
  });

  it('(FE-238) redistribuir, pegar item e sorte: sem resposta valem os do jogo que já existe', () => {
    const partes = servico();
    expect(partes.redistribui(1)).toBe(true);
    expect(partes.modoPegarItem(1)).toBe('LIVRE');
    expect(partes.numeroSorteTravado(1)).toBe(false);
    ler(partes, {});
    expect(partes.redistribui(1)).toBe(true);
    expect(partes.modoPegarItem(1)).toBe('LIVRE');
    expect(partes.numeroSorteTravado(1)).toBe(false);
  });

  it('(FE-238) guarda as três para a ficha sem internet, só do jogo lido', () => {
    const partes = servico();
    ler(partes, { jogadorRedistribuiPontos: false, modoPegarItem: 'PAGANDO', numeroSorteTravado: true });

    for (const s of [partes, servico()]) {
      expect(s.redistribui(1)).toBe(false);
      expect(s.modoPegarItem(1)).toBe('PAGANDO');
      expect(s.numeroSorteTravado(1)).toBe(true);
      expect(s.redistribui(2)).toBe(true);
      expect(s.modoPegarItem(2)).toBe('LIVRE');
      expect(s.numeroSorteTravado(2)).toBe(false);
    }
  });
});
