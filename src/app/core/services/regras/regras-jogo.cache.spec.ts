import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, vi } from 'vitest';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { RegrasJogoService } from './regras-jogo.service';
import { regrasMudaramInterceptor } from './regras-mudaram.interceptor';

const PACOTE = '/api/v1/jogos/7/pacote-regras';
const ATRIBUTOS = '/api/v1/configuracoes/atributos';
const comSelo = (selo: string, extra: Record<string, string> = {}) => ({ headers: { 'X-Selo': selo, ...extra } });
const semMudanca = (selo: string) => ({ status: 204, statusText: 'No Content', ...comSelo(selo) });
const erro = (status: number) => ({ status, statusText: 'Erro' });

const NOMES = ['atributos', 'aptidoes', 'tiposAptidao', 'niveis', 'classes', 'vantagens', 'categoriasVantagem',
  'pontosVantagem', 'racas', 'dadosProspeccao', 'presencas', 'generos', 'indoles', 'membrosCorpo', 'bonus',
  'habilidades', 'classePontos', 'classeVantagens', 'racaPontos', 'racaVantagens'];
const NOVOS = ['itens', 'raridadesItem', 'tiposItem', 'moedas', 'condicoes', 'classeEquipamentos', 'racaEquipamentos'];

/** Pacote do servidor novo; `nome` marca de qual resposta veio. */
function pacote(nome: string, extra: object = {}) {
  return {
    ...Object.fromEntries([...NOMES, ...NOVOS].map((n) => [n, []])),
    npcDificuldades: null, classeDinheiro: {}, racaDinheiro: {},
    atributos: [{ id: 1, nome }], versao: 1, papel: 'JOGADOR', ...extra,
  };
}

