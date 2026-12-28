import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { LevelUpDialogComponent } from './level-up-dialog.component';
import { StepVantagensComponent } from '../../../ficha-form/steps/step-vantagens/step-vantagens.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { DistribuidorPontosComponent } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import {
  registrarInputs,
  registrarOutputs,
  setInput,
} from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ToastService } from '@services/toast.service';
import { AuthService } from '@services/auth.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
registrarOutputs(EmptyStateComponent, ['action']);
registrarInputs(DistribuidorPontosComponent, ['itens', 'restantes', 'teto', 'semLimite']);
registrarOutputs(DistribuidorPontosComponent, ['mudou']);

@Component({ selector: 'app-step-vantagens', standalone: true, template: 'passo de vantagens' })
class VantagensFalsas {
  fichaId = input<number>();
  jogoId = input<number>();
  pontosDisponiveis = input<number>();
  pontosAtualizados = output<number>();
  comprando = output<boolean>();
}
registrarInputs(VantagensFalsas, ['fichaId', 'jogoId', 'pontosDisponiveis']);
registrarOutputs(VantagensFalsas, ['pontosAtualizados', 'comprando']);

interface Cenario {
  ajuste?: boolean;
  atributos?: { base: number; nivel: number; outros?: number }[];
  pontos?: [number, number, number];
  teto?: number;
  niveis?: unknown[];
  erroAoSalvar?: boolean;
  npc?: boolean;
  semLimite?: boolean;
  semTipos?: boolean;
  /** Total cortado em zero pela penalidade, com o bruto no resumo */
  vidaBruta?: number;
  /** Papéis que o servidor devolve em /regras */
  papeis?: { atributoVidaId: number | null; atributoEssenciaId: number | null };
  /** Regra do jogo "Subir de nível recupera vida e essência" */
  recupera?: boolean;
  /** `pontosSomamNoAtual` do resumo; sem informar, acompanha a regra. 'ausente' é o servidor antigo */
  somam?: boolean | 'ausente';
  /** Vida e essência que a ficha tem agora, dos máximos 16 e 4 */
  atual?: [number, number];
  semEssencia?: boolean;
  celular?: boolean;
  mestre?: boolean;
  /** O que o servidor exige, em cada leitura das aptidões */
  requisitos?: () => unknown;
  ehMestre?: boolean;
  segunda?: boolean;
}

