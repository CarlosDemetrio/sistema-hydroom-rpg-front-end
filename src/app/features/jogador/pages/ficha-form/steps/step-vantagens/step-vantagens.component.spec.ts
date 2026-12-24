import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { StepVantagensComponent } from './step-vantagens.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { VantagemConfig, VantagemPreRequisito } from '@core/models/vantagem-config.model';
import { FichaVantagemResponse, VantagemDisponivel } from '@core/models/ficha.model';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(BarraSaldoComponent, ['restantes', 'total', 'rotulo', 'vitais', 'semLimite']);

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
  /** Saldo que o próprio passo lê; o padrão é o mesmo que o pai passou */
  saldoDoResumo?: number;
}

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
    getFicha: vi.fn(() => of({ isNpc: cenario.npc ?? false })),
    getFichaResumo: vi.fn(() => of({ pontosVantagemDisponiveis: 2 })),
  };
  // A primeira leitura é a da carga; as seguintes, depois da compra
  fichasApi.getFichaResumo.mockReturnValueOnce(
    of({ pontosVantagemDisponiveis: cenario.saldoDoResumo ?? cenario.saldo ?? 6 }),
  );
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

  const resultado = await render(StepVantagensComponent, {
    detectChangesOnRender: false,
    providers: [
      provideRouter([]),
      { provide: ConfigApiService, useValue: { listVantagens: vi.fn(() => of(configs)) } },
      { provide: FichasApiService, useValue: fichasApi },
      { provide: AuthService, useValue: { isMestre: () => cenario.mestre ?? false } },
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
  };
  await atualizar();

  const confirmacoes: Confirmation[] = [];
  const confirmacao = fixture.debugElement.injector.get(ConfirmationService);
  vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => {
    confirmacoes.push(c);
    return confirmacao;
  });

  const texto = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  const clicar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await atualizar();
  };
  const aceitar = async () => {
    confirmacoes.at(-1)?.accept?.();
    await atualizar();
  };

  return { ...resultado, comp, fichasApi, toast, emitido, confirmacoes, texto, clicar, aceitar, atualizar };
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

    expect(t.texto()).toMatch(/Posso comprar ?1/);
    expect(t.texto()).toMatch(/Ainda não ?1/);
    expect(t.texto()).toMatch(/Minhas ?1/);
    expect(t.texto()).toContain('Restam 6 de 8 pontos');
  });

  it('comprar pede confirmação com custo e saldo; recusar não chama a API', async () => {
    const t = await montar();

    await t.clicar('Comprar Combate Ofensivo');

    expect(t.confirmacoes[0].message).toBe(
      'Comprar Combate Ofensivo por 4 pontos? Restam 2 depois. Só o Mestre pode desfazer.',
    );
    expect(t.confirmacoes[0].rejectLabel).toBe('Agora não');
    t.confirmacoes[0].reject?.();
    expect(t.fichasApi.comprarVantagem).not.toHaveBeenCalled();
  });

  it('confirmada a compra, chama a API, recarrega a lista e emite o saldo do servidor', async () => {
    const t = await montar();

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.fichasApi.comprarVantagem).toHaveBeenCalledWith(42, { vantagemConfigId: 1 });
    expect(t.fichasApi.listarVantagensDisponiveis).toHaveBeenCalledTimes(2);
    expect(t.emitido).toHaveBeenCalledWith(2);
    expect(t.toast.success).toHaveBeenCalledTimes(1);
  });

  it('desconta o saldo no toque e trava a compra até a resposta', async () => {
    const resposta = new Subject<FichaVantagemResponse>();
    const t = await montar({ compra: () => resposta });

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    expect(t.texto()).toContain('Restam 2 de');
    expect(screen.getByRole('button', { name: 'Comprar Combate Ofensivo' })).toHaveProperty('disabled', true);
  });

  it('na recusa o saldo volta, o item continua e o componente não repete o toast', async () => {
    const t = await montar({ compra: () => throwError(() => ({ status: 422, error: { message: 'Pontos insuficientes' } })) });
    t.fichasApi.getFichaResumo.mockReturnValue(of({ pontosVantagemDisponiveis: 6 }));

    await t.clicar('Comprar Combate Ofensivo');
    await t.aceitar();

    // o único toast do erro é o do interceptor HTTP
    expect(t.toast.error).not.toHaveBeenCalled();
    expect(t.texto()).toContain('Combate Ofensivo');
    expect(t.texto()).toContain('Restam 6 de 6 pontos');
    expect(screen.getByRole('button', { name: 'Comprar Combate Ofensivo' })).toHaveProperty('disabled', false);
  });

  it('em "Minhas" mostra nível, origem e sobe de nível com confirmação', async () => {
    const t = await montar({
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
      disponiveis: [disponivel(1, { nivelAtual: 1, irregular: true, podeComprar: false, motivos: ['Exclusiva da raça Elfo (a ficha é Humano)'] })],
    });

    await t.clicar(/Minhas/);

    expect(t.texto()).toContain('Peça ao Mestre');
    expect(t.texto()).toContain('Exclusiva da raça Elfo');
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

  it('Insólitus não aparece', async () => {
    const t = await montar({
      configs: [config(1, 'Dom Divino', { tipoVantagem: 'INSOLITUS' })],
      disponiveis: [disponivel(1)],
    });

    expect(t.texto()).not.toContain('Dom Divino');
    expect(t.texto()).toContain('Este jogo ainda não tem vantagens.');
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

  it('mostra 30 por vez e o resto em "Mostrar mais"', async () => {
    const ids = Array.from({ length: 35 }, (_, i) => i + 1);
    const t = await montar({
      configs: ids.map((id) => config(id, `Vantagem ${id}`)),
      disponiveis: ids.map((id) => disponivel(id)),
    });

    expect(screen.queryByRole('button', { name: 'Comprar Vantagem 31' })).toBeNull();

    await t.clicar(/Mostrar mais/);

    expect(screen.getByRole('button', { name: 'Comprar Vantagem 35' })).toBeTruthy();
  });

  it('a busca filtra por nome', async () => {
    const t = await montar({ disponiveis: [disponivel(1), disponivel(2)] });

    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar vantagem' }), { target: { value: 'poder' } });
    await t.atualizar();

    expect(t.texto()).toContain('Ataque Poderoso');
    expect(t.texto()).not.toContain('Combate Ofensivo');
  });

  it('NPC compra além do saldo: sem falar em falta de pontos nem em sugerido', async () => {
    const t = await montar({ npc: true, saldo: 0, disponiveis: [disponivel(1, { custoProximoNivel: 4 })] });

    expect(t.texto()).toContain('NPC não tem limite de pontos. Gastos: 0 pontos.');
    expect(t.texto()).not.toContain('sugerido');
    expect(t.texto()).not.toContain('Você não tem pontos de vantagem agora.');

    await t.clicar('Comprar Combate Ofensivo');

    expect(t.confirmacoes[0].message).toContain('NPC não tem limite de pontos.');
  });

  it('jogador com o resumo do assistente atrasado não vira NPC', async () => {
    const t = await montar({ saldo: 0, saldoDoResumo: 6 });

    expect(t.texto()).not.toContain('NPC');
    expect(t.texto()).toContain('Restam 6 de 6 pontos');
  });

  it('o Insólitus dado pelo Mestre aparece em "Minhas", sem botão de subir', async () => {
    const t = await montar({
      configs: [config(1, 'Dom Divino', { tipoVantagem: 'INSOLITUS' }), config(2, 'Ataque Poderoso')],
      compradas: [comprada(1, 'Dom Divino', { origem: 'MESTRE', custoPago: 0 })],
      disponiveis: [disponivel(1, { nivelAtual: 1 }), disponivel(2)],
    });

    expect(t.texto()).toMatch(/Posso comprar ?1/);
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

    expect(t.texto()).toContain('Resta 1 de');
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
    const t = await montar();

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
    const t = await montar({ compra: () => resposta });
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
});