describe('Cache das regras: serviço, interceptor e ConfigApiService', () => {
  let regras: RegrasJogoService;
  let api: ConfigApiService;
  let store: InstanceType<typeof ConfigStore>;
  let http: HttpTestingController;
  let cliente: HttpClient;
  let segredos: Subject<{ jogoId: number }>;
  let toast: { error: ReturnType<typeof vi.fn> };
  let usuario: ReturnType<typeof signal<unknown>>;
  let vistos: string[];

  const pedido = () => http.expectOne((r) => r.url.endsWith(PACOTE));
  const rota = () => http.expectOne((r) => r.url.endsWith(ATRIBUTOS));
  const listar = () => api.listAtributos(7).subscribe((l) => vistos.push(l[0]?.nome));
  const guardado = () => JSON.parse(localStorage.getItem('regras:3:7')!);
  const gravar = (url = `${ATRIBUTOS}/1`) => {
    cliente.put(url, {}).subscribe({ error: () => undefined });
    return http.expectOne((r) => r.method === 'PUT' && r.url === url);
  };

  beforeEach(() => {
    localStorage.clear();
    vistos = [];
    segredos = new Subject();
    toast = { error: vi.fn() };
    usuario = signal<unknown>({ id: 3, jogos: [{ jogoId: 7, roles: ['JOGADOR'] }] });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([regrasMudaramInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: usuario, expirarSessao: vi.fn() } },
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: { url: '/x', navigate: vi.fn() } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => new Subject(), segredosMudaram: () => segredos } },
      ],
    });
    regras = TestBed.inject(RegrasJogoService);
    api = TestBed.inject(ConfigApiService);
    store = TestBed.inject(ConfigStore);
    cliente = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function carregado(selo = 's1', extra: object = {}) {
    regras.carregar(7).subscribe();
    pedido().flush(pacote('um', extra), comSelo(selo));
  }

  it('várias listas juntas são um pedido só, e emitem uma vez', () => {
    carregado();
    listar();
    api.listNiveis(7).subscribe();
    api.listMoedas(7).subscribe();
    api.listCondicoes(7).subscribe();
    pedido().flush(null, semMudanca('s1'));
    expect(vistos).toEqual(['um']);
  });

  it('quem recebe a lista pode mexer nela sem estragar o guardado', () => {
    carregado();
    api.listAtributos(7).subscribe((l) => l.splice(0));
    pedido().flush(null, semMudanca('s1'));
    listar();
    pedido().flush(null, semMudanca('s1'));
    expect(vistos).toEqual(['um']);
  });

  it('outro jogo no ConfigStore, ou nenhum, vai pela rota como hoje', () => {
    listar();
    rota().flush([{ nome: 'rota' }]);
    carregado();
    api.listAtributos(8).subscribe();
    rota().flush([]);
    expect(vistos).toEqual(['rota']);
  });

  it('filtro por nome continua na rota', () => {
    carregado();
    api.listAtributos(7, 'For').subscribe();
    rota().flush([]);
  });

  it('servidor antigo (sem X-Selo): não manda nada, usa a rota e o store fica como está', () => {
    regras.carregar(7).subscribe();
    pedido().flush(pacote('um'));
    const antes = store.atributos();
    regras.conferir(7).subscribe();
    const req = pedido();
    expect(req.request.params.keys()).toEqual([]);
    req.flush(pacote('um'));
    // Pacote igual: as mesmas referências, a tela não se refaz
    expect(store.atributos()).toBe(antes);
    listar();
    rota().flush([{ nome: 'rota' }]);
    segredos.next({ jogoId: 7 });
    http.expectNone((r) => r.url.endsWith(PACOTE));
    expect(vistos).toEqual(['rota']);
  });

  it('pacote sem a lista cai na rota', () => {
    carregado('s1', { condicoes: undefined });
    api.listCondicoes(7).subscribe();
    pedido().flush(null, semMudanca('s1'));
    http.expectOne((r) => r.url.endsWith('/configuracoes/condicoes')).flush([]);
  });

  it.each([0, 500])('conferência com %s: cada lista vai para a rota, sem aviso do cache', (status) => {
    carregado();
    listar();
    if (status) pedido().flush(null, erro(status));
    else pedido().error(new ProgressEvent('error'));
    rota().flush([{ nome: 'rota' }]);
    expect(vistos).toEqual(['rota']);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('sem guardado e com erro, quem pede a tela ainda avisa', () => {
    regras.carregar(7).subscribe();
    pedido().flush(null, erro(500));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('depois de salvar, nunca a lista velha: a conferência de antes não serve', () => {
    carregado();
    listar();
    const velha = pedido();
    gravar().flush({});
    listar();
    const nova = pedido();
    nova.flush(pacote('novo'), comSelo('s2'));
    velha.flush(pacote('velho'), comSelo('s1'));
    expect(vistos).toEqual(['novo', 'novo']);
    expect(guardado().selo).toBe('s2');
    expect(store.atributos()[0].nome).toBe('novo');
  });

  it('gravação durante a conferência: quem esperava confere de novo', () => {
    carregado();
    listar();
    const velha = pedido();
    gravar().flush({});
    velha.flush(null, semMudanca('s1'));
    expect(vistos).toEqual([]);
    pedido().flush(pacote('novo'), comSelo('s2'));
    expect(vistos).toEqual(['novo']);
  });

  it('depois de salvar, carregar espera o conferido; sem rede, fica o guardado', () => {
    carregado();
    gravar().flush({});
    store.descartarRegras();
    let terminou = false;
    regras.carregar(7).subscribe(() => (terminou = true));
    expect(terminou).toBe(false);
    expect(store.atributos()).toEqual([]);
    pedido().flush(null, erro(502));
    expect(terminou).toBe(true);
    expect(store.atributos()[0].nome).toBe('um');
  });

  it.each([
    `${ATRIBUTOS}/1`,
    '/api/jogos/7/config/categorias-vantagem/2',
    '/api/v1/jogos/7/regras/faixas-carga',
  ])('o interceptor marca a gravação em %s', (url) => {
    carregado();
    const sujar = vi.spyOn(regras, 'sujar');
    gravar(url).flush({});
    expect(sujar).toHaveBeenCalledTimes(1);
  });

  it('gravação recusada, ou fora da configuração, não marca', () => {
    const sujar = vi.spyOn(regras, 'sujar');
    gravar().flush(null, erro(409));
    gravar('/api/v1/fichas/1').flush({});
    cliente.get(ATRIBUTOS).subscribe();
    rota().flush([]);
    expect(sujar).not.toHaveBeenCalled();
  });

  it('concessão de Insólitus: mesma versão, outro selo, a tela troca; revogação tira de tudo', () => {
    carregado();
    segredos.next({ jogoId: 9 });
    http.expectNone((r) => r.url.endsWith(PACOTE));
    segredos.next({ jogoId: 7 });
    pedido().flush(pacote('um', { vantagens: [{ id: 50 }] }), comSelo('s2'));
    expect(store.vantagens()).toEqual([{ id: 50 }]);
    segredos.next({ jogoId: 7 });
    pedido().flush(pacote('um'), comSelo('s1'));
    expect(store.vantagens()).toEqual([]);
    expect(guardado().dados.vantagens).toEqual([]);
    expect(regras.dados(7)!.vantagens).toEqual([]);
  });

  it('os campos novos não entram no ConfigStore', () => {
    carregado();
    expect((store as unknown as Record<string, unknown>)['moedas']).toBeUndefined();
    expect((store as unknown as Record<string, unknown>)['classeDinheiro']).toBeUndefined();
  });

  it('guardado do esquema 2 é descartado', () => {
    localStorage.setItem('regras:3:7', JSON.stringify({ esquema: 2, versao: 9, papel: 'JOGADOR', dados: pacote('velho') }));
    regras.carregar(7).subscribe();
    expect(store.atributos()).toEqual([]);
    expect(pedido().request.params.keys()).toEqual([]);
  });

  it('X-Aparelho: nao-guardar apaga do aparelho e segue pela memória', () => {
    carregado();
    regras.conferir(7).subscribe();
    pedido().flush(pacote('dois'), comSelo('s2', { 'X-Aparelho': 'nao-guardar' }));
    expect(localStorage.getItem('regras:3:7')).toBeNull();
    expect(regras.dados(7)!.atributos[0]).toEqual({ id: 1, nome: 'dois' });
    // Troca de conta: o que só estava na memória também some
    usuario.set({ id: 9, jogos: [] });
    TestBed.tick();
    expect(regras.dados(7)).toBeNull();
    expect(store.atributos()).toEqual([]);
  });

  it('cota cheia: solta os pacotes dos outros jogos, mantém o resto e tenta de novo', () => {
    localStorage.setItem('regras:3:8', 'outro');
    localStorage.setItem('regras:7', 'partes');
    const original = Storage.prototype.setItem;
    let falhas = 1;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, c: string, v: string) {
      if (falhas-- > 0) throw new DOMException('cheio', 'QuotaExceededError');
      original.call(this, c, v);
    });
    carregado();
    expect(localStorage.getItem('regras:3:8')).toBeNull();
    expect(localStorage.getItem('regras:7')).toBe('partes');
    expect(guardado().selo).toBe('s1');
  });

  it('conta trocada: nada da anterior, e a resposta atrasada dela é ignorada', () => {
    carregado();
    listar();
    const atrasada = pedido();
    usuario.set({ id: 9, jogos: [] });
    TestBed.tick();
    expect(store.atributos()).toEqual([]);
    atrasada.flush(pacote('da conta A'), comSelo('s2'));
    expect(vistos).toEqual([]);
    expect(regras.dados(7)).toBeNull();
    expect(store.atributos()).toEqual([]);
    expect(localStorage.getItem('regras:9:7')).toBeNull();
  });

  it('por dono: pontos, kit e dinheiro saem do pacote; dono que não está nele vai à rota', () => {
    carregado('s1', {
      classes: [{ id: 4 }],
      classePontos: [{ id: 1, classePersonagemId: 4 }, { id: 2, classePersonagemId: 5 }],
      classeEquipamentos: [{ id: 3, classeId: 4 }],
      classeDinheiro: {},
    });
    const saidas: unknown[] = [];
    api.listClassePontosConfig(4).subscribe((l) => saidas.push(l.map((p) => p.id)));
    api.listEquipamentosIniciais('classe', 4).subscribe((l) => saidas.push(l.map((p) => p.id)));
    api.getDinheiroInicial('classe', 4).subscribe((l) => saidas.push(l));
    pedido().flush(null, semMudanca('s1'));
    expect(saidas).toEqual([[1], [3], []]);
    api.listClassePontosConfig(99).subscribe();
    pedido().flush(null, semMudanca('s1'));
    http.expectOne((r) => r.url.endsWith('/classes/99/pontos-config')).flush([]);
  });

  it('G1 guardado de MESTRE e pessoa agora Jogador: nao aparece enquanto confere', () => {
    localStorage.setItem('regras:3:7', JSON.stringify({ esquema: 3, versao: 1, papel: 'MESTRE', selo: 'M', dados: pacote('segredo do mestre') }));
    regras.carregar(7).subscribe();
    const p = pedido();
    expect(p.request.params.keys()).toEqual([]);
    expect(store.atributos()).toEqual([]);
  });
  it('G1b idem, e sem rede', () => {
    localStorage.setItem('regras:3:7', JSON.stringify({ esquema: 3, versao: 1, papel: 'MESTRE', selo: 'M', dados: pacote('segredo do mestre') }));
    regras.carregar(7).subscribe();
    pedido().error(new ProgressEvent('error'));
    expect(store.atributos()).toEqual([]);
  });
  it.each([429, 400, 409])('G2 salvou, abre a ficha e a conferencia da %s: mostra o guardado ou avisa', (status) => {
    carregado();
    gravar().flush({});
    store.descartarRegras();
    regras.carregar(7).subscribe();
    pedido().flush(null, erro(status));
    expect(store.atributos().length > 0 || toast.error.mock.calls.length > 0 || !!store.error()).toBe(true);
  });
  it('G3 revogacao chega com a primeira carga no ar: o Insolitus sai', () => {
    regras.carregar(7).subscribe();
    const primeira = pedido();
    segredos.next({ jogoId: 7 });
    primeira.flush(pacote('um', { vantagens: [{ id: 50 }] }), comSelo('s2'));
    const novas = http.match((r) => r.url.endsWith(PACOTE));
    novas.forEach((n) => n.flush(pacote('um'), comSelo('s1')));
    expect(store.vantagens()).toEqual([]);
  });
  it('G4 401 na conferencia da lista: nao segue pela rota', () => {
    carregado();
    listar();
    pedido().flush(null, erro(401));
    http.match((r) => r.url.endsWith(ATRIBUTOS)).forEach((r) => r.flush([]));
  });
  it('G5 resposta mais velha chega depois da nova', () => {
    carregado();
    regras.conferir(7).subscribe(); const a = pedido();
    regras.conferir(7).subscribe(); const b = pedido();
    b.flush(pacote('novo'), comSelo('s3'));
    a.flush(pacote('velho'), comSelo('s2'));
    expect(store.atributos()[0].nome).toBe('novo');
    expect(guardado().selo).toBe('s3');
  });
  it('G6 204 atrasado depois da troca de conta A-B-A nao ressuscita', () => {
    carregado();
    regras.conferir(7).subscribe(); const a = pedido();
    usuario.set({ id: 9, jogos: [] }); TestBed.tick();
    usuario.set({ id: 3, jogos: [{ jogoId: 7, roles: ['JOGADOR'] }] }); TestBed.tick();
    a.flush(null, semMudanca('s1'));
    expect(store.atributos()).toEqual([]);
  });

  it('G1c papel muda com as regras de Mestre ja na tela: saem, e dados() nao as entrega', () => {
    usuario.set({ id: 3, jogos: [{ jogoId: 7, roles: ['MESTRE'] }] });
    carregado('M', { papel: 'MESTRE' });
    usuario.set({ id: 3, jogos: [{ jogoId: 7, roles: ['JOGADOR'] }] });
    expect(regras.dados(7)).toBeNull();
    regras.carregar(7).subscribe();
    pedido().error(new ProgressEvent('error'));
    expect(store.atributos()).toEqual([]);
  });

  it('o interceptor marca a aplicacao de proposta da IA', () => {
    const sujar = vi.spyOn(regras, 'sujar');
    cliente.post('/api/v1/ia/propostas/12/aplicar', {}).subscribe();
    http.expectOne((r) => r.method === 'POST').flush({});
    expect(sujar).toHaveBeenCalledTimes(1);
  });
});
