/** O Mestre anota a etapa. Os inputs vão direto no sinal porque o Vitest (JIT) não liga input(). */
import { signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FichaResumo } from '@core/models/ficha.model';
import { Escada, EscadaApiService } from '@core/services/api/escada-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { AnotarRenascimentoDialogComponent } from './anotar-renascimento-dialog.component';

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

const etapas = (nome: string) =>
  Array.from({ length: 5 }, (_, i) => ({ dado: { id: i + 1, nome: i === 1 ? 'd6' : nome, faces: 6 }, maximo: 6 }));
const escada: Escada = {
  renascimento: etapas('d8'), ascensao: etapas('d4'), padrao: true,
  gloriaPorCiclo: 10, gloriaParaAscender: 10, ganhaCom20: true, perdeNoFim: true,
};

interface Opcoes {
  renascimentos?: number;
  ascensoes?: number;
  gloria?: FichaResumo['gloria'];
  essencia?: number | null;
  escadaFalha?: boolean;
}
const gloria = (noCiclo: number, paraAscender = 10) => ({ noCiclo, maximo: 10, paraAscender, total: noCiclo });

describe('AnotarRenascimentoDialogComponent', () => {
  const api = { anotarRenascimentos: vi.fn() };
  const escadaApi = { buscar: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    api.anotarRenascimentos.mockReturnValue(of({}));
  });
  afterEach(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }));

  async function montar(o: Opcoes = {}) {
    const { renascimentos = 5, ascensoes = 1, gloria: g = gloria(4), essencia = 20, escadaFalha = false } = o;
    escadaApi.buscar.mockReturnValue(escadaFalha ? throwError(() => new Error('x')) : of(escada));
    const view = await render(AnotarRenascimentoDialogComponent, {
      detectChangesOnRender: false,
      providers: [
        { provide: FichasApiService, useValue: api },
        { provide: EscadaApiService, useValue: escadaApi },
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
    });
    const c = view.fixture.componentInstance;
    setSignalInput(c, 'fichaId', 3);
    setSignalInput(c, 'jogoId', 5);
    setSignalInput(c, 'nome', 'Kael');
    setSignalInput(c, 'resumo', {
      renascimento: { renascimentos, ascensoes, limiteRenascimentos: 5, limiteAscensoes: 5 },
      gloria: g, essenciaTotal: essencia, ameacaTotal: 12,
    });
    const salvo = vi.fn();
    const fechado = vi.fn();
    c.salvo.subscribe(salvo);
    c.fechado.subscribe(fechado);
    const atualizar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await atualizar();

    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const salvar = () => screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement;
    const mudar = async (r: number, a: number) => {
      c['renascimentos'].set(r);
      c['ascensoes'].set(a);
      await atualizar();
    };
    const marcar = async () => {
      fireEvent.click(document.querySelector('#etapa-passar')!);
      await atualizar();
    };
    const clicarSalvar = async () => {
      fireEvent.click(salvar());
      await atualizar();
    };
    return { c, atualizar, texto, salvar, mudar, marcar, clicarSalvar, salvo, fechado, view };
  }

  it('1ª para 2ª com 4 de 10: só salva com a caixa, que envia passarPorCima', async () => {
    const t = await montar();
    await t.mudar(5, 2);
    expect(t.texto()).toContain('A 1ª ascensão tem 4 de 10 de Glória.');
    expect(t.texto()).not.toContain('As etapas do meio');
    expect(t.salvar().disabled).toBe(true);

    await t.marcar();
    await t.clicarSalvar();

    expect(api.anotarRenascimentos).toHaveBeenCalledWith(3, { renascimentos: 5, ascensoes: 2, passarPorCima: true });
    expect(t.salvo).toHaveBeenCalled();
  });

  it('com a Glória fechada salva direto, sem o campo', async () => {
    const t = await montar({ gloria: gloria(10) });
    await t.mudar(5, 2);
    expect(t.texto()).not.toContain('de Glória.');
    await t.clicarSalvar();
    expect(api.anotarRenascimentos).toHaveBeenCalledWith(3, { renascimentos: 5, ascensoes: 2 });
  });

  it.each([
    ['0 para a 1ª', { ascensoes: 0 }, 1],
    ['exigência 0', { gloria: gloria(4, 0) }, 2],
  ])('%s: sem aviso', async (_, opcoes: Opcoes, nova) => {
    const t = await montar(opcoes);
    await t.mudar(5, nova);
    expect(t.texto()).not.toContain('Passar mesmo assim');
    expect(t.salvar().disabled).toBe(false);
  });

  it('pular duas: avisa das etapas do meio, mesmo com a atual fechada', async () => {
    const t = await montar({ gloria: gloria(10) });
    await t.mudar(5, 3);
    expect(t.texto()).toContain('As etapas do meio não têm a Glória fechada.');
    expect(t.salvar().disabled).toBe(true);
  });

  it('renascer com 4 de 10 só informa o que fica para trás, e diz o dado do 20', async () => {
    const t = await montar({ renascimentos: 1, ascensoes: 0 });
    await t.mudar(2, 0);
    expect(t.texto()).toContain('Faltaram 6 de Glória neste ciclo. Eles não voltam; o que já ganhou continua.');
    expect(t.texto()).toContain('Com um 20, Kael passa a ganhar d6, até 6 por sessão.');
    expect(t.texto()).toContain('Vida, essência e ameaça sobem 1 cada.');
    expect(t.texto()).toContain('Nível, XP e pontos não mudam aqui.');
    expect(t.texto()).toContain('A ascensão vem depois do 5º renascimento.');
    expect(t.salvar().disabled).toBe(false);
  });

  it.each([
    ['ciclo cheio', 1, 10, null],
    ['Glória sem uso', 0, 0, null],
    ['nada no ciclo, mas já renasceu', 1, 0, 'Faltaram 10 de Glória neste ciclo.'],
    ['primeiro renascimento com Glória dada', 0, 9, 'Faltou 1 de Glória neste ciclo. Ele não volta;'],
  ])('frase da Glória que faltou: %s', async (_, renascimentos, noCiclo, frase) => {
    const t = await montar({ renascimentos, ascensoes: 0, gloria: gloria(noCiclo) });
    await t.mudar(renascimentos + 1, 0);
    if (frase) expect(t.texto()).toContain(frase);
    else expect(t.texto()).not.toContain('de Glória');
  });

  it('ascender diz o dado junto do d20', async () => {
    const t = await montar({ ascensoes: 0 });
    await t.mudar(5, 1);
    expect(t.texto()).toContain('Kael passa a rolar 1 d4 junto do d20.');
  });

  it('voltar atrás: descem, sem aviso de Glória', async () => {
    const t = await montar({ ascensoes: 2 });
    await t.mudar(5, 0);
    expect(t.texto()).toContain('Vida, essência e ameaça descem 2 cada.');
    expect(t.texto()).not.toContain('Passar mesmo assim');
    expect(t.salvar().disabled).toBe(false);
  });

  it('escada que não carregou: sem as frases de dado, salvar continua', async () => {
    const t = await montar({ renascimentos: 1, ascensoes: 0, escadaFalha: true });
    await t.mudar(2, 0);
    expect(t.texto()).not.toContain('Com um 20');
    expect(t.salvar().disabled).toBe(false);
  });

  it('jogo sem essência: não fala dela', async () => {
    const t = await montar({ renascimentos: 1, ascensoes: 0, essencia: null });
    await t.mudar(2, 0);
    expect(t.texto()).toContain('Vida e ameaça sobem 1 cada.');
  });

  it('nada mudou: Salvar desligado; clique duplo envia uma vez', async () => {
    const resposta = new Subject();
    api.anotarRenascimentos.mockReturnValue(resposta);
    const t = await montar({ renascimentos: 1, ascensoes: 0 });
    expect(t.salvar().disabled).toBe(true);
    await t.mudar(2, 0);
    t.c['salvar']();
    t.c['salvar']();
    expect(api.anotarRenascimentos).toHaveBeenCalledTimes(1);
  });

  it('recusa do servidor fica no diálogo; a de Glória mostra a caixa', async () => {
    api.anotarRenascimentos.mockReturnValue(
      throwError(() => ({ status: 422, error: { message: 'A 1ª ascensão tem 8 de 10 de Glória.' } })));
    const t = await montar({ gloria: gloria(10) });
    await t.mudar(5, 2);
    await t.clicarSalvar();
    expect(t.texto()).toContain('A 1ª ascensão tem 8 de 10 de Glória.');
    expect(t.texto()).toContain('Passar mesmo assim');
    expect(t.salvo).not.toHaveBeenCalled();
  });

  it('sem rede: avisa e não envia', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const t = await montar({ renascimentos: 1, ascensoes: 0 });
    await t.mudar(2, 0);
    expect(t.texto()).toContain('Sem conexão');
    expect(t.salvar().disabled).toBe(true);
  });

  it('fechar com mudança pergunta se descarta; sem mudança fecha', async () => {
    const t = await montar({ renascimentos: 1, ascensoes: 0 });
    const servico = t.view.fixture.debugElement.injector.get(ConfirmationService);
    const pergunta: { atual?: Confirmation } = {};
    vi.spyOn(servico, 'confirm').mockImplementation((p) => { pergunta.atual = p; return servico; });
    await t.mudar(2, 0);
    t.c['tentarFechar']();
    expect(t.fechado).not.toHaveBeenCalled();
    pergunta.atual!.accept!();
    expect(t.fechado).toHaveBeenCalled();
  });

  it('não foca o campo ao abrir: no celular subiria o teclado', async () => {
    const t = await montar();
    // A pergunta de descartar também tem um p-dialog: o desta tela é o que leva o título
    const dialogo = t.view.fixture.debugElement.queryAll((e) => e.name === 'p-dialog')
      .find((d) => d.componentInstance.header === 'Renascimento e ascensão')!;
    expect(dialogo.componentInstance.focusOnShow).toBe(false);
  });
});

