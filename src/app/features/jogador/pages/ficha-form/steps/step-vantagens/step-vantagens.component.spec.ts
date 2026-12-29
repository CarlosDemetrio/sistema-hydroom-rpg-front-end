import { HttpContext } from '@angular/common/http';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { StepVantagensComponent } from './step-vantagens.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarProgressao } from '@shared/components/progressao/progressao.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { VantagemConfig, VantagemPreRequisito } from '@core/models/vantagem-config.model';
import { FichaVantagemResponse, VantagemDisponivel } from '@core/models/ficha.model';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarProgressao();

const config = (id: number, nome: string, extra: Partial<VantagemConfig> = {}): VantagemConfig => ({
  id,
  jogoId: 10,
  nome,
  sigla: null,
  descricao: null,
  categoriaVantagemId: 1,
  categoriaNome: 'Combate',
  nivelMaximo: 3,
  formulaCusto: 'nivel_vantagem * 2',
  descricaoEfeito: `Efeito de ${nome}`,
  ordemExibicao: id,
  tipoVantagem: 'VANTAGEM',
  preRequisitos: [],
  efeitos: [],
  dataCriacao: '',
  dataUltimaAtualizacao: '',
  ...extra,
});

const disponivel = (id: number, extra: Partial<VantagemDisponivel> = {}): VantagemDisponivel => ({
  vantagemConfigId: id,
  nivelAtual: 0,
  nivelMaximo: 3,
  custoProximoNivel: 4,
  podeComprar: true,
  motivos: [],
  exclusivaDe: { racas: [], classes: [] },
  foraDoPerfil: false,
  irregular: false,
  ...extra,
});

const comprada = (id: number, nome: string, extra: Record<string, unknown> = {}): FichaVantagemResponse => ({
  id: 100 + id,
  vantagemConfigId: id,
  nomeVantagem: nome,
  nivelAtual: 1,
  nivelMaximo: 3,
  custoPago: 2,
  ...extra,
});

interface Cenario {
  configs?: VantagemConfig[];
  disponiveis?: VantagemDisponivel[];
  compradas?: FichaVantagemResponse[];
  saldo?: number;
  mestre?: boolean;
  carga?: () => Observable<VantagemDisponivel[]>;
  compra?: () => Observable<FichaVantagemResponse>;
  npc?: boolean;
  semLimite?: boolean;
  status?: string;
  /** Saldo que o próprio passo lê; o padrão é o mesmo que o pai passou */
  saldoDoResumo?: number;
  /** As categorias nascem fechadas; os testes do que está dentro abrem todas antes */
  fechado?: boolean;
  celular?: boolean;
  /** Ids que a raça e a classe da ficha dão; 'erro' falha a leitura */
  daRaca?: number[] | 'erro';
  daClasse?: number[] | 'erro';
}

const predefinidas = (ids: number[] | 'erro' = []) =>
  vi.fn(() => (ids === 'erro' ? throwError(() => new Error('falhou')) : of(ids.map((vantagemConfigId) => ({ vantagemConfigId })))));
const RACA_E_CLASSE = { racaId: 3, racaNome: 'Atlas', classeId: 4, classeNome: 'Guerreiro' };

async function montar(cenario: Cenario = {}) {
  const configs = cenario.configs ?? [config(1, 'Combate Ofensivo'), config(2, 'Ataque Poderoso')];
  const disponiveis = cenario.disponiveis ?? [
    disponivel(1),
    disponivel(2, { custoProximoNivel: 8, podeComprar: false, motivos: ['Faltam 2 pontos', 'Requer Força 5 (você tem 3)'] }),
  ];
  const fichasApi = {
    listVantagens: vi.fn(() => of(cenario.compradas ?? [])),
    listarVantagensDisponiveis: vi.fn(cenario.carga ?? (() => of(disponiveis))),
    comprarVantagem: vi.fn(cenario.compra ?? (() => of(comprada(1, 'Combate Ofensivo')))),
    aumentarNivelVantagem: vi.fn(() => of(comprada(1, 'Combate Ofensivo', { nivelAtual: 2 }))),
    getFicha: vi.fn(() => of({ ...RACA_E_CLASSE, isNpc: cenario.npc ?? false, semLimiteDePontos: cenario.semLimite ?? null, status: cenario.status ?? 'RASCUNHO' })),
    baixarNivelVantagem: vi.fn(() => of(comprada(1, 'Combate Ofensivo'))),
    revogarVantagem: vi.fn(() => of(undefined)),
    getFichaResumo: vi.fn(() => of({ pontosVantagemDisponiveis: 2 })),
  };
  // A primeira leitura é a da carga; as seguintes, depois da compra
  fichasApi.getFichaResumo.mockReturnValueOnce(
    of({ pontosVantagemDisponiveis: cenario.saldoDoResumo ?? cenario.saldo ?? 6 }),
  );
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const doadores = {
    listRacaVantagensPreDefinidas: predefinidas(cenario.daRaca),
    listClasseVantagensPreDefinidas: predefinidas(cenario.daClasse),
  };

  const resultado = await render(StepVantagensComponent, {
    detectChangesOnRender: false,
    providers: [
      provideRouter([]),
      {
        provide: ConfigApiService,
        useValue: {
          ...doadores,
          listVantagens: vi.fn(() => of(configs)),
          listBonus: vi.fn(() => of([{ nome: 'Bônus Base de Ataque', sigla: 'B.B.A' }])),
          listAtributos: vi.fn(() => of([{ nome: 'Força', abreviacao: 'FOR' }])),
        },
      },
      { provide: FichasApiService, useValue: fichasApi },
      { provide: AuthService, useValue: { isMestre: () => cenario.mestre ?? false } },
      { provide: TelaCelular, useValue: { celular: () => cenario.celular ?? false, deitado: () => false } },
      { provide: ToastService, useValue: toast },
      { provide: MessageService, useValue: { add: vi.fn(), clear: vi.fn() } },
    ],
  });

  const { fixture } = resultado;
  const comp = fixture.componentInstance;
  const emitido = vi.fn();
  comp.pontosAtualizados.subscribe(emitido);
  setInput(comp, 'fichaId', 42);
  setInput(comp, 'jogoId', 10);
  setInput(comp, 'pontosDisponiveis', cenario.saldo ?? 6);

  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    // A animação do p-accordion não termina no jsdom e deixaria o conteúdo "invisível".
    // Aberto ou fechado é conferido pelo aria-expanded do cabeçalho.
    for (const m of fixture.nativeElement.querySelectorAll('p-motion')) m.style.visibility = 'visible';
  };
  await atualizar();

  const confirmacoes: Confirmation[] = [];
  const confirmacao = fixture.debugElement.injector.get(ConfirmationService);
  vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => {
    confirmacoes.push(c);
    return confirmacao;
  });

  const abrirTudo = async () => {
    if (cenario.fechado) return;
    for (const h of fixture.nativeElement.querySelectorAll('p-accordion-header[aria-expanded="false"]')) {
      fireEvent.click(h);
      await atualizar();
    }
  };
  await abrirTudo();

  const texto = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  const clicar = async (nome: string | RegExp) => {
    const botao = screen.getByRole('button', { name: nome });
    fireEvent.click(botao);
    await atualizar();
    // Cada aba tem os seus grupos
    if (botao.closest('p-selectbutton')) await abrirTudo();
  };
  const aceitar = async () => {
    confirmacoes.at(-1)?.accept?.();
    await atualizar();
  };

  return { ...resultado, comp, fichasApi, toast, emitido, confirmacoes, texto, clicar, aceitar, atualizar, doadores };
}