async function montar(cenario: Cenario = {}) {
  const [atributo, aptidao, vantagem] = cenario.pontos ?? [3, 0, 0];
  const base = cenario.atributos ?? [{ base: 6, nivel: 3 }];
  const siglas = ['VIG', 'SAB', 'FOR'];
  const atributos = base.map((a, i) => ({
    fichaAtributoId: i + 1,
    atributoConfigId: 10 + i,
    nome: `Atributo ${i + 1}`,
    abreviacao: siglas[i],
    outros: 0,
    ...a,
    total: a.base + a.nivel + (a.outros ?? 0),
    impeto: 0,
  }));
  const resumo = {
    pontosAtributoDisponiveis: atributo,
    pontosAptidaoDisponiveis: aptidao,
    pontosVantagemDisponiveis: vantagem,
    vidaBruta: cenario.vidaBruta,
    vidaTotal: 16,
    ...(cenario.somam === 'ausente' ? {} : { pontosSomamNoAtual: cenario.somam ?? cenario.recupera ?? false }),
    vidaAtual: cenario.atual?.[0] ?? 16,
    essenciaTotal: 4,
    essenciaAtual: cenario.atual?.[1] ?? 4,
  };
  const erro = () => throwError(() => new Error('falhou'));
  const fichasApi = {
    getFicha: vi.fn(() =>
      of({ id: 42, jogoId: 7, nome: 'Aria', nivel: 2, isNpc: cenario.npc ?? false, semLimiteDePontos: cenario.semLimite ?? null, status: 'ATIVA' }),
    ),
    getFichaResumo: vi.fn(() => of(resumo)),
    previewFicha: vi.fn(() =>
      of({
        fichaId: 42,
        nivel: 2,
        xp: 0,
        atributos,
        bonus: [],
        vida: { vt: 0, outros: 0, vidaTotal: cenario.vidaBruta === undefined ? 16 : 0, membros: [] },
        essencia: { vantagens: 0, outros: 0, total: 4 },
        ameaca: { itens: 0, titulos: 0, renascimentos: 0, outros: 0, total: 0 },
      }),
    ),
    getAptidoes: vi.fn(() =>
      of([{ id: 5, aptidaoConfigId: 20, aptidaoNome: 'Atletismo', base: 1, sorte: 2, classe: 3, total: 6,
        requisitos: cenario.requisitos?.() },
        ...(cenario.segunda ? [{ id: 6, aptidaoConfigId: 21, aptidaoNome: 'Magia', base: 0, sorte: 0, classe: 0, total: 0,
          requisitos: [{ alternativas: [{ texto: 'Atletismo 2', tem: 1, atendido: false, aptidaoConfigId: 20, minimo: 2 }] }] }] : [])]),
    ),
    atualizarAtributos: vi.fn(() => (cenario.erroAoSalvar ? erro() : of([]))),
    atualizarAptidoes: vi.fn(() => of([])),
  };
  const configApi = {
    listNiveis: vi.fn(() => of(cenario.niveis ?? [{ nivel: 2, limitadorAtributo: cenario.teto ?? 50 }])),
    listAtributos: vi.fn(() => of([{ id: 10, abreviacao: 'VIG', formulaImpeto: null }])),
    listAptidoes: vi.fn(() => of(cenario.semTipos ? [] : [{ id: 20, tipoAptidaoNome: 'Físico' }])),
    listBonus: vi.fn(() => of([])),
    listMembrosCorpo: vi.fn(() => of([])),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const partes = {
    ligada: (parte: string) => !(cenario.semEssencia && parte === 'ESSENCIA'),
    ler: vi.fn(() => of({
      ...(cenario.papeis ?? { atributoVidaId: 10, atributoEssenciaId: null }),
      subirNivelRecupera: cenario.recupera ?? false,
    })),
  };

  TestBed.overrideComponent(LevelUpDialogComponent, {
    remove: { imports: [StepVantagensComponent] },
    add: { imports: [VantagensFalsas] },
  });
  const { fixture } = await render(LevelUpDialogComponent, {
    detectChangesOnRender: false,
    providers: [
      { provide: FichasApiService, useValue: fichasApi },
      { provide: ConfigApiService, useValue: configApi },
      { provide: PartesJogoService, useValue: partes },
      { provide: ToastService, useValue: toast },
      { provide: AuthService, useValue: { isMestre: () => cenario.mestre ?? false } },
      { provide: TelaCelular, useValue: { celular: signal(cenario.celular ?? false) } },
      { provide: MessageService, useValue: { add: vi.fn(), clear: vi.fn() } },
    ],
  });
  const comp = fixture.componentInstance;
  const fechado = vi.fn();
  const salva = vi.fn();
  comp.fechado.subscribe(fechado);
  comp.distribuicaoSalva.subscribe(salva);
  setInput(comp, 'fichaId', 42);
  if (cenario.ajuste) setInput(comp, 'ajuste', true);
  if (cenario.ehMestre) setInput(comp, 'ehMestre', true);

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

  const clicar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await atualizar();
  };
  return { fixture, fichasApi, toast, fechado, salva, confirmacoes, clicar, atualizar };
}

const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