describe('AnotarRenascimentoDialogComponent: ciclos passados', () => {
  it('"Acertar também os pontos" leva os números escolhidos', async () => {
    const view = await render(AnotarRenascimentoDialogComponent, {
      detectChangesOnRender: false,
      providers: [
        { provide: FichasApiService, useValue: {} },
        { provide: EscadaApiService, useValue: { buscar: () => of(escada) } },
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
    });
    const c = view.fixture.componentInstance;
    setSignalInput(c, 'fichaId', 3);
    setSignalInput(c, 'jogoId', 5);
    setSignalInput(c, 'nome', 'Kael');
    setSignalInput(c, 'resumo', { renascimento: { renascimentos: 3, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5 } });
    view.fixture.detectChanges();
    const acertar = vi.fn();
    c.acertar.subscribe(acertar);

    fireEvent.click(screen.getByRole('button', { name: 'Acertar também os pontos dos ciclos passados' }));

    expect(acertar).toHaveBeenCalledWith({ r: 3, a: 0 });
  });
});

describe('AnotarRenascimentoDialogComponent: 409', () => {
  it('a recusa por conflito destaca o caminho da tela dos pontos', async () => {
    const api = { anotarRenascimentos: () => throwError(() => ({ status: 409, error: { message: 'Já renasceu aqui.' } })) };
    const view = await render(AnotarRenascimentoDialogComponent, {
      detectChangesOnRender: false,
      providers: [
        { provide: FichasApiService, useValue: api },
        { provide: EscadaApiService, useValue: { buscar: () => of(escada) } },
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
    });
    const c = view.fixture.componentInstance;
    setSignalInput(c, 'fichaId', 3);
    setSignalInput(c, 'jogoId', 5);
    setSignalInput(c, 'nome', 'Kael');
    setSignalInput(c, 'resumo', { renascimento: { renascimentos: 3, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5 } });
    view.fixture.detectChanges();
    c['mudar']('renascimentos', 4);
    c['salvar']();

    expect(c['conflito']()).toBe(true);
  });
});
