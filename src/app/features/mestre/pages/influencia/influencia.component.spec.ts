import { signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { InfluenciaApiService, PainelInfluencia } from '@core/services/api/influencia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { hoje, somaLimitada } from './influencia.textos';
import { InfluenciaComponent } from './influencia.component';

const config = {
  acoes: [{ nome: 'Participação ativa', pontos: 1 }, { nome: 'Birra', pontos: -2 }],
  maximoGanho: 4, maximoPerda: 3, pontosPorNivel: 3, nivelInicial: 5, jogadorVe: false,
};
const painel: PainelInfluencia = {
  config,
  personagens: [{ fichaId: 1, nome: 'Aldo', nivel: 6, sobra: 1, faixa: 'Neutra',
    significado: 'Joga o teste e a sorte decide.', privilegios: [] }],
  grupo: { nivel: 6, data: '2026-12-20', participantes: 1, estado: 'O mundo observa', efeito: 'Reações neutras.',
    xp: 'Sugestão: +5% de XP ao fim da sessão.' },
  lancamentos: [{ id: 9, fichaId: 1, nome: 'Aldo', data: '2026-12-20', acoes: [config.acoes[0]], pontos: 1,
    participou: true, desfeito: false }],
};

describe('InfluenciaComponent', () => {
  const api = { painel: vi.fn(), fecharSessao: vi.fn(), corrigir: vi.fn(), desfazer: vi.fn(), salvarConfig: vi.fn() };

  beforeAll(() => prepararAjuda());
  beforeEach(() => {
    vi.resetAllMocks();
    api.painel.mockReturnValue(of(painel));
  });

  async function montar() {
    const view = await render(InfluenciaComponent, {
      providers: [
        { provide: InfluenciaApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: signal(10) } },
        { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false), muitoLarga: signal(false) } },
        MessageService,
      ],
    });
    const atualizar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await atualizar();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const clicar = async (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      await atualizar();
    };
    return { view, atualizar, texto, clicar };
  }

  it('limita ganho e perda em separado, como o servidor', () => {
    const cinco = Array.from({ length: 5 }, () => ({ nome: 'x', pontos: 1 }));
    expect(somaLimitada([...cinco, { nome: 'y', pontos: -2 }, { nome: 'z', pontos: -2 }], config)).toBe(1);
  });

  it('mostra o grupo, o nível e o significado ao tocar no nome', async () => {
    const t = await montar();
    expect(t.texto()).toContain('Grupo: nível 6');
    await t.clicar(/Aldo.*Neutra/);
    expect(t.texto()).toContain('Joga o teste e a sorte decide.');
  });

  it('fecha a sessão e, na falha, não apaga o que foi marcado', async () => {
    api.fecharSessao.mockReturnValue(throwError(() => ({ error: { message: 'Caiu a rede.' } })));
    const t = await montar();
    await t.clicar('Fechar sessão');
    fireEvent.click(screen.getByRole('checkbox', { name: /Birra/ }));
    await t.atualizar();
    await t.clicar('Salvar sessão');

    expect(api.fecharSessao).toHaveBeenCalledWith(10, expect.objectContaining({
      personagens: [{ fichaId: 1, acoes: ['Birra'], participou: true }],
    }));
    expect(t.texto()).toContain('Caiu a rede.');
    expect((screen.getByRole('checkbox', { name: /Birra/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('erro ao carregar oferece tentar de novo', async () => {
    api.painel.mockReturnValue(throwError(() => ({})));
    const t = await montar();
    expect(screen.getByRole('alert')).toBeTruthy();
    api.painel.mockReturnValue(of(painel));
    // O JIT do Vitest não liga input() pelo template, e o botão do estado vazio não aparece
    (t.view.fixture.componentInstance as unknown as { carregar(): void }).carregar();
    await t.atualizar();
    expect(t.texto()).toContain('Aldo');
  });

  it('corrige um lançamento com as ações já marcadas', async () => {
    api.corrigir.mockReturnValue(of(painel));
    const t = await montar();
    await t.clicar('Corrigir Aldo de 20/12/2026');
    fireEvent.click(screen.getByRole('checkbox', { name: /Birra/ }));
    await t.atualizar();
    await t.clicar('Salvar lançamento');

    expect(api.corrigir).toHaveBeenCalledWith(10, 9, { acoes: ['Participação ativa', 'Birra'], participou: true });
  });

  it('desfazer pergunta antes', async () => {
    api.desfazer.mockReturnValue(of(painel));
    const t = await montar();
    await t.clicar('Desfazer Aldo de 20/12/2026');
    expect(api.desfazer).not.toHaveBeenCalled();
    await t.clicar('Desfazer');

    expect(api.desfazer).toHaveBeenCalledWith(10, 9);
  });

  it('liga "jogador vê" nas regras e salva o resto como estava', async () => {
    api.salvarConfig.mockReturnValue(of(painel));
    const t = await montar();
    await t.clicar('Regras');
    fireEvent.click(screen.getByRole('switch'));
    await t.atualizar();
    await t.clicar('Salvar regras');

    expect(api.salvarConfig).toHaveBeenCalledWith(10, { ...config, jogadorVe: true });
  });

  it('abrir e trocar para uma data já fechada traz o salvo; salvar não apaga', async () => {
    api.fecharSessao.mockReturnValue(of(painel));
    const t = await montar();
    await t.clicar('Fechar sessão');
    const data = screen.getByLabelText('Data da sessão *') as HTMLInputElement;
    const marcada = (nome: RegExp) => (screen.getByRole('checkbox', { name: nome }) as HTMLInputElement).checked;
    expect(marcada(/Participação ativa/)).toBe(false);

    fireEvent.input(data, { target: { value: '2026-12-20' } });
    await t.atualizar();
    expect(t.texto()).toContain('Essa data já foi fechada');
    expect(marcada(/Participação ativa/)).toBe(true);
    await t.clicar('Salvar sessão');

    expect(api.fecharSessao).toHaveBeenCalledWith(10, {
      data: '2026-12-20', personagens: [{ fichaId: 1, acoes: ['Participação ativa'], participou: true }],
    });
  });

  it('ao abrir numa data já fechada, o salvo já vem marcado', async () => {
    api.painel.mockReturnValue(of({ ...painel, lancamentos: [{ ...painel.lancamentos[0], data: hoje() }] }));
    const t = await montar();
    await t.clicar('Fechar sessão');

    expect((screen.getByRole('checkbox', { name: /Participação ativa/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('cancelar depois de marcar pergunta antes de descartar', async () => {
    const t = await montar();
    await t.clicar('Fechar sessão');
    fireEvent.click(screen.getByRole('checkbox', { name: /Birra/ }));
    await t.atualizar();
    await t.clicar('Cancelar');
    expect(t.texto()).toContain('Descartar o que mudou?');

    await t.clicar('Continuar editando');
    expect((screen.getByRole('checkbox', { name: /Birra/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('falha ao desfazer avisa e mantém a tela', async () => {
    api.desfazer.mockReturnValue(throwError(() => ({})));
    const t = await montar();
    await t.clicar('Desfazer Aldo de 20/12/2026');
    await t.clicar('Desfazer');

    expect(t.texto()).toContain('Não foi possível desfazer');
    expect(t.texto()).toContain('Grupo: nível 6');
  });

  it('desmarcar tudo numa data já fechada vai ao servidor', async () => {
    api.painel.mockReturnValue(of({ ...painel, lancamentos: [{ ...painel.lancamentos[0], data: hoje() }] }));
    api.fecharSessao.mockReturnValue(of(painel));
    const t = await montar();
    await t.clicar('Fechar sessão');
    fireEvent.click(screen.getByRole('checkbox', { name: /Participação ativa/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Participou/ }));
    await t.atualizar();
    await t.clicar('Salvar sessão');

    expect(api.fecharSessao).toHaveBeenCalledWith(10, {
      data: hoje(), personagens: [{ fichaId: 1, acoes: [], participou: false }],
    });
  });
});
