import { TestBed } from '@angular/core/testing';
import { signal, SimpleChange } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SessaoApiService, SessaoDoJogo } from '@core/services/api/sessao-api.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { PainelSessaoComponent } from './painel-sessao.component';

const sobra = (fichaId: number, nome: string, dadoNome: string, quantidade: number) =>
  ({ fichaId, nome, dadoNome, quantidade });
const sessao = (p: Partial<SessaoDoJogo> = {}): SessaoDoJogo => ({
  atual: 4, perdeNoFim: true, ultima: null, sobras: [sobra(1, 'Kael', 'd6', 2)], ...p,
});
const ultima = { id: 4, criadoEm: '2026-12-18T23:40:00' };

describe('PainelSessaoComponent', () => {
  const api = { buscar: vi.fn(), encerrar: vi.fn(), reabrir: vi.fn() };
  let canal = new Subject<void>();

  beforeAll(() => prepararAjuda());
  beforeEach(() => {
    vi.resetAllMocks();
    canal = new Subject<void>();
    api.encerrar.mockReturnValue(of(sessao({ atual: 5, sobras: [], ultima: { ...ultima, id: 5 } })));
    api.reabrir.mockReturnValue(of(sessao()));
  });
  afterEach(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }));

  async function montar(lida: SessaoDoJogo | 'falha' = sessao()) {
    api.buscar.mockReturnValue(lida === 'falha' ? throwError(() => ({ status: 500 })) : of(lida));
    const view = await render(PainelSessaoComponent, {
      detectChangesOnRender: false,
      providers: [
        { provide: SessaoApiService, useValue: api },
        { provide: TempoRealService, useValue: { fichasDoJogo: () => canal } },
        MessageService,
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
    });
    const c = view.fixture.componentInstance;
    c.jogoId = 10;
    const atualizar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    c.abrir();
    await atualizar();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const botao = (nome: string) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;
    const clicar = async (nome: string) => {
      fireEvent.click(botao(nome));
      await atualizar();
    };
    return { view, c, atualizar, texto, botao, clicar };
  }

  it('lista o que se perde e encerrar envia o "atual" lido', async () => {
    const t = await montar();
    expect(api.buscar).toHaveBeenCalledWith(10);
    expect(t.texto()).toContain('Estas prospecções se perdem:');
    expect(t.texto()).toContain('Kael');
    expect(t.texto()).toContain('2 d6');
    expect(t.texto()).toContain('O que você deu à mão continua com eles.');

    await t.clicar('Encerrar sessão');

    expect(api.encerrar).toHaveBeenCalledExactlyOnceWith(10, 4);
    expect(t.texto()).toContain('Sessão encerrada.');
  });

  it('relê quando chega mudança pelo tempo real, e só com o diálogo aberto', async () => {
    const t = await montar();
    api.buscar.mockReturnValue(of(sessao({ sobras: [sobra(1, 'Kael', 'd6', 3)] })));

    canal.next();
    await t.atualizar();
    expect(t.texto()).toContain('3 d6');

    api.buscar.mockReturnValue(throwError(() => ({ status: 500 })));
    canal.next();
    await t.atualizar();
    expect(t.texto()).toContain('3 d6');

    await t.clicar('Cancelar');
    api.buscar.mockClear();
    canal.next();
    expect(api.buscar).not.toHaveBeenCalled();
  });

  it('mais de um dado por pessoa vira uma linha', async () => {
    const t = await montar(sessao({ sobras: [sobra(2, 'Lia', 'd4', 1), sobra(2, 'Lia', 'd6', 1)] }));
    expect(t.texto()).toContain('1 d4 e 1 d6');
    expect(t.texto().match(/Lia/g)).toHaveLength(1);
  });

  it.each([
    ['o jogo não perde', { perdeNoFim: false }, 'Nada se perde neste jogo.'],
    ['ninguém tem sobra', { sobras: [] }, 'Ninguém tem prospecção sobrando.'],
  ])('%s', async (_, parte: Partial<SessaoDoJogo>, frase) => {
    const t = await montar(sessao(parte));
    expect(t.texto()).toContain(`${frase} A conta de quantas cada um ganhou volta a zero.`);
    expect(t.texto()).not.toContain('se perdem');
  });

  it('leitura que falhou não encerra às cegas', async () => {
    const t = await montar('falha');
    expect(t.botao('Encerrar sessão').disabled).toBe(true);
    api.buscar.mockReturnValue(of(sessao()));
    await t.clicar('Tentar novamente');
    expect(t.botao('Encerrar sessão').disabled).toBe(false);
  });

  it('clique duplo envia uma vez', async () => {
    api.encerrar.mockReturnValue(new Subject());
    const t = await montar();
    t.c['encerrar']();
    t.c['encerrar']();
    expect(api.encerrar).toHaveBeenCalledTimes(1);
  });

  it('sem conexão: desligado e diz por quê', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const t = await montar(sessao({ ultima }));
    expect(t.botao('Encerrar sessão').disabled).toBe(true);
    expect(t.botao('Desfazer').disabled).toBe(true);
    expect(t.texto()).toContain('Sem conexão');
  });

  it('"Desfazer" no aviso reabre sem perguntar', async () => {
    const t = await montar();
    await t.clicar('Encerrar sessão');
    await t.clicar('Desfazer');
    expect(api.reabrir).toHaveBeenCalledExactlyOnceWith(10, 5);
    expect(t.texto()).toContain('Sessão reaberta.');
  });

  it('desfeito, o aviso sai fixo: o "mouse saiu" do p-toast não o traz de volta (FE-232)', async () => {
    const t = await montar();
    const mensagens = TestBed.inject(MessageService);
    const add = vi.spyOn(mensagens, 'add');
    await t.clicar('Encerrar sessão');
    const aviso = add.mock.calls[0][0];
    expect(aviso.sticky).toBeFalsy();
    let fixoAoTirar: boolean | undefined;
    vi.spyOn(mensagens, 'clear').mockImplementation(() => (fixoAoTirar = aviso.sticky));

    await t.clicar('Desfazer');

    expect(fixoAoTirar).toBe(true);
  });

  it('"Desfazer" no diálogo pergunta antes', async () => {
    const t = await montar(sessao({ ultima }));
    expect(t.texto()).toContain('Última encerrada: 18/12 23:40.');
    const servico = t.view.fixture.debugElement.injector.get(ConfirmationService);
    const pergunta: { atual?: Confirmation } = {};
    vi.spyOn(servico, 'confirm').mockImplementation((p) => { pergunta.atual = p; return servico; });

    await t.clicar('Desfazer');
    expect(api.reabrir).not.toHaveBeenCalled();
    expect(pergunta.atual!.message)
      .toBe('Reabrir a sessão de 18/12? As prospecções daquele dia voltam e somam com as de agora.');
    pergunta.atual!.accept!();
    await t.atualizar();

    expect(api.reabrir).toHaveBeenCalledExactlyOnceWith(10, 4);
    expect(t.texto()).toContain('Sessão reaberta.');
  });

  it('troca de jogo com o diálogo aberto fecha e ignora a resposta', async () => {
    const resposta = new Subject<SessaoDoJogo>();
    api.encerrar.mockReturnValue(resposta);
    const t = await montar();
    t.c['encerrar']();
    t.c.jogoId = 11;
    t.c.ngOnChanges({ jogoId: new SimpleChange(10, 11, false) });
    resposta.next(sessao({ atual: 5, ultima: { ...ultima, id: 5 } }));
    await t.atualizar();

    expect(t.c['aberto']()).toBe(false);
    expect(t.texto()).not.toContain('Sessão encerrada.');
  });

  it('resposta que não avançou não é sucesso: mostra a sessão nova, sem "Desfazer" no aviso', async () => {
    api.encerrar.mockReturnValue(of(sessao({ atual: 3, ultima: { ...ultima, id: 3 }, sobras: [sobra(2, 'Lia', 'd4', 1)] })));
    const t = await montar();
    await t.clicar('Encerrar sessão');

    expect(t.texto()).toContain('A sessão mudou em outro aparelho. Confira e encerre de novo.');
    expect(t.texto()).toContain('Lia');
    expect(t.texto()).not.toContain('Sessão encerrada.');
    expect(t.c['aberto']()).toBe(true);
  });

  it('falha depois de "Cancelar" aparece no aviso', async () => {
    const resposta = new Subject<SessaoDoJogo>();
    api.encerrar.mockReturnValue(resposta);
    const t = await montar();
    t.c['encerrar']();
    t.c['fechar']();
    resposta.error({ status: 500 });
    await t.atualizar();

    expect(t.texto()).toContain('Não foi possível encerrar. Tente de novo.');
  });

  it('recusa ao reabrir pelo diálogo relê a sessão', async () => {
    api.reabrir.mockReturnValue(throwError(() => ({ error: { message: 'Só dá para desfazer a última sessão encerrada.' } })));
    const t = await montar(sessao({ ultima }));
    t.c['reabrir'](4);
    await t.atualizar();

    expect(api.buscar).toHaveBeenCalledTimes(2);
    expect(t.texto()).toContain('Só dá para desfazer a última sessão encerrada.');
  });
});