const aba = /Ainda não/;

describe('StepVantagensComponent', () => {
  it('quem não pode comprar aparece só em "Ainda não", com os motivos escritos', async () => {
    const t = await montar();

    expect(t.texto()).toContain('Combate Ofensivo');
    expect(t.texto()).not.toContain('Ataque Poderoso');

    await t.clicar(aba);

    expect(t.texto()).toContain('Ataque Poderoso');
    expect(t.texto()).toContain('Faltam 2 pontos');
    expect(t.texto()).toContain('Requer Força 5 (você tem 3)');
    expect(t.texto()).not.toContain('Combate Ofensivo');
    expect(screen.queryByRole('button', { name: 'Comprar Ataque Poderoso' })).toBeNull();
  });

  it('a ajuda do custo acompanha o modo do jogo', async () => {
    localStorage.clear();
    localStorage.setItem('regras:10', JSON.stringify({ desligadas: [], afetaVida: true, porNivel: true }));
    const t = await montar();
    expect(t.comp['chaveDoCusto']()).toBe('vantagens.custoPorNivel');
    localStorage.clear();
  });

  it('mostra o custo calculado pelo servidor, nunca a fórmula', async () => {
    const t = await montar();

    expect(t.texto()).toContain('4 pts');
    expect(t.texto()).not.toContain('nivel_vantagem');
  });

  it('as abas mostram quantas há em cada uma e o saldo diz o total', async () => {
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo'), config(2, 'Ataque Poderoso'), config(3, 'Ambidestria')],
      compradas: [comprada(3, 'Ambidestria')],
    });

    expect(t.texto()).toMatch(/Disponíveis ?1/);
    expect(t.texto()).toMatch(/Ainda não ?1/);
    expect(t.texto()).toMatch(/Minhas ?1/);
    expect(t.texto()).toContain('Gastos 2 de 8 · Sobram 6');
  });

  it('comprar pede confirmação com custo e saldo; recusar não chama a API', async () => {
    const t = await montar({ status: 'ATIVA' });

    await t.clicar('Comprar Combate Ofensivo');

    expect(t.confirmacoes[0].message).toBe(
      'Comprar Combate Ofensivo por 4 pontos? Restam 2 depois. Só o Mestre pode desfazer.',
    );
    expect(t.confirmacoes[0].rejectLabel).toBe('Agora não');
    t.confirmacoes[0].reject?.();
    expect(t.fichasApi.comprarVantagem).not.toHaveBeenCalled();
  });

  it('confirmada a compra, chama a API, recarrega a lista e emite o saldo do servidor', async () => {
    const t = await montar({ status: 'ATIVA' });

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.fichasApi.comprarVantagem).toHaveBeenCalledWith(42, { vantagemConfigId: 1 });
    expect(t.fichasApi.listarVantagensDisponiveis).toHaveBeenCalledTimes(2);
    expect(t.emitido).toHaveBeenCalledWith(2);
    expect(t.toast.success).toHaveBeenCalledTimes(1);
  });

  it('desconta o saldo no toque e trava a compra até a resposta', async () => {
    const resposta = new Subject<FichaVantagemResponse>();
    const t = await montar({ status: 'ATIVA', compra: () => resposta });

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.texto()).toContain('Gastos 4 de 6 · Sobram 2');
    expect(screen.getByRole('button', { name: 'Comprar Combate Ofensivo' })).toHaveProperty('disabled', true);
  });

  it('na recusa o saldo volta, o item continua e o componente não repete o toast', async () => {
    const t = await montar({ status: 'ATIVA', compra: () => throwError(() => ({ status: 422, error: { message: 'Pontos insuficientes' } })) });
    t.fichasApi.getFichaResumo.mockReturnValue(of({ pontosVantagemDisponiveis: 6 }));

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    // o único toast do erro é o do interceptor HTTP
    expect(t.toast.error).not.toHaveBeenCalled();
    expect(t.texto()).toContain('Combate Ofensivo');
    expect(t.texto()).toContain('Gastos 0 de 6 · Sobram 6');
    expect(screen.getByRole('button', { name: 'Comprar Combate Ofensivo' })).toHaveProperty('disabled', false);
  });

  it('em "Minhas" mostra nível, origem e sobe de nível com confirmação', async () => {
    const t = await montar({
      status: 'ATIVA',
      compradas: [comprada(1, 'Combate Ofensivo', { origem: 'JOGADOR' }), comprada(2, 'Ataque Poderoso', { origem: 'SISTEMA' })],
      disponiveis: [disponivel(1, { nivelAtual: 1, custoProximoNivel: 2 }), disponivel(2, { nivelAtual: 1, podeComprar: false, custoProximoNivel: 8, motivos: ['Faltam 2 pontos'] })],
    });

    await t.clicar(/Minhas/);

    expect(t.texto()).toContain('Nível 1 de 3');
    expect(t.texto()).toContain('comprada');
    expect(t.texto()).toContain('da classe ou raça');
    expect(t.texto()).toContain('Faltam 2 pontos');

    await t.clicar('Subir Combate Ofensivo de nível');
    expect(t.confirmacoes[0].message).toContain('para o nível 2 por 2 pontos');
    await t.aceitar();

    expect(t.fichasApi.aumentarNivelVantagem).toHaveBeenCalledWith(42, 101);
  });

  it('vantagem irregular avisa o que fazer', async () => {
    const t = await montar({
      compradas: [comprada(1, 'Combate Ofensivo')],
      disponiveis: [disponivel(1, { nivelAtual: 1, irregular: true, foraDoPerfil: true, podeComprar: false, motivos: ['Exclusiva da raça Elfo (a ficha é Humano)'] })],
    });

    await t.clicar(/Minhas/);

    expect(t.texto()).toContain('Peça ao Mestre');
    expect(t.texto()).toContain('Exclusiva da raça Elfo');
  });

  it('irregular por requisito diz o que falta, sem falar em concluir nem em remover', async () => {
    const t = await montar({
      compradas: [comprada(1, 'Combate Ofensivo')],
      disponiveis: [disponivel(1, { nivelAtual: 1, irregular: true, podeComprar: false,
        motivos: ['Requer 1 renascimento (você tem 0)', 'Faltam 2 pontos'] })],
    });

    await t.clicar(/Minhas/);

    expect(t.texto()).toContain('Requer 1 renascimento (você tem 0). Você continua com ela, mas não sobe de nível até cumprir.');
    expect(t.texto()).not.toContain('impede a conclusão');
    expect(t.texto()).not.toContain('removê-la');
    expect(t.texto()).not.toContain('Saiu do perfil');
  });

  it('o Mestre lê o requisito sobre o personagem (FE-232)', async () => {
    const t = await montar({
      mestre: true,
      compradas: [comprada(1, 'Combate Ofensivo')],
      disponiveis: [disponivel(1, { nivelAtual: 1, irregular: true, podeComprar: false,
        motivos: ['Requer 1 renascimento (você tem 0)'] })],
    });

    await t.clicar(/Minhas/);

    expect(t.texto()).toContain(
      'Requer 1 renascimento (o personagem tem 0). O personagem continua com ela, mas não sobe de nível até cumprir.');
    expect(t.texto()).not.toMatch(/você (tem|continua)/i);
  });

  it('a busca acha a vantagem de outra aba; limpa, volta para a aba de antes', async () => {
    const t = await montar();
    const busca = screen.getByRole('textbox', { name: 'Buscar vantagem' });

    fireEvent.input(busca, { target: { value: 'poderoso' } });
    await t.atualizar();

    expect(t.texto()).toContain('Ataque Poderoso');
    expect(t.texto()).toContain('Requer Força 5 (você tem 3)');
    expect(t.fixture.nativeElement.querySelector('p-accordion-header[aria-expanded="false"]')).toBeNull();

    fireEvent.input(busca, { target: { value: '' } });
    await t.atualizar();

    expect(t.texto()).toContain('Combate Ofensivo');
    expect(t.texto()).not.toContain('Ataque Poderoso');
  });

  it('a busca mostra a bloqueada por raça ou classe sem o botão "Ver as de outras"', async () => {
    const t = await montar({
      disponiveis: [disponivel(1), disponivel(2, { podeComprar: false, foraDoPerfil: true, motivos: ['Exclusiva da classe Mago (a ficha é Guerreiro)'] })],
    });

    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar vantagem' }), { target: { value: 'poderoso' } });
    await t.atualizar();

    expect(t.texto()).toContain('Ataque Poderoso');
  });

  it('com resultado na aba aberta, a busca não troca de aba', async () => {
    const t = await montar({ configs: [config(1, 'Ataque Ofensivo'), config(2, 'Ataque Poderoso')] });

    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar vantagem' }), { target: { value: 'ataque' } });
    await t.atualizar();

    expect(t.texto()).toContain('Ataque Ofensivo');
    expect(t.texto()).not.toContain('Ataque Poderoso');

    await t.clicar(aba);

    expect(t.texto()).toContain('Ataque Poderoso');
    expect(t.texto()).not.toContain('Ataque Ofensivo');
  });

  it('as exclusivas do personagem vêm primeiro e com etiqueta', async () => {
    const t = await montar({
      disponiveis: [disponivel(1), disponivel(2, { exclusivaDe: { racas: ['Elfo'], classes: ['Mago'] } })],
    });

    expect(t.texto()).toContain('Exclusiva: Elfo + Mago');
    expect(t.texto().indexOf('Ataque Poderoso')).toBeLessThan(t.texto().indexOf('Combate Ofensivo'));
  });

  it('as de outras raças e classes ficam escondidas até a pessoa pedir', async () => {
    const t = await montar({
      disponiveis: [disponivel(1), disponivel(2, { podeComprar: false, foraDoPerfil: true, motivos: ['Exclusiva da classe Mago (a ficha é Guerreiro)'] })],
    });

    expect(t.texto()).toMatch(/Ainda não ?0/);
    await t.clicar(aba);
    expect(t.texto()).not.toContain('Ataque Poderoso');

    await t.clicar(/Ver as de outras raças e classes/);

    expect(t.texto()).toContain('Ataque Poderoso');
    expect(t.texto()).toContain('Exclusiva da classe Mago');
  });

  it('"Detalhes" mostra descrição inteira, custo e pré-requisitos com nome', async () => {
    const requisitos: VantagemPreRequisito[] = [
      { id: 1, vantagemId: 1, tipo: 'ATRIBUTO', atributoNome: 'Força', valorMinimo: 5 },
      { id: 2, vantagemId: 1, tipo: 'VANTAGEM', requisitoNome: 'Fúria', nivelMinimo: 2 },
      { id: 3, vantagemId: 1, tipo: 'RACA', racaNome: 'Elfo' },
      { id: 4, vantagemId: 1, tipo: 'RACA', racaNome: 'Anão' },
      { id: 5, vantagemId: 1, tipo: 'NIVEL', valorMinimo: 3 },
    ];
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo', { descricao: 'Golpes mais fortes.', preRequisitos: requisitos })],
      disponiveis: [disponivel(1)],
    });

    await t.clicar('Detalhes de Combate Ofensivo');

    const dialogo = (screen.getByRole('dialog').textContent ?? '').replace(/\s+/g, ' ');
    expect(dialogo).toContain('Golpes mais fortes.');
    expect(dialogo).toContain('4 pts');
    expect(dialogo).toContain('Raça Elfo ou Anão');
    expect(dialogo).toContain('Força 5');
    expect(dialogo).toContain('Fúria nível 2');
    expect(dialogo).toContain('Nível 3 do personagem');
  });

  it('requisito de bônus: o detalhe diz qual, e a recusa do servidor aparece inteira', async () => {
    const preRequisitos: VantagemPreRequisito[] = [
      { id: 1, vantagemId: 1, tipo: 'BONUS', bonusId: 8, bonusNome: 'Raciocínio', valorMinimo: 5 },
    ];
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo', { preRequisitos })],
      disponiveis: [disponivel(1, { podeComprar: false, motivos: ['Requer Raciocínio 5 (você tem 3)'] })],
    });

    await t.clicar(aba);
    expect(t.texto()).toContain('Requer Raciocínio 5 (você tem 3)');
    await t.clicar('Detalhes de Combate Ofensivo');

    expect((screen.getByRole('dialog').textContent ?? '').replace(/\s+/g, ' ')).toContain('Raciocínio 5');
  });

  it('o detalhe diz quantos renascimentos e ascensões a vantagem pede', async () => {
    const preRequisitos: VantagemPreRequisito[] = [
      { id: 1, vantagemId: 1, tipo: 'RENASCIMENTO', valorMinimo: 2 },
      { id: 2, vantagemId: 1, tipo: 'ASCENSAO', valorMinimo: 1 },
    ];
    const t = await montar({ configs: [config(1, 'Combate Ofensivo', { preRequisitos })], disponiveis: [disponivel(1)] });

    await t.clicar('Detalhes de Combate Ofensivo');

    const dialogo = screen.getByRole('dialog').textContent ?? '';
    expect(dialogo).toContain('2 renascimentos');
    expect(dialogo).toContain('1 ascensão');
  });

  it('aptidões desligadas: o pré-requisito delas não aparece', async () => {
    const preRequisitos: VantagemPreRequisito[] = [
      { id: 1, vantagemId: 1, tipo: 'APTIDAO', aptidaoNome: 'Atletismo', valorMinimo: 2 },
      { id: 2, vantagemId: 1, tipo: 'ATRIBUTO', atributoNome: 'Força', valorMinimo: 5 },
    ];
    const t = await montar({ configs: [config(1, 'Combate Ofensivo', { preRequisitos })], disponiveis: [disponivel(1)] });
    setInput(t.fixture.componentInstance, 'comAptidoes', false);

    await t.clicar('Detalhes de Combate Ofensivo');

    const dialogo = screen.getByRole('dialog').textContent ?? '';
    expect(dialogo).toContain('Força 5');
    expect(dialogo).not.toContain('Atletismo');
  });

  it('Insólitus não aparece em "Posso comprar"', async () => {
    const t = await montar({
      configs: [config(1, 'Dom Divino', { tipoVantagem: 'INSOLITUS' })],
      disponiveis: [disponivel(1)],
    });

    expect(t.texto()).not.toContain('Dom Divino');
    expect(screen.queryByRole('button', { name: 'Comprar Dom Divino' })).toBeNull();
  });

  it('jogo sem vantagens: avisa que pode avançar; o Mestre tem o caminho para criar', async () => {
    const t = await montar({ configs: [], disponiveis: [], mestre: true });

    expect(t.texto()).toContain('Este jogo ainda não tem vantagens. Pode avançar.');
    expect(screen.getByRole('link', { name: 'Criar vantagens' }).getAttribute('href')).toBe('/mestre/config/vantagens');
  });

  it('sem saldo explica de onde vêm os pontos', async () => {
    const t = await montar({
      saldo: 0,
      disponiveis: [disponivel(1, { podeComprar: false, motivos: ['Faltam 4 pontos'] })],
    });

    expect(t.texto()).toContain('Você não tem pontos de vantagem agora. Eles chegam ao subir de nível.');
  });

  it('aba vazia com saldo diz onde ver o que falta', async () => {
    const t = await montar({
      saldo: 1,
      disponiveis: [disponivel(1, { podeComprar: false, motivos: ['Faltam 3 pontos'] })],
    });

    expect(t.texto()).toContain("Nada para comprar com 1 ponto. Veja em 'Ainda não' o que falta.");
  });

  it('erro de carga oferece tentar de novo', async () => {
    let tentativas = 0;
    const t = await montar({
      carga: () => (++tentativas === 1 ? throwError(() => new Error('rede')) : of([disponivel(1)])),
    });

    expect(t.texto()).toContain('Não foi possível carregar as vantagens.');

    await t.clicar('Tentar novamente');

    expect(t.texto()).toContain('Combate Ofensivo');
  });

  it('lista longa não é cortada: a categoria mostra todas as que conta', async () => {
    const ids = Array.from({ length: 35 }, (_, i) => i + 1);
    await montar({
      configs: ids.map((id) => config(id, `Vantagem ${id}`)),
      disponiveis: ids.map((id) => disponivel(id)),
    });

    expect(screen.getByRole('button', { name: 'Comprar Vantagem 35' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Mostrar mais/ })).toBeNull();
  });

  it('a busca filtra por nome', async () => {
    const t = await montar({ disponiveis: [disponivel(1), disponivel(2)] });

    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar vantagem' }), { target: { value: 'poder' } });
    await t.atualizar();

    expect(t.texto()).toContain('Ataque Poderoso');
    expect(t.texto()).not.toContain('Combate Ofensivo');
  });

  it('NPC sem limite compra além do saldo: sem falar em falta de pontos nem em sugerido', async () => {
    const t = await montar({ status: 'ATIVA', npc: true, semLimite: true, saldo: 0, disponiveis: [disponivel(1, { custoProximoNivel: 4 })] });

    expect(t.texto()).not.toContain('sugerido');
    expect(t.texto()).not.toContain('Você não tem pontos de vantagem agora.');

    await t.clicar('Comprar Combate Ofensivo');

    expect(t.confirmacoes[0].message).toContain('Passa 4 pontos do total.');
  });

  it('jogador com o resumo do assistente atrasado não vira NPC', async () => {
    const t = await montar({ saldo: 0, saldoDoResumo: 6 });

    expect(t.texto()).not.toContain('NPC');
    expect(t.texto()).toContain('Gastos 0 de 6 · Sobram 6');
  });

  it('o Insólitus dado pelo Mestre aparece em "Minhas", sem botão de subir', async () => {
    const t = await montar({
      configs: [config(1, 'Dom Divino', { tipoVantagem: 'INSOLITUS' }), config(2, 'Ataque Poderoso')],
      compradas: [comprada(1, 'Dom Divino', { origem: 'MESTRE', custoPago: 0 })],
      disponiveis: [disponivel(1, { nivelAtual: 1 }), disponivel(2)],
    });

    expect(t.texto()).toMatch(/Disponíveis ?1/);
    expect(t.texto()).toMatch(/Ainda não ?0/);
    await t.clicar(/Minhas/);

    expect(t.texto()).toContain('Dom Divino');
    expect(t.texto()).toContain('Dado pelo Mestre');
    expect(screen.queryByRole('button', { name: 'Subir Dom Divino de nível' })).toBeNull();
  });

  it('a busca não liga para acento', async () => {
    const t = await montar({
      configs: [config(1, 'Força Bruta'), config(2, 'Ataque Poderoso')],
      disponiveis: [disponivel(1), disponivel(2)],
    });

    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar vantagem' }), { target: { value: 'forca' } });
    await t.atualizar();

    expect(t.texto()).toContain('Força Bruta');
    expect(t.texto()).not.toContain('Ataque Poderoso');
  });

  it('na recusa, vale o saldo que o servidor tem agora, e o assistente é avisado', async () => {
    const t = await montar({ compra: () => throwError(() => ({ status: 422 })) });
    t.fichasApi.getFichaResumo.mockReturnValue(of({ pontosVantagemDisponiveis: 1 }));

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.texto()).toContain('Sobra 1');
    expect(t.emitido).toHaveBeenCalledWith(1);
  });

  it('se a lista não recarregar, não deixa comprar com custo antigo e oferece tentar de novo', async () => {
    const t = await montar();
    t.fichasApi.listarVantagensDisponiveis.mockReturnValueOnce(throwError(() => new Error('rede')));

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.texto()).toContain('Não foi possível atualizar a lista de vantagens.');
    expect(screen.queryByRole('button', { name: 'Comprar Combate Ofensivo' })).toBeNull();

    await t.clicar('Tentar novamente');

    expect(t.texto()).not.toContain('Não foi possível atualizar');
    expect(screen.getByRole('button', { name: 'Comprar Combate Ofensivo' })).toBeTruthy();
  });

  it('também compra pelo diálogo de detalhes, que fecha antes de confirmar', async () => {
    const t = await montar({ status: 'ATIVA' });

    await t.clicar('Detalhes de Combate Ofensivo');
    await t.clicar('Comprar');
    await t.aceitar();

    expect(t.fichasApi.comprarVantagem).toHaveBeenCalledWith(42, { vantagemConfigId: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('filtra por categoria', async () => {
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo'), config(2, 'Conjuração Rápida', { categoriaNome: 'Magia' })],
      disponiveis: [disponivel(1), disponivel(2)],
    });

    (t.comp as unknown as { filtrar(c: string): void }).filtrar('Magia');
    await t.atualizar();

    expect(t.texto()).toContain('Conjuração Rápida');
    expect(t.texto()).not.toContain('Combate Ofensivo');
  });

  it('se o resumo falhar depois da compra, emite o saldo descontado, não zero', async () => {
    const t = await montar();
    t.fichasApi.getFichaResumo.mockReturnValue(throwError(() => new Error('rede')));

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.emitido).toHaveBeenCalledWith(2);
  });

  it.each([
    ['com sucesso', false],
    ['recusada', true],
  ])('avisa o assistente enquanto a compra está no ar e quando termina (%s)', async (_, recusa) => {
    const resposta = new Subject<FichaVantagemResponse>();
    const t = await montar({ status: 'ATIVA', compra: () => resposta });
    const comprando = vi.fn();
    t.comp.comprando.subscribe(comprando);

    await t.clicar(/^Comprar/);
    expect(comprando).not.toHaveBeenCalled();
    await t.aceitar();
    expect(comprando.mock.calls).toEqual([[true]]);

    if (recusa) resposta.error({ status: 400 });
    else {
      resposta.next(comprada(1, 'Combate Ofensivo'));
      resposta.complete();
    }
    await t.atualizar();

    expect(comprando.mock.calls).toEqual([[true], [false]]);
  });

  describe('por categoria (FE-27)', () => {
    const duas = () => ({
      configs: [
        config(1, 'Combate Ofensivo'),
        config(2, 'Passo Leve', { categoriaNome: 'Movimento' }),
        config(3, 'Ambidestria'),
        config(4, 'Fala Mansa', { categoriaNome: 'Social' }),
      ],
      disponiveis: [disponivel(1), disponivel(2), disponivel(3), disponivel(4)],
    });
    const cabecalho = (nome: RegExp) => screen.getByRole('button', { name: nome });
    const aberto = (nome: RegExp) => cabecalho(nome).getAttribute('aria-expanded') === 'true';

    it('com uma ou duas categorias já vêm abertas, e fechar vale', async () => {
      const t = await montar({
        configs: [config(1, 'Golpe'), config(2, 'Passo', { categoriaNome: 'Movimento' })],
        disponiveis: [disponivel(1), disponivel(2)],
        fechado: true,
      });
      expect(aberto(/^Combate/)).toBe(true);
      expect(aberto(/^Movimento/)).toBe(true);

      await t.clicar(/^Combate/);

      expect(aberto(/^Combate/)).toBe(false);
      expect(aberto(/^Movimento/)).toBe(true);
    });

    it('no celular não há seletor de categoria; a busca continua', async () => {
      await montar({ ...duas(), celular: true });
      expect(screen.queryByRole('combobox', { name: 'Categoria' })).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Buscar vantagem' })).toBeTruthy();
    });

    it('o título é o do placar', async () => {
      await montar(duas());
      expect(screen.getByRole('heading', { level: 2, name: 'Vantagens' }).closest('app-barra-saldo')).toBeTruthy();
    });

    it('começa fechado e conta o número de linhas de cada categoria', async () => {
      const t = await montar({ ...duas(), fechado: true });

      expect(cabecalho(/^Combate/).textContent?.replace(/\s+/g, ' ')).toContain('Combate 2');
      expect(cabecalho(/^Movimento/).textContent?.replace(/\s+/g, ' ')).toContain('Movimento 1');
      expect(aberto(/^Combate/)).toBe(false);
      expect(aberto(/^Movimento/)).toBe(false);
      expect(t.texto()).not.toContain('Mostrar mais');
    });

    it('a busca abre só as que têm resultado; limpa, volta ao que a pessoa abriu', async () => {
      const t = await montar({ ...duas(), fechado: true });
      const busca = screen.getByRole('textbox', { name: 'Buscar vantagem' });

      fireEvent.input(busca, { target: { value: 'passo' } });
      await t.atualizar();
      expect(aberto(/^Movimento/)).toBe(true);
      expect(screen.queryByRole('button', { name: /^Combate/ , expanded: false })).toBeNull();

      fireEvent.input(busca, { target: { value: '' } });
      await t.atualizar();
      expect(aberto(/^Movimento/)).toBe(false);
    });

    it('o que a pessoa abriu continua aberto depois de comprar', async () => {
      const t = await montar({ ...duas(), fechado: true });
      await t.clicar(/^Movimento/);

      await t.clicar('Comprar Passo Leve');
      await t.aceitar();

      expect(aberto(/^Movimento/)).toBe(true);
      expect(aberto(/^Combate/)).toBe(false);
    });

    it('o cartão mostra a descrição e o que dá, com a sigla por extenso na primeira vez', async () => {
      const t = await montar({
        configs: [config(1, 'Golpe', { descricao: 'Treino com a arma.', descricaoEfeito: '+1 B.B.A; some FOR ao B.B.A' })],
        disponiveis: [disponivel(1)],
      });

      expect(t.texto()).toContain('Treino com a arma.');
      expect(t.texto()).toContain('Ao comprar · 4 pontos');
      expect(t.texto()).toContain('+1 Bônus Base de Ataque (B.B.A); some Força (FOR) ao B.B.A');
    });

    it('descrição longa é cortada até a pessoa pedir para ler tudo', async () => {
      const t = await montar({
        configs: [config(1, 'Golpe', { descricao: 'palavra '.repeat(40) })],
        disponiveis: [disponivel(1)],
      });

      await t.clicar('Ler tudo de Golpe');

      expect(screen.getByRole('button', { name: 'Recolher Golpe' })).toBeTruthy();
    });

    it('"Ainda não" separa pelo motivo, e o que só o Mestre dá aparece sem preço nem botão', async () => {
      const t = await montar({
        configs: [
          config(1, 'Cara demais'),
          config(2, 'Com requisito'),
          config(3, 'Dom Antigo', { tipoVantagem: 'INSOLITUS' }),
        ],
        disponiveis: [
          disponivel(1, { podeComprar: false, motivos: ['Faltam 2 pontos'] }),
          disponivel(2, { podeComprar: false, motivos: ['Faltam 2 pontos', 'Requer Força 5'] }),
        ],
        fechado: true,
      });
      await t.clicar(aba);

      expect(cabecalho(/Faltam pontos/).textContent).toContain('1');
      expect(cabecalho(/Falta requisito/).textContent).toContain('1');
      expect(cabecalho(/O Mestre concede/).textContent).toContain('1');
      expect(t.texto()).toContain('Dom Antigo');
      await t.clicar(/O Mestre concede/);
      expect(screen.queryByRole('button', { name: 'Comprar Dom Antigo' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Detalhes de Dom Antigo' })).toBeTruthy();
    });
  });
});

describe('StepVantagensComponent: desvantagens', () => {
  const des = (id: number, nome: string, extra: Partial<VantagemConfig> = {}) =>
    config(id, nome, {
      tipoVantagem: 'DESVANTAGEM',
      formulaCusto: '0',
      permiteEscolhaJogador: true,
      pontosDevolvidos: 1,
      efeitos: [
        { id, vantagemConfigId: id, tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoNome: 'Força', valorFixo: -2, dataCriacao: '' },
      ],
      ...extra,
    });
  const minha = (id: number, nome: string, origem: string) =>
    comprada(id, nome, { tipoVantagem: 'DESVANTAGEM', origem, custoPago: 0, pontosDevolvidos: 1 });
  const cabecalhoDes = () =>
    [...document.querySelectorAll('p-accordion-header')].find((h) => h.textContent?.includes('Desvantagens')) as
      | HTMLElement
      | undefined;
  const abrir = async (t: Awaited<ReturnType<typeof montar>>) => {
    if (cabecalhoDes()?.getAttribute('aria-expanded') === 'false') {
      fireEvent.click(cabecalhoDes()!);
      await t.atualizar();
    }
  };

  it('a permitida fica no grupo próprio, com efeito e devolução, e fora das compráveis', async () => {
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo'), des(5, 'Manco')],
      disponiveis: [disponivel(1), disponivel(5, { custoProximoNivel: 0 })],
    });
    await abrir(t);

    expect(cabecalhoDes()).toBeTruthy();
    expect(t.texto()).toMatch(/Disponíveis ?1/);
    expect(t.texto()).toContain('−2 Força');
    expect(t.texto()).toContain('Devolve 1 ponto');
    expect(screen.queryByRole('button', { name: 'Comprar Manco' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Assumir Manco' })).toBeTruthy();
    const efeito = screen.getByText('−2 Força');
    expect(efeito.style.color).toBe('var(--app-perda)');
  });

  it('o jogador não vê a que não pode escolher; o Mestre vê', async () => {
    const cenario = {
      configs: [config(1, 'Combate Ofensivo'), des(5, 'Manco'), des(6, 'Maldito', { permiteEscolhaJogador: false })],
      disponiveis: [disponivel(1), disponivel(5), disponivel(6)],
    };
    const t = await montar(cenario);
    await abrir(t);
    expect(t.texto()).not.toContain('Maldito');
  });

  it('o Mestre vê também a que o jogador não pode escolher', async () => {
    const t = await montar({
      mestre: true,
      configs: [des(6, 'Maldito', { permiteEscolhaJogador: false })],
      disponiveis: [disponivel(6, { custoProximoNivel: 0 })],
    });
    await abrir(t);
    expect(t.texto()).toContain('Maldito');
  });

  it('sem nenhuma desvantagem o grupo não aparece', async () => {
    await montar();
    expect(cabecalhoDes()).toBeUndefined();
  });

  it('assumir chama a compra e o saldo é o que o servidor devolver', async () => {
    const t = await montar({
      status: 'ATIVA',
      configs: [des(5, 'Manco')],
      disponiveis: [disponivel(5, { custoProximoNivel: 0 })],
    });
    await abrir(t);
    await t.clicar('Assumir Manco');
    expect(t.confirmacoes.at(-1)?.message).toContain('Devolve 1 ponto');
    await t.aceitar();

    expect(t.fichasApi.comprarVantagem).toHaveBeenCalledWith(42, { vantagemConfigId: 5 });
    expect(t.emitido).toHaveBeenCalledWith(2);
  });

  it('a que o jogador escolheu é retirada no toque, durante a criação', async () => {
    const t = await montar({
      configs: [des(5, 'Manco')],
      disponiveis: [disponivel(5, { nivelAtual: 1 })],
      compradas: [minha(5, 'Manco', 'JOGADOR')],
    });
    await abrir(t);
    await t.clicar('Retirar Manco');

    expect(t.confirmacoes).toHaveLength(0);
    expect(t.fichasApi.revogarVantagem).toHaveBeenCalledWith(42, 105);
    expect(t.emitido).toHaveBeenCalledWith(2);
  });

  it('a da classe ou raça não tem [−]: só o Mestre baixa, pela ficha', async () => {
    const t = await montar({
      configs: [des(5, 'Manco')],
      disponiveis: [disponivel(5, { nivelAtual: 2 })],
      compradas: [{ ...minha(5, 'Manco', 'SISTEMA'), nivelAtual: 2 }],
    });
    await abrir(t);

    expect(screen.queryByRole('button', { name: /^Baixar Manco/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Subir Manco para o nível 3' })).toBeTruthy();
    expect(t.texto()).not.toContain('Nível 2 → 3 · Devolve');
  });

  it('a que o Mestre deu aparece como "Dada pelo Mestre", sem botão de retirar', async () => {
    const t = await montar({
      configs: [des(5, 'Manco', { permiteEscolhaJogador: false })],
      disponiveis: [disponivel(5, { nivelAtual: 1, podeComprar: false, motivos: ['Só o Mestre pode dar esta desvantagem'] })],
      compradas: [minha(5, 'Manco', 'MESTRE')],
    });
    await abrir(t);

    expect(t.texto()).toContain('Dada pelo Mestre');
    expect(screen.queryByRole('button', { name: 'Retirar Manco' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Assumir Manco' })).toBeNull();
  });

  it('a bloqueada mostra o motivo que o servidor mandou e não tem botão', async () => {
    const t = await montar({
      configs: [des(5, 'Manco')],
      disponiveis: [disponivel(5, { podeComprar: false, motivos: ['Sua raça ou classe já dá esta desvantagem'] })],
    });
    await abrir(t);

    expect(t.texto()).toContain('Sua raça ou classe já dá esta desvantagem');
    expect(screen.queryByRole('button', { name: 'Assumir Manco' })).toBeNull();
  });

  it('a assumida sobe, baixa e sai pelos mesmos controles da vantagem', async () => {
    const t = await montar({
      configs: [des(5, 'Manco')],
      disponiveis: [disponivel(5, { nivelAtual: 2, custoProximoNivel: 0 })],
      compradas: [{ ...minha(5, 'Manco', 'JOGADOR'), nivelAtual: 2 }],
    });
    await abrir(t);

    await t.clicar('Subir Manco para o nível 3');
    expect(t.fichasApi.aumentarNivelVantagem).toHaveBeenCalledWith(42, 105);
    await t.clicar('Baixar Manco para o nível 1');
    expect(t.fichasApi.baixarNivelVantagem).toHaveBeenCalledWith(42, 105);
    expect(screen.getByRole('button', { name: 'Retirar Manco' })).toBeTruthy();
    expect(t.confirmacoes).toHaveLength(0);
  });

  it('fora do rascunho não oferece retirar', async () => {
    const t = await montar({
      status: 'ATIVA',
      configs: [des(5, 'Manco')],
      disponiveis: [disponivel(5, { nivelAtual: 1, podeComprar: false, motivos: ['Só na criação'] })],
      compradas: [minha(5, 'Manco', 'JOGADOR')],
    });
    await abrir(t);

    expect(screen.queryByRole('button', { name: 'Retirar Manco' })).toBeNull();
  });

  it.each([
    ['nenhuma devolve ponto', {}, { pontosDevolvidos: 0 }, {}],
    ['fora do rascunho nenhuma pode ser assumida', { status: 'ATIVA' as const }, {}, { podeComprar: false, motivos: ['Só na criação'] }],
  ])('não promete pontos quando %s', async (_caso, cenario, extra, situacao) => {
    const t = await montar({
      ...cenario,
      configs: [des(5, 'Manco', extra)],
      disponiveis: [disponivel(5, situacao)],
    });
    await abrir(t);
    expect(t.texto()).toContain('Manco');
    expect(t.texto()).not.toContain('Assumir uma devolve pontos.');
  });

  it('promete pontos quando há uma que ele pode assumir e devolve', async () => {
    const t = await montar({ configs: [des(5, 'Manco')], disponiveis: [disponivel(5)] });
    await abrir(t);
    expect(t.texto()).toContain('Assumir uma devolve pontos.');
  });

  it('não repete o efeito que a descrição só reescreve', async () => {
    const t = await montar({
      configs: [des(5, 'Manco', { descricaoEfeito: '-2 de Força' }), des(6, 'Coxo', { descricaoEfeito: 'Não corre' })],
      disponiveis: [disponivel(5), disponivel(6)],
    });
    await abrir(t);
    expect(t.texto()).not.toContain('-2 de Força');
    expect(t.texto()).toContain('Não corre');
  });
});

describe('título fora da criação', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('não se compra nem aparece como já tida, mesmo dada pela raça', async () => {
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo'), config(2, 'o Teimoso', { tipoVantagem: 'TITULO' })],
      compradas: [comprada(2, 'o Teimoso', { tipoVantagem: 'TITULO', custoPago: 0, origem: 'SISTEMA' })],
      disponiveis: [disponivel(1)],
    });
    expect(t.texto()).toContain('Combate Ofensivo');
    expect(t.texto()).not.toContain('o Teimoso');
    expect((t.fixture.componentInstance as unknown as { itens(): unknown[] }).itens()).toHaveLength(1);
  });
});

describe('Vantagens: busca depois da compra e de quem veio', () => {
  const busca = () => document.querySelector('input[type="search"], input[pInputText]') as HTMLInputElement;
  const comprar = async (compra?: Cenario['compra'], status?: string) => {
    const t = await montar({ ...(compra ? { compra } : {}), status });
    fireEvent.input(busca(), { target: { value: 'Combate' } });
    await t.atualizar();
    await t.clicar(/^Assumir Combate|^Comprar Combate/);
    await t.aceitar();
    return t;
  };

  it('compra em ficha pronta limpa a busca', async () => {
    await comprar(undefined, 'ATIVA');
    expect(busca().value).toBe('');
  });

  it('compra recusada mantém a busca', async () => {
    await comprar(() => throwError(() => new Error('recusada')));
    expect(busca().value).toBe('Combate');
  });

  it('durante a criação a busca fica', async () => {
    await comprar();
    expect(busca().value).toBe('Combate');
  });

  const doSistema = [comprada(1, 'Combate Ofensivo', { origem: 'SISTEMA' })];

  it.each([
    ['da raça', { daRaca: [1] }, 'da raça Atlas'],
    ['da classe', { daClasse: [1] }, 'da classe Guerreiro'],
    ['das duas', { daRaca: [1], daClasse: [1] }, 'da raça Atlas e da classe Guerreiro'],
    ['de nenhuma', {}, 'da classe ou raça'],
    ['com a leitura falhando', { daRaca: [1], daClasse: 'erro' as const }, 'da classe ou raça'],
  ])('em "Minhas", vantagem %s', async (_caso, doadores, texto) => {
    const t = await montar({ compradas: doSistema, ...doadores });
    await t.clicar(/Minhas/);
    expect(t.texto()).toContain(`· ${texto}`);
    expect(t.toast.error).not.toHaveBeenCalled();
  });

  it('insólita que a raça dá diz a raça, não o Mestre', async () => {
    const t = await montar({
      configs: [config(1, 'Dom Divino', { tipoVantagem: 'INSOLITUS' })],
      compradas: [comprada(1, 'Dom Divino', { origem: 'SISTEMA', custoPago: 0 })],
      daRaca: [1],
    });
    await t.clicar(/Minhas/);

    expect(t.texto()).toContain('· da raça Atlas');
    expect(t.texto()).not.toContain('Dado pelo Mestre');
  });

  it('o que o servidor diz vale sobre as duas listas', async () => {
    const t = await montar({
      compradas: [comprada(1, 'Combate Ofensivo', { origem: 'SISTEMA', concedidaPor: 'CLASSE' })],
      daRaca: [1],
      daClasse: [1],
    });
    await t.clicar(/Minhas/);
    expect(t.texto()).toContain('· da classe Guerreiro');
    expect(t.texto()).not.toContain('da raça Atlas');
  });

  it('lê uma vez, calado, e nada sem vantagem de SISTEMA', async () => {
    const sem = await montar({ compradas: [comprada(1, 'Combate Ofensivo', { origem: 'JOGADOR' })] });
    expect(sem.doadores.listRacaVantagensPreDefinidas).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const com = await montar({ compradas: doSistema });
    expect(com.doadores.listRacaVantagensPreDefinidas).toHaveBeenCalledTimes(1);
    const [id, contexto] = com.doadores.listClasseVantagensPreDefinidas.mock.calls[0] as unknown as [number, HttpContext];
    expect(id).toBe(4);
    expect(contexto.get(SKIP_ERROR_INTERCEPTOR)).toBe(true);
  });
});

describe('Vantagens: criação livre', () => {
  const uma = (extra: Record<string, unknown> = {}) => [comprada(1, 'Combate Ofensivo', { origem: 'JOGADOR', ...extra })];
  const botao = (nome: string) => screen.queryByRole('button', { name: nome }) as HTMLButtonElement | null;
  const comUma = (extra: Record<string, unknown> = {}, cenario: Cenario = {}) =>
    montar({ configs: [config(1, 'Combate Ofensivo')], disponiveis: [disponivel(1, { nivelAtual: 1 })], compradas: uma(extra), ...cenario });

  it('comprar age no toque, sem confirmação nem toast', async () => {
    const t = await montar();
    await t.clicar('Comprar Combate Ofensivo');

    expect(t.confirmacoes).toHaveLength(0);
    expect(t.fichasApi.comprarVantagem).toHaveBeenCalledWith(42, { vantagemConfigId: 1 });
    expect(t.toast.success).not.toHaveBeenCalled();
    expect(t.emitido).toHaveBeenCalledWith(2);
  });

  it('a comprada continua em "Disponíveis", com [−] nível [+] e "Retirar"', async () => {
    const t = await comUma({ nivelAtual: 2 });

    expect(t.texto()).toMatch(/Disponíveis ?1/);
    expect(t.texto()).toContain('Nível 2 de 3');
    expect(botao('Subir Combate Ofensivo para o nível 3')).toBeTruthy();
    expect(botao('Retirar Combate Ofensivo')).toBeTruthy();
    await t.clicar('Baixar Combate Ofensivo para o nível 1');

    expect(t.fichasApi.baixarNivelVantagem).toHaveBeenCalledWith(42, 101);
    expect(t.confirmacoes).toHaveLength(0);
  });

  it('"Retirar" também vale para a vantagem comprada', async () => {
    const t = await comUma();
    await t.clicar('Retirar Combate Ofensivo');
    expect(t.fichasApi.revogarVantagem).toHaveBeenCalledWith(42, 101);
    expect(t.toast.success).not.toHaveBeenCalled();
  });

  it('a do Mestre não tem [−] nem "Retirar"', async () => {
    const t = await comUma({ origem: 'MESTRE', nivelAtual: 2 });
    await t.clicar(/Minhas/);
    expect(botao('Baixar Combate Ofensivo para o nível 1')).toBeNull();
    expect(botao('Retirar Combate Ofensivo')).toBeNull();
    expect(botao('Subir Combate Ofensivo para o nível 3')).toBeTruthy();
  });

  it('a da classe no nível 1 tem o [−] desligado e não sai', async () => {
    const t = await comUma({ origem: 'SISTEMA' });
    await t.clicar(/Minhas/);
    expect(botao('Baixar Combate Ofensivo')!.disabled).toBe(true);
    expect(botao('Retirar Combate Ofensivo')).toBeNull();
  });

  it('ficha pronta não tem os controles da criação', async () => {
    const t = await comUma({ nivelAtual: 2 }, { status: 'ATIVA' });
    await t.clicar(/Minhas/);
    expect(botao('Subir Combate Ofensivo de nível')).toBeTruthy();
    expect(botao('Baixar Combate Ofensivo para o nível 1')).toBeNull();
    expect(botao('Retirar Combate Ofensivo')).toBeNull();
  });
});

describe('(FE-189) a criação não trata a do item como comprada', () => {
  it('a só do item continua à venda e a elevada age sobre o nível comprado', async () => {
    const t = await montar({
      compradas: [
        comprada(1, 'Combate Ofensivo', { id: -1, custoPago: 0, nivelAtual: 2, pelosItens: ['Anel'] }),
        comprada(2, 'Ataque Poderoso', { nivelAtual: 3, nivelComprado: 1, pelosItens: ['Botas'], origem: 'JOGADOR' }),
      ],
      disponiveis: [disponivel(1), disponivel(2)],
    });
    // Comprar, e não subir: ela não é da pessoa
    expect(screen.getByRole('button', { name: 'Comprar Combate Ofensivo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retirar Combate Ofensivo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Subir Ataque Poderoso para o nível 2' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Baixar Ataque Poderoso' }) as HTMLButtonElement).disabled).toBe(true);
    expect(t.texto()).toContain('Nível 3 de 3');
    expect(t.texto()).toContain('Pelo item: Botas. Você comprou o nível 1.');
  });

  it('(FE-248) a compra que o item já cobre é dita no cartão, e comprar continua', async () => {
    const efeitos = [{ tipoEfeito: 'BONUS_DERIVADO', bonusAlvoId: 10, bonusAlvoNome: 'Bloqueio', valorPorNivel: 1 }] as never;
    const t = await montar({
      configs: [config(1, 'Combate Ofensivo', { efeitos }), config(2, 'Ataque Poderoso', { efeitos })],
      compradas: [
        comprada(1, 'Combate Ofensivo', { id: -1, custoPago: 0, nivelAtual: 3, pelosItens: ['Botas do Andarilho'] }),
        comprada(2, 'Ataque Poderoso', { nivelAtual: 3, nivelComprado: 1, pelosItens: ['Anel'], origem: 'JOGADOR' }),
      ],
      disponiveis: [disponivel(1), disponivel(2)],
    });
    expect(t.texto()).toContain('Não muda nada agora: Botas do Andarilho já dá o nível 3. Vale quando o item sair.');
    expect(t.texto()).toContain('Não muda nada agora: Anel já dá o nível 3. Vale quando o item sair.');
    expect(t.texto()).not.toContain('Bloqueio, +1');
    expect((screen.getByRole('button', { name: 'Comprar Combate Ofensivo' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
