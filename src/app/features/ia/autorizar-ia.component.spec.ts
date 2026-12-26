/** Quem pede é desconhecido: a tela mostra o que o servidor confirmou e só segue com uma escolha da pessoa. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PedidoAutorizacaoIa } from '@core/models/ia.model';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { AutorizarIaComponent } from './autorizar-ia.component';

const pedido: PedidoAutorizacaoIa = {
  nome: 'Claude', retorno: 'https://ia.example/volta?x=1', local: false,
  escopos: ['jogo:ler', 'jogo:propor', 'offline_access'],
  jogos: [{ id: 1, nome: 'Campanha' }, { id: 2, nome: 'Outra mesa' }],
};
const umJogo = { ...pedido, jogos: [pedido.jogos[0]] };
const DA_URL = { client_id: 'cliente-1', state: 'estado-1', scope: 'jogo:ler admin', redirect_uri: 'https://mal.example/x' };

interface Envio { acao: string; metodo: string; campos: [string, string][] }

describe('Autorizar uma IA', () => {
  let envios: Envio[];

  beforeAll(() => {
    registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
    registrarOutputs(EmptyStateComponent, ['action']);
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => {
    envios = [];
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      envios.push({
        acao: new URL(this.action).pathname, metodo: this.method,
        campos: [...this.querySelectorAll('input')].map((i) => [i.name, i.value]),
      });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  async function montar(url: Record<string, string> = DA_URL) {
    const tela = await render(AutorizarIaComponent, {
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]), MessageService,
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(url) } } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const estabilizar = async () => {
      tela.fixture.detectChanges();
      await tela.fixture.whenStable();
      tela.fixture.detectChanges();
    };
    return { ...tela, http, estabilizar };
  }

  const doEstado = (http: HttpTestingController) => http.expectOne((r) => r.url.endsWith('/ia/estado'));
  const daConsulta = (http: HttpTestingController) =>
    http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/ia/autorizacoes'));
  const daEscolha = (http: HttpTestingController) =>
    http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/ia/autorizacoes'));

  async function abrir(resposta: PedidoAutorizacaoIa = pedido) {
    const tela = await montar();
    doEstado(tela.http).flush({ ligada: true, enderecoMcp: 'https://exemplo.test/mcp' });
    const consulta = daConsulta(tela.http);
    consulta.flush(resposta);
    await tela.estabilizar();
    return { ...tela, consulta };
  }

  const autorizar = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Autorizar' });
  const semAutorizar = () => expect(screen.queryByRole('button', { name: 'Autorizar' })).toBeNull();

  it('dado dois jogos, quando nenhum foi escolhido, então Autorizar está desligado', async () => {
    const { http, estabilizar } = await abrir();
    expect(autorizar().disabled).toBe(true);
    expect(screen.getByText('Escolha o jogo para autorizar.')).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox'));
    await estabilizar();
    fireEvent.click(await screen.findByRole('option', { name: 'Outra mesa' }));
    await estabilizar();
    expect(autorizar().disabled).toBe(false);

    fireEvent.click(autorizar());
    expect(daEscolha(http).request.body).toEqual({ state: 'estado-1', jogoId: 2, nivel: 'LEITURA' });
  });

  it('o nome com HTML vira texto', async () => {
    const nome = '<img src=x onerror=alert(1)><b>IA</b>';
    await abrir({ ...pedido, nome });
    const titulo = screen.getByRole('heading', { level: 1 });
    expect(titulo.textContent).toContain(`${nome} quer acessar um jogo seu`);
    expect(titulo.querySelector('img, b')).toBeNull();
  });

  it('o retorno, o nome e os escopos vêm do servidor, não do endereço; só o domínio aparece', async () => {
    const { consulta, container } = await abrir();
    expect(consulta.request.params.get('client_id')).toBe('cliente-1');
    expect(consulta.request.params.get('state')).toBe('estado-1');
    expect(screen.getByText('ia.example')).toBeTruthy();
    expect(container.textContent).not.toMatch(/mal\.example|volta\?x/);
  });

  it('o domínio não se confunde com o que vem antes do @', async () => {
    await abrir({ ...pedido, retorno: 'https://claude.ai@mal.example/volta' });
    expect(screen.getByText('mal.example')).toBeTruthy();
  });

  it('retorno local avisa que é um programa neste computador', async () => {
    await abrir({ ...pedido, retorno: 'http://localhost:51234/volta', local: true });
    expect(screen.getByText(/É um programa neste computador\. Só continue se foi você que começou\./)).toBeTruthy();
  });

  it('toque duplo envia uma vez; depois do 204, o formulário leva um scope por escopo pedido', async () => {
    const { http, estabilizar } = await abrir(umJogo);
    fireEvent.click(screen.getByLabelText(/Lê e propõe/));
    await estabilizar();
    fireEvent.click(autorizar());
    fireEvent.click(autorizar());
    const escolha = daEscolha(http);
    expect(escolha.request.body).toEqual({ state: 'estado-1', jogoId: 1, nivel: 'PROPOR' });
    expect(envios).toEqual([]);

    escolha.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar();
    expect(envios).toEqual([{
      acao: '/oauth2/authorize', metodo: 'post',
      campos: [['client_id', 'cliente-1'], ['state', 'estado-1'],
        ['scope', 'jogo:ler'], ['scope', 'jogo:propor'], ['scope', 'offline_access']],
    }]);

    fireEvent.click(screen.getByRole('button', { name: 'Autorizar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    http.expectNone((r) => r.method === 'POST');
    expect(envios).toHaveLength(1);
  });

  it('Cancelar manda o mesmo formulário sem scope, sem gravar escolha', async () => {
    const { http } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    http.expectNone((r) => r.method === 'POST');
    expect(envios).toEqual([{
      acao: '/oauth2/authorize', metodo: 'post', campos: [['client_id', 'cliente-1'], ['state', 'estado-1']],
    }]);
  });

  it('só oferece propor se a IA pediu', async () => {
    await abrir({ ...umJogo, escopos: ['jogo:ler'] });
    expect(screen.queryByLabelText(/Lê e propõe/)).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('Só lê')).toBeTruthy();
  });

  it.each([
    [400, 'Esta IA pediu só para ler. Escolha “Só lê”.'],
    [403, 'Você não é mais Mestre deste jogo. Escolha outro.'],
    [500, 'Não deu para autorizar agora. Tente de novo.'],
  ])('recusa %s: mensagem própria, nada é enviado e dá para tentar de novo', async (status, texto) => {
    const { http, estabilizar } = await abrir(umJogo);
    fireEvent.click(autorizar());
    daEscolha(http).flush({ message: 'do servidor' }, { status, statusText: 'Erro' });
    await estabilizar();
    expect(screen.getByRole('alert').textContent).toContain(texto);
    expect(envios).toEqual([]);
    expect(autorizar().disabled).toBe(false);
  });

  it('409 com dez conexões: diz o motivo e leva às conexões em outra aba, sem perder o pedido', async () => {
    const { http, estabilizar } = await abrir(umJogo);
    fireEvent.click(autorizar());
    daEscolha(http).flush({ message: 'Você já tem 10 IAs conectadas.' }, { status: 409, statusText: 'Conflict' });
    doEstado(http).flush({ ligada: true, enderecoMcp: '' });
    await estabilizar();
    expect(screen.getByRole('alert').textContent).toContain('Você já tem 10 IAs conectadas.');
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: /Abrir IAs conectadas/ });
    expect(link.target).toBe('_blank');
    expect(envios).toEqual([]);
  });

  it('409 porque desligaram agora: a tela passa a dizer isso, sem Autorizar', async () => {
    const { http, estabilizar } = await abrir(umJogo);
    fireEvent.click(autorizar());
    daEscolha(http).flush(null, { status: 409, statusText: 'Conflict' });
    doEstado(http).flush({ ligada: false, enderecoMcp: '' });
    await estabilizar();
    expect(screen.getByText('As conexões de IA estão desligadas')).toBeTruthy();
    semAutorizar();
  });

  it('desligado: nem consulta o pedido', async () => {
    const { http, estabilizar } = await montar();
    doEstado(http).flush({ ligada: false, enderecoMcp: '' });
    await estabilizar();
    http.expectNone((r) => r.url.endsWith('/ia/autorizacoes'));
    expect(screen.getByText('As conexões de IA estão desligadas')).toBeTruthy();
    semAutorizar();
  });

  it('pedido vencido ou de outra pessoa, ao abrir e ao autorizar', async () => {
    const { http, estabilizar } = await montar();
    doEstado(http).flush({ ligada: true, enderecoMcp: '' });
    daConsulta(http).flush(null, { status: 404, statusText: 'Not Found' });
    await estabilizar();
    expect(screen.getByText('Este pedido não vale mais')).toBeTruthy();
    semAutorizar();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    const outra = await abrir(umJogo);
    fireEvent.click(autorizar());
    daEscolha(outra.http).flush(null, { status: 404, statusText: 'Not Found' });
    await outra.estabilizar();
    expect(screen.getByText('Este pedido não vale mais')).toBeTruthy();
    semAutorizar();
  });

  it.each([{}, { client_id: 'c' }, { state: 's' }])('endereço incompleto (%o): não chama o servidor', async (url) => {
    const { http, estabilizar } = await montar(url as Record<string, string>);
    await estabilizar();
    http.expectNone(() => true);
    expect(screen.getByText('Este pedido não vale mais')).toBeTruthy();
  });

  it('sem jogo como Mestre: explica, não oferece Autorizar e deixa devolver a recusa', async () => {
    await abrir({ ...pedido, jogos: [] });
    expect(screen.getByText('Você não é Mestre de nenhum jogo')).toBeTruthy();
    semAutorizar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar e voltar' }));
    expect(envios[0].campos.map(([nome]) => nome)).toEqual(['client_id', 'state']);
  });

  it('falha de rede ao abrir: Tentar novamente refaz a consulta', async () => {
    const { http, estabilizar } = await montar();
    doEstado(http).error(new ProgressEvent('error'));
    await estabilizar();
    semAutorizar();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    doEstado(http).flush({ ligada: true, enderecoMcp: '' });
    daConsulta(http).flush(pedido);
    await estabilizar();
    expect(autorizar()).toBeTruthy();
  });
});
