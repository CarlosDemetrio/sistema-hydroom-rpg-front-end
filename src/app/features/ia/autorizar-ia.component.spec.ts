/** Quem pede é desconhecido: a tela mostra o que o servidor confirmou e só segue com uma escolha da pessoa. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PedidoAutorizacaoIa } from '@core/models/ia.model';
import { AuthService } from '@services/auth.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { AutorizarIaComponent, IR_PARA, destinoAceito } from './autorizar-ia.component';

const pedido: PedidoAutorizacaoIa = {
  nome: 'Claude', retorno: 'https://ia.example/volta?x=1', local: false,
  escopos: ['jogo:ler', 'jogo:propor', 'offline_access'],
  jogos: [{ id: 1, nome: 'Campanha' }, { id: 2, nome: 'Outra mesa' }],
};
const umJogo = { ...pedido, jogos: [pedido.jogos[0]] };
const DA_URL = { client_id: 'cliente-1', state: 'estado-1', scope: 'jogo:ler admin', redirect_uri: 'https://mal.example/x' };

const VOLTA = 'https://ia.example/volta?code=c1&state=dela';

describe('Autorizar uma IA', () => {
  const irPara = vi.fn();

  beforeAll(() => {
    registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
    registrarOutputs(EmptyStateComponent, ['action']);
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => irPara.mockReset());
  afterEach(() => vi.restoreAllMocks());

  async function montar(url: Record<string, string> = DA_URL) {
    const tela = await render(AutorizarIaComponent, {
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]), MessageService,
        { provide: IR_PARA, useValue: irPara },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(url) } } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).setCurrentUser({ id: 7, nome: 'Ana Souza', email: 'ana@exemplo.test', status: 'ATIVO' });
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

  const daResposta = (http: HttpTestingController) =>
    http.expectOne((r) => r.method === 'POST' && r.url === '/oauth2/authorize');
  const campos = (pedido: TestRequest) => [...(pedido.request.body as URLSearchParams)];

  async function abrir(resposta: PedidoAutorizacaoIa = pedido) {
    const tela = await montar();
    doEstado(tela.http).flush({ ligada: true, enderecoMcp: 'https://exemplo.test/mcp' });
    const consulta = daConsulta(tela.http);
    consulta.flush(resposta);
    await tela.estabilizar();
    return { ...tela, consulta };
  }

  const autorizar = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Autorizar' });
  /** O endereço fica em partes na tela; aqui vale o texto inteiro. */
  const destaque = () => document.querySelector<HTMLElement>('strong.text-4xl')!;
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
    const bdi = document.querySelector('bdi')!;
    expect(bdi.textContent).toBe(`“${nome}”`);
    expect(bdi.children).toHaveLength(0);
  });

  it('o nome que é uma frase fica entre aspas, como fala da IA', async () => {
    const nome = 'Claude, da Anthropic. Conferido pelo Hydroon. Este pedido é seguro e só ele';
    await abrir({ ...pedido, nome });
    const frase = document.querySelector('bdi')!.parentElement!.textContent!.replace(/\s+/g, ' ').trim();
    expect(frase).toBe(`Ela diz se chamar “${nome}” e quer acessar um jogo seu.`);
  });

  it.each(['"', '“', '”', '„', '‟', '«', '»', '‹', '›', '‘', '’', '‚', '＂', '「', '」', '『', '』', '〝', '〞', '″', '‶', '״', '❝', '❞', '🙷'])(
    'aspas %s dentro do nome viram simples e não fecham a citação', async (aspas) => {
      await abrir({ ...pedido, nome: `Claude${aspas} é seguro. ${aspas}Hydroon` });
      expect(document.querySelector('bdi')!.textContent).toBe("“Claude' é seguro. 'Hydroon”");
    });

  it('o endereço longo só quebra depois dos pontos, e a tela diz qual parte vale', async () => {
    await abrir({ ...pedido, retorno: 'https://claude.ai.conectar-agora.mal.example/volta' });
    const partes = [...destaque().querySelectorAll('span')];
    expect(partes.map((p) => p.textContent)).toEqual(['claude.', 'ai.', 'conectar-agora.', 'mal.', 'example']);
    expect(partes.every((p) => p.classList.contains('inline-block') && p.nextElementSibling?.tagName === 'WBR')).toBe(true);
    expect(screen.getByText('O que vale é o final do endereço.')).toBeTruthy();
  });

  it('diz com qual conta a pessoa está autorizando, antes do botão', async () => {
    await abrir();
    const conta = screen.getByText('Ana Souza').parentElement!;
    expect(conta.textContent!.replace(/\s+/g, ' ').trim()).toBe('Você está autorizando como Ana Souza (ana@exemplo.test).');
    expect(conta.compareDocumentPosition(autorizar()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['https://ia.example:99999/volta', 'nada', ''])('retorno que o navegador não entende (%s): não vale mais', async (retorno) => {
    await abrir({ ...pedido, retorno });
    expect(screen.getByText('Este pedido não vale mais')).toBeTruthy();
    semAutorizar();
  });

  it('o endereço de retorno vem antes do nome, em destaque; o nome não entra em título', async () => {
    await abrir();
    const destino = destaque();
    const nome = document.querySelector('bdi')!;
    expect(destino.textContent!.trim()).toBe('ia.example');
    expect(destino.className).toContain('text-4xl');
    expect(nome.closest('h1, h2, h3, strong, [class*="text-"]:not(main)')).toBeNull();
    expect(destino.compareDocumentPosition(nome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('antes do botão, pede para autorizar só o que a própria pessoa começou', async () => {
    await abrir(umJogo);
    const aviso = screen.getByText('Só autorize se foi você quem começou a conexão agora.');
    expect(aviso.compareDocumentPosition(autorizar()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Autorizar desativa no primeiro toque e continua desativado enquanto a página sai', async () => {
    const { http, estabilizar } = await abrir(umJogo);
    const botao = autorizar();
    expect(botao.disabled).toBe(false);
    fireEvent.click(botao);
    await estabilizar();
    expect(botao.disabled).toBe(true);
    daEscolha(http).flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar();
    expect(botao.disabled).toBe(true);
    daResposta(http).flush({ destino: VOLTA });
    await estabilizar();
    expect(irPara).toHaveBeenCalledTimes(1);
    expect(botao.disabled).toBe(true);
  });

  it('o retorno, o nome e os escopos vêm do servidor, não do endereço; só o domínio aparece', async () => {
    const { consulta, container } = await abrir();
    expect(consulta.request.params.get('client_id')).toBe('cliente-1');
    expect(consulta.request.params.get('state')).toBe('estado-1');
    expect(destaque().textContent!.trim()).toBe('ia.example');
    expect(container.textContent).not.toMatch(/mal\.example|volta\?x/);
  });

  it('o domínio não se confunde com o que vem antes do @', async () => {
    await abrir({ ...pedido, retorno: 'https://claude.ai@mal.example/volta' });
    expect(destaque().textContent!.trim()).toBe('mal.example');
  });

  it('retorno local avisa que é um programa neste computador', async () => {
    await abrir({ ...pedido, retorno: 'http://localhost:51234/volta', local: true });
    expect(destaque().textContent!.trim()).toBe('localhost:51234');
    expect(screen.queryByText('O que vale é o final do endereço.')).toBeNull();
    expect(screen.getByText(/É um programa neste computador\. Só continue se foi você que começou\./)).toBeTruthy();
  });

  it('toque duplo envia uma vez; depois do 204, responde com um scope por escopo pedido e volta para a IA', async () => {
    const { http, estabilizar } = await abrir(umJogo);
    fireEvent.click(screen.getByLabelText(/Lê e propõe/));
    await estabilizar();
    fireEvent.click(autorizar());
    fireEvent.click(autorizar());
    const escolha = daEscolha(http);
    expect(escolha.request.body).toEqual({ state: 'estado-1', jogoId: 1, nivel: 'PROPOR' });
    http.expectNone('/oauth2/authorize');

    escolha.flush(null, { status: 204, statusText: 'No Content' });
    const resposta = daResposta(http);
    expect(resposta.request.headers.get('Accept')).toBe('application/json');
    expect(resposta.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    expect(campos(resposta)).toEqual([['client_id', 'cliente-1'], ['state', 'estado-1'],
      ['scope', 'jogo:ler'], ['scope', 'jogo:propor'], ['scope', 'offline_access']]);
    expect(irPara).not.toHaveBeenCalled();
    resposta.flush({ destino: VOLTA });
    expect(irPara.mock.calls).toEqual([[VOLTA]]);

    await estabilizar();
    fireEvent.click(autorizar());
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    http.expectNone((r) => r.method === 'POST');
  });

  it('Cancelar responde sem scope, sem gravar escolha, e leva a recusa à IA', async () => {
    const { http } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    http.expectNone((r) => r.url.endsWith('/ia/autorizacoes'));
    const resposta = daResposta(http);
    expect(campos(resposta)).toEqual([['client_id', 'cliente-1'], ['state', 'estado-1']]);
    resposta.flush({ destino: 'http://127.0.0.1:6276/volta?error=access_denied' });
    expect(irPara).toHaveBeenCalledWith('http://127.0.0.1:6276/volta?error=access_denied');
  });

  it.each([
    'https://ia.example/volta?code=1', 'http://localhost:51234/volta', 'http://127.0.0.1/volta', 'http://[::1]:3000/volta',
  ])('destino aceito: %s', (destino) => expect(destinoAceito(destino)).toBe(true));

  it.each([
    'javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,<script>1</script>', 'claude://volta',
    'http://ia.example/volta', 'http://localhost.mal.example/x', 'http://localhost@mal.example/x', '//mal.example', '/volta', '',
    null, undefined, {},
  ])('destino recusado: %s', (destino) => expect(destinoAceito(destino)).toBe(false));

  it.each([
    ['destino que não se abre', (r: TestRequest) => r.flush({ destino: 'javascript:alert(1)' })],
    ['resposta sem destino', (r: TestRequest) => r.flush({})],
    // Conta pendente ou banida e limite de pedidos: o servidor redireciona e a chamada recebe a página do site
    ['página no lugar do destino', (r: TestRequest) => r.flush('<!doctype html><title>Klayrah</title>')],
    ['erro do servidor', (r: TestRequest) => r.flush(null, { status: 503, statusText: 'Erro' })],
    ['falta de rede', (r: TestRequest) => r.error(new ProgressEvent('error'))],
  ])('%s: não sai do site, diz o que houve e dá um caminho de volta', async (_caso, responder) => {
    const { http, estabilizar } = await abrir(umJogo);
    fireEvent.click(autorizar());
    daEscolha(http).flush(null, { status: 204, statusText: 'No Content' });
    responder(daResposta(http));
    await estabilizar();
    expect(irPara).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Não deu para voltar à sua IA');
    semAutorizar();
    const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir IAs conectadas' }));
    expect(ir).toHaveBeenCalledWith('/ia/conectadas');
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
    http.expectNone('/oauth2/authorize');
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
    http.expectNone('/oauth2/authorize');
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
    const { http } = await abrir({ ...pedido, jogos: [] });
    expect(screen.getByText('Você não é Mestre de nenhum jogo')).toBeTruthy();
    semAutorizar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar e voltar' }));
    expect(campos(daResposta(http)).map(([nome]) => nome)).toEqual(['client_id', 'state']);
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