describe('LevelUpDialogComponent', () => {
  it('carrega sozinho e mostra nome, nível e saldo', async () => {
    await montar();
    const titulo = screen.getByRole('heading', { level: 2 });
    expect(titulo.textContent?.replace(/\s+/g, ' ').trim()).toBe('Aria chegou ao nível 2');
    // Duas linhas no máximo: o nome encurta, o nível fica inteiro
    expect(screen.getByText('Aria').className).toContain('text-overflow-ellipsis');
    expect(screen.getByText('chegou ao nível 2').className).toContain('white-space-nowrap');
    expect(screen.getByText('Atributos (3)')).toBeTruthy();
    expect(screen.getByText('era 9')).toBeTruthy();
  });

  it('a vida prevista segue o atributo de vida das regras, não a sigla VIG', async () => {
    const { clicar, fixture } = await montar({
      atributos: [{ base: 6, nivel: 0 }, { base: 6, nivel: 0 }],
      papeis: { atributoVidaId: 11, atributoEssenciaId: null },
    });
    const vida = () => (fixture.componentInstance as unknown as {
      regras: () => { atributoVidaId: number | null };
    }).regras().atributoVidaId;
    await clicar('Aumentar Atributo 1');
    expect(vida()).toBe(11);
  });

  it('teto 10, base 6, nível 3: aceita 1 ponto e trava', async () => {
    const { clicar } = await montar({ teto: 10 });
    await clicar('Aumentar Atributo 1');
    expect(botao('Aumentar Atributo 1').disabled).toBe(true);
    expect(screen.getByText('Atributos (2)')).toBeTruthy();
  });

  it('grava só id, base e nivel do que mudou', async () => {
    const { clicar, fichasApi, salva, fechado } = await montar({
      atributos: [
        { base: 6, nivel: 3, outros: -3 },
        { base: 2, nivel: 0 },
      ],
    });
    await clicar('Aumentar Atributo 1');
    await clicar('Concluir');
    expect(fichasApi.atualizarAtributos).toHaveBeenCalledWith(42, [{ atributoConfigId: 10, base: 6, nivel: 4 }]);
    expect(salva).toHaveBeenCalled();
    expect(fechado).toHaveBeenCalled();
  });

  it('avança para aptidões e grava só id e base', async () => {
    // Sem tipos a lista é plana: o acordeão não abre no jsdom
    const { clicar, fichasApi } = await montar({ pontos: [3, 2, 0], semTipos: true });
    await clicar('Salvar e avançar');
    expect(fichasApi.atualizarAtributos).not.toHaveBeenCalled();
    await clicar('Aumentar Atletismo');
    await clicar('Concluir');
    expect(fichasApi.atualizarAptidoes).toHaveBeenCalledWith(42, [{ aptidaoConfigId: 20, base: 2 }]);
  });

  it('aberto para retirar pontos não fala em subida de nível nem numera um passo só', async () => {
    const { fixture } = await montar({ ajuste: true, pontos: [-3, 0, 0] });
    expect(screen.getByText('Ajustar pontos de Aria')).toBeTruthy();
    expect(screen.queryByText(/chegou ao nível/)).toBeNull();
    expect((fixture.nativeElement as HTMLElement).ownerDocument.querySelector('p-stepper')).toBeNull();
  });

  it('só mostra os passos com pontos, numerados a partir de 1', async () => {
    await montar({ pontos: [0, 2, 1] });
    expect(screen.queryByText(/^Atributos/)).toBeNull();
    expect(screen.getByText('Aptidões (2)')).toBeTruthy();
    expect(screen.getByText('Vantagens (1)')).toBeTruthy();
    expect(document.querySelector('.p-step-number')?.textContent?.trim()).toBe('1');
  });

  it('erro ao salvar mantém o passo e os valores', async () => {
    const { clicar, salva, fechado } = await montar({ erroAoSalvar: true, teto: 10 });
    await clicar('Aumentar Atributo 1');
    await clicar('Concluir');
    expect(botao('Tentar novamente').disabled).toBe(false);
    expect(screen.getByText('Atributos (2)')).toBeTruthy();
    expect(salva).not.toHaveBeenCalled();
    expect(fechado).not.toHaveBeenCalled();
  });

  it('saldo negativo: avisa e só deixa diminuir', async () => {
    const { clicar, fichasApi } = await montar({ pontos: [-2, 0, 0] });
    expect(screen.getByTestId('saldo').textContent).toContain('2 a mais');
    expect(document.body.textContent).toContain('Tire 2 pontos de atributo.');
    expect(botao('Aumentar Atributo 1').disabled).toBe(true);
    await clicar('Diminuir Atributo 1');
    await clicar('Diminuir Atributo 1');
    await clicar('Diminuir Atributo 1');
    await clicar('Diminuir Atributo 1');
    await clicar('Concluir');
    expect(fichasApi.atualizarAtributos).toHaveBeenCalledWith(42, [{ atributoConfigId: 10, base: 5, nivel: 0 }]);
  });

  it('"Depois" sem mudança fecha sem perguntar e avisa que os pontos ficam', async () => {
    const { clicar, fechado, toast, confirmacoes } = await montar();
    await clicar('Depois');
    expect(confirmacoes).toHaveLength(0);
    expect(toast.info).toHaveBeenCalledWith('Os pontos ficam guardados. Você distribui quando quiser.');
    expect(fechado).toHaveBeenCalled();
  });

  it('"Depois" com mudança pergunta antes de descartar', async () => {
    const { clicar, fechado, confirmacoes } = await montar();
    await clicar('Aumentar Atributo 1');
    await clicar('Depois');
    expect(confirmacoes[0].header).toBe('Descartar a distribuição?');
    expect(fechado).not.toHaveBeenCalled();
    confirmacoes[0].accept!();
    expect(fechado).toHaveBeenCalled();
  });

  it('sem pontos em nada diz que não há o que distribuir', async () => {
    const { clicar, fechado } = await montar({ pontos: [0, 0, 0] });
    expect(screen.getByText('Nível 2! Nada para distribuir desta vez.')).toBeTruthy();
    await clicar('Fechar');
    expect(fechado).toHaveBeenCalled();
  });

  it('jogo sem níveis: fecha e diz por quê', async () => {
    const { fechado, toast } = await montar({ niveis: [] });
    expect(fechado).toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('Este jogo não tem níveis configurados. Peça ao Mestre para cadastrá-los.');
  });

  it('mostra a vida e a essência mudando', async () => {
    const { clicar } = await montar();
    await clicar('Aumentar Atributo 1');
    expect(screen.getByTestId('efeito').textContent).toContain('Vida máxima 16 → 17');
  });

  it('com a vida cortada em zero, a prévia parte do bruto do resumo', async () => {
    const { clicar } = await montar({ vidaBruta: -20 });
    await clicar('Aumentar Atributo 1');
    expect(screen.queryByTestId('efeito')?.textContent ?? '').not.toContain('Vida máxima');
  });

  it('Voltar e "Salvar e avançar" nos atributos grava as aptidões pendentes e não manda lista vazia', async () => {
    const { clicar, fichasApi } = await montar({ pontos: [3, 2, 0], semTipos: true });
    await clicar('Salvar e avançar');
    await clicar('Aumentar Atletismo');
    await clicar('Voltar');
    await clicar('Salvar e avançar');
    expect(fichasApi.atualizarAtributos).not.toHaveBeenCalled();
    expect(fichasApi.atualizarAptidoes).toHaveBeenCalledWith(42, [{ aptidaoConfigId: 20, base: 2 }]);
  });

  it('se só as aptidões falharem, a distribuição delas continua na tela', async () => {
    const { clicar, fichasApi, salva } = await montar({ pontos: [3, 2, 0], semTipos: true });
    fichasApi.atualizarAptidoes.mockImplementation(() => throwError(() => new Error('rede')));
    await clicar('Salvar e avançar');
    await clicar('Aumentar Atletismo');
    await clicar('Voltar');
    await clicar('Aumentar Atributo 1');
    await clicar('Salvar e avançar');
    expect(fichasApi.atualizarAtributos).toHaveBeenCalled();
    expect(salva).toHaveBeenCalled();
    expect(botao('Tentar novamente')).toBeTruthy();
    expect(screen.getByText('Aptidões (1)')).toBeTruthy();
  });

  const fechar = () => document.querySelector('.p-dialog-close-button');

  it('gravando: sem X, sem Esc e "Depois" travado', async () => {
    const { clicar, fichasApi, atualizar, confirmacoes, fechado } = await montar();
    fichasApi.atualizarAtributos.mockImplementation(() => new Subject<never[]>());
    await clicar('Aumentar Atributo 1');
    await clicar('Concluir');
    expect(fechar()).toBeNull();
    expect(botao('Depois').disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    await atualizar();
    expect(confirmacoes).toHaveLength(0);
    expect(fechado).not.toHaveBeenCalled();
  });

  it('comprando: sem X nem Esc', async () => {
    const { fixture, atualizar, fechado } = await montar({ pontos: [0, 0, 2] });
    expect(fechar()).toBeTruthy();
    const passo = fixture.debugElement.query((el) => el.componentInstance instanceof VantagensFalsas);
    (passo.componentInstance as VantagensFalsas).comprando.emit(true);
    await atualizar();
    expect(fechar()).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await atualizar();
    expect(fechado).not.toHaveBeenCalled();
  });

  it.each([
    ['atributos', [3, 0, 0] as [number, number, number]],
    ['aptidões', [0, 2, 0] as [number, number, number]],
  ])('o saldo de %s fica preso no topo enquanto a lista rola', async (_passo, pontos) => {
    await montar({ pontos, semTipos: true });
    const saldo = screen.getByTestId('saldo').closest('app-barra-saldo')!;
    expect(getComputedStyle(saldo).position).toBe('sticky');
  });

  it('sem estar devendo, não deixa baixar o que já está gravado', async () => {
    await montar();
    expect(botao('Diminuir Atributo 1').disabled).toBe(true);
  });

  it('depois de salvar, relê os saldos e os valores', async () => {
    const { clicar, fichasApi } = await montar({ pontos: [3, 2, 0], semTipos: true });
    await clicar('Aumentar Atributo 1');
    await clicar('Salvar e avançar');
    expect(fichasApi.getFichaResumo).toHaveBeenCalledTimes(2);
    expect(fichasApi.previewFicha).toHaveBeenCalledTimes(2);
    expect(fichasApi.getAptidoes).toHaveBeenCalledTimes(2);
  });

  it('"Continuar editando" no descarte reabre o diálogo com a distribuição', async () => {
    const { clicar, atualizar, confirmacoes, fechado } = await montar();
    await clicar('Aumentar Atributo 1');
    fireEvent.click(fechar()!);
    await atualizar();
    confirmacoes[0].reject!();
    await atualizar();
    await vi.waitFor(() => expect(screen.getByText('Atributos (2)')).toBeTruthy());
    expect(botao('Concluir')).toBeTruthy();
    expect(fechado).not.toHaveBeenCalled();
  });

  it('comprar no diálogo avisa o pai e atualiza o saldo', async () => {
    const { fixture, atualizar, salva } = await montar({ pontos: [0, 0, 2] });
    const passo = fixture.debugElement.query((el) => el.componentInstance instanceof VantagensFalsas);
    (passo.componentInstance as VantagensFalsas).pontosAtualizados.emit(1);
    await atualizar();
    expect(salva).toHaveBeenCalled();
    expect(screen.getByText('Vantagens (1)')).toBeTruthy();
  });

  it('NPC passa pelos três passos mesmo sem pontos', async () => {
    await montar({ npc: true, semLimite: true, pontos: [0, 0, 0] });
    expect(screen.getByText('Atributos')).toBeTruthy();
    expect(screen.getByText('Aptidões')).toBeTruthy();
    expect(screen.getByText('Vantagens')).toBeTruthy();
  });

  it('(FE-206) NPC com a trava não aumenta sem ponto; sem limite, aumenta', async () => {
    await montar({ npc: true, semLimite: false, pontos: [0, 0, 0], teto: 10 });
    expect(botao('Aumentar Atributo 1').disabled).toBe(true);
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    await montar({ npc: true, semLimite: true, pontos: [0, 0, 0], teto: 10 });
    expect(botao('Aumentar Atributo 1').disabled).toBe(false);
  });
});

describe('Subir de nível: passos, efeito e recuperação', () => {
  const efeito = () => screen.getByTestId('efeito').textContent!.trim();
  const NAO_SOBEM = 'A vida e a essência que você tem agora não sobem junto.';

  it('no celular, "Passo 1 de 2" e barra no lugar do stepper', async () => {
    const { clicar } = await montar({ celular: true, pontos: [3, 2, 0] });
    expect(document.querySelector('p-stepper')).toBeNull();
    expect(screen.getByText('Passo 1 de 2: Atributos (3)')).toBeTruthy();
    expect(document.querySelector('p-progressbar')?.getAttribute('aria-hidden')).toBe('true');
    await clicar('Salvar e avançar');
    expect(screen.getByText('Passo 2 de 2: Aptidões (2)')).toBeTruthy();
  });

  it('no computador, o stepper como antes', async () => {
    await montar({ pontos: [3, 2, 0] });
    expect(document.querySelector('p-stepper')).toBeTruthy();
    expect(screen.queryByText(/^Passo 1 de/)).toBeNull();
  });

  it('diz os máximos, e só avisa que o atual não sobe quando algum mudou', async () => {
    const { clicar } = await montar();
    expect(screen.queryByTestId('efeito')).toBeNull();
    expect(screen.queryByText(NAO_SOBEM)).toBeNull();
    await clicar('Aumentar Atributo 1');
    expect(screen.getByText(NAO_SOBEM)).toBeTruthy();
  });

  it('sem essência no jogo, só fala de vida', async () => {
    const { clicar } = await montar({ semEssencia: true });
    await clicar('Aumentar Atributo 1');
    expect(efeito()).toBe('Vida máxima 16 → 17');
    expect(screen.getByText('A vida que você tem agora não sobe junto.')).toBeTruthy();
  });

  it('para o Mestre, "que ele tem agora"', async () => {
    const { clicar } = await montar({ mestre: true });
    await clicar('Aumentar Atributo 1');
    expect(screen.getByText('A vida e a essência que ele tem agora não sobem junto.')).toBeTruthy();
  });

  it('ímpeto com vírgula e sinal de menos', async () => {
    const { fixture, atualizar } = await montar();
    const comp = fixture.componentInstance as unknown as {
      inicio: { update: (f: (i: { snapshot: { atributos: object[] } }) => unknown) => void };
    };
    comp.inicio.update((i) => ({
      ...i,
      snapshot: { ...i.snapshot, atributos: i.snapshot.atributos.map((a) => ({ ...a, impeto: -0.3 })) },
    }));
    await atualizar();
    expect(efeito()).toContain('Ímpeto de Atributo 1 −0,3 → 0');
  });

  it('cheio, diz só que encheu, sem a linha "Agora" nem o aviso, também ao distribuir', async () => {
    const { clicar } = await montar({ recupera: true });
    expect(screen.getByText('Vida e essência cheias')).toBeTruthy();
    expect(screen.queryByText(/^Agora:/)).toBeNull();
    await clicar('Aumentar Atributo 1');
    expect(screen.getByText('Vida e essência cheias')).toBeTruthy();
    expect(screen.queryByText(/^Agora:/)).toBeNull();
    expect(screen.queryByText(NAO_SOBEM)).toBeNull();
  });

  it('levou dano depois de subir: não diz cheias, e o "Agora" soma o ganho', async () => {
    const { clicar } = await montar({ recupera: true, atual: [10, 4] });
    expect(screen.queryByText(/cheias?$/)).toBeNull();
    await clicar('Aumentar Atributo 1');
    expect(screen.getByText('Agora: vida 11 de 17 · essência 5 de 5')).toBeTruthy();
    await clicar('Diminuir Atributo 1');
    expect(screen.getByText('Agora: vida 10 de 16 · essência 4 de 4')).toBeTruthy();
  });

  it('com a regra ligada e sem essência, só vida', async () => {
    await montar({ recupera: true, semEssencia: true });
    expect(screen.getByText('Vida cheia')).toBeTruthy();
  });

  it.each([
    ['o servidor diz que não somam', false as const],
    ['o servidor antigo não diz', 'ausente' as const],
  ])('regra ligada, mas %s: não promete, e avisa que o atual não sobe', async (_caso, somam) => {
    const { clicar } = await montar({ recupera: true, somam });
    expect(screen.queryByText(/cheias?$/)).toBeNull();
    await clicar('Aumentar Atributo 1');
    expect(screen.queryByText(/^Agora:/)).toBeNull();
    expect(screen.getByText(NAO_SOBEM)).toBeTruthy();
  });

  it.each([
    ['atributo', [-2, 0, 0] as [number, number, number]],
    ['aptidão', [0, -1, 0] as [number, number, number]],
  ])('com pontos de %s a retirar, não prevê o atual', async (_tipo, pontos) => {
    await montar({ recupera: true, pontos, atual: [10, 4] });
    expect(screen.queryByTestId('efeito')).toBeNull();
    expect(screen.queryByText(/^Agora:/)).toBeNull();
    expect(screen.queryByText(/cheias?$/)).toBeNull();
    expect(screen.queryByText(NAO_SOBEM)).toBeNull();
  });

  it('nada para distribuir: ainda diz que encheu', async () => {
    await montar({ recupera: true, pontos: [0, 0, 0] });
    expect(screen.getByText('Vida e essência cheias')).toBeTruthy();
  });
});

describe('LevelUpDialogComponent com exigência', () => {
  const falta = (atendido: boolean) => [
    { alternativas: [{ texto: 'Agilidade 10', tem: 7, atendido, aptidaoConfigId: null, minimo: null }] },
  ];

  it('quem não cumpre não aumenta, e vê o motivo', async () => {
    await montar({ semTipos: true, pontos: [0, 3, 0], requisitos: () => falta(false) });

    expect(botao('Aumentar Atletismo').disabled).toBe(true);
    expect(screen.getByText(/Requer Agilidade 10 \(tem 7\)\./)).toBeTruthy();
  });

  it('o que gravar os atributos liberou já aparece no passo seguinte', async () => {
    let cumpre = false;
    const t = await montar({ semTipos: true, pontos: [3, 3, 0], requisitos: () => falta(cumpre) });
    cumpre = true;

    await t.clicar('Aumentar Atributo 1');
    await t.clicar('Salvar e avançar');

    expect(botao('Aumentar Atletismo').disabled).toBe(false);
  });

  it('aumentada antes de a condição sumir, não envia e diz o que fazer', async () => {
    let cumpre = true;
    const t = await montar({ semTipos: true, pontos: [0, 3, 0], requisitos: () => falta(cumpre) });
    await t.clicar('Aumentar Atletismo');
    cumpre = false;
    (t.fixture.componentInstance as unknown as { aoComprar(n: number): void }).aoComprar(0);
    await t.atualizar();

    await t.clicar('Concluir');

    expect(t.fichasApi.atualizarAptidoes).not.toHaveBeenCalled();
    expect(screen.getByText(/Atletismo: requer Agilidade 10 \(tem 7\)\. Tire os pontos/)).toBeTruthy();
  });

  it('o Mestre passa', async () => {
    await montar({ semTipos: true, pontos: [0, 3, 0], requisitos: () => falta(false), ehMestre: true });

    expect(botao('Aumentar Atletismo').disabled).toBe(false);
  });
});

describe('LevelUpDialogComponent: exigência desfeita e volta aos Atributos', () => {
  it('avança sem mandar as aptidões, para consertar no passo delas', async () => {
    const t = await montar({ semTipos: true, pontos: [3, 3, 0], segunda: true });
    await t.clicar('Aumentar Atributo 1');
    await t.clicar('Salvar e avançar');
    await t.clicar('Aumentar Atletismo');
    await t.clicar('Aumentar Magia');
    await t.clicar('Diminuir Atletismo');
    await t.clicar('Concluir');
    expect(screen.getByText(/Magia: requer Atletismo 2/)).toBeTruthy();
    await t.clicar('Voltar');
    expect(screen.queryByText(/Magia: requer/)).toBeNull();

    await t.clicar(/avançar/i);

    expect(screen.queryByRole('button', { name: 'Aumentar Magia' })).toBeTruthy();
    expect(t.fichasApi.atualizarAptidoes).not.toHaveBeenCalled();
  });
});
