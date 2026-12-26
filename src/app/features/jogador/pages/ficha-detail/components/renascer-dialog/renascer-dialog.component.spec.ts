/** O Mestre faz renascer. Os inputs vão direto no sinal porque o Vitest (JIT) não liga input(). */
import { HttpErrorResponse } from '@angular/common/http';
import { signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { RenascerDialogComponent } from './renascer-dialog.component';

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

const retrato = (nivel: number, vidaTotal: number, pontos: [number, number, number]) => ({
  nivel, xp: 0, vidaTotal, essenciaTotal: null, ameacaTotal: 5,
  pontosAtributo: pontos[0], pontosAptidao: pontos[1], pontosVantagem: pontos[2],
});
const previa = {
  tipo: 'RENASCIMENTO', numero: 1, limite: 5, atoId: null, dado: { id: 1, nome: 'd4', faces: 4 }, prospeccoes: 4,
  antes: retrato(35, 89, [0, 0, 0]), depois: retrato(1, 16, [3, 6, 9]),
  atributos: [{ atributoConfigId: 7, nome: 'Vigor', baseAntes: 2, nivelAntes: 40, baseDepois: 2, nivelDepois: 0, totalAntes: 44, totalDepois: 4 }],
  companheiros: ['Bu'], encheu: true, avisos: [],
  dadoBase: 6, pontosVantagemGanhos: 20, pontosOutros: 20, pontosOutrosUsados: 0,
};

describe('RenascerDialogComponent', () => {
  const api = { renascer: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    api.renascer.mockReturnValue(of(previa));
  });
  afterEach(() => vi.useRealTimers());

  async function montar(isNpc = false) {
    const view = await render(RenascerDialogComponent, {
      detectChangesOnRender: false,
      providers: [
        { provide: FichasApiService, useValue: api },
        { provide: ConfigStore, useValue: { bonus: signal([{ id: 3, nome: 'Defesa' }]) } },
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
    });
    const c = view.fixture.componentInstance;
    setSignalInput(c, 'fichaId', 3);
    setSignalInput(c, 'nome', 'Kael');
    setSignalInput(c, 'isNpc', isNpc);
    setSignalInput(c, 'resumo', { renascimento: { renascimentos: 0, ascensoes: 0, proximo: 'RENASCIMENTO', pode: true } });
    const atualizar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await atualizar();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    return { c, atualizar, texto };
  }

  it('abre simulando e mostra o que muda', async () => {
    const { texto } = await montar();
    expect(api.renascer).toHaveBeenCalledWith(3, { tipo: 'RENASCIMENTO', numero: 1, simular: true });
    expect(texto()).toContain('Nível 35 → 1');
    expect(texto()).toContain('Vida 89 → 16, cheia');
    expect(texto()).toContain('3 de atributo, 6 de aptidão e 9 de vantagem');
    expect(texto()).toContain('Role 1d6 para cada atributo e anote');
    expect(texto()).toContain('Sem anotar: Vigor. Vazio conta como 0.');
    expect(texto()).toContain('Usados 0 de 20');
    expect(texto()).toContain('Acompanham: Bu.');
  });

  it('NPC não mostra pontos para distribuir', async () => {
    const { texto } = await montar(true);
    expect(texto()).not.toContain('Para distribuir');
  });

  it('baixar a base simula de novo depois da espera', async () => {
    const { c } = await montar();
    vi.useFakeTimers();
    c['mudarBase'](7, 2, 0);
    expect(c['podeConfirmar']()).toBe(false);
    vi.advanceTimersByTime(400);
    expect(api.renascer).toHaveBeenLastCalledWith(3,
      { tipo: 'RENASCIMENTO', numero: 1, bases: [{ atributoConfigId: 7, base: 0 }], simular: true });
  });

  it('confirma uma vez só, com o dado anotado e os pontos de Outros, sem simular', async () => {
    const { c } = await montar();
    vi.useFakeTimers();
    c['anotarDado'](7, 9);
    c['novaLinha']();
    c['mudarOutros'](1, { alvo: 'b:3', valor: 12 });
    vi.advanceTimersByTime(400);
    api.renascer.mockClear();
    api.renascer.mockReturnValue(new Subject());
    c['confirmar']();
    c['confirmar']();
    expect(api.renascer).toHaveBeenCalledTimes(1);
    expect(api.renascer).toHaveBeenCalledWith(3, {
      tipo: 'RENASCIMENTO', numero: 1,
      ganhosBase: [{ atributoConfigId: 7, valor: 6 }],
      outros: [{ bonusConfigId: 3, valor: 12 }],
    });
  });

  it('passar do limite de Outros trava o botão sem chamar o servidor', async () => {
    const { c } = await montar();
    api.renascer.mockClear();
    c['novaLinha']();
    c['mudarOutros'](1, { alvo: 'a:7', valor: 21 });
    expect(c['podeConfirmar']()).toBe(false);
    expect(api.renascer).not.toHaveBeenCalled();
  });

  it('409 ao confirmar avisa, pede a releitura e simula de novo', async () => {
    const { c, atualizar, texto } = await montar();
    const mudou = vi.fn();
    c.fichaMudou.subscribe(mudou);
    api.renascer.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409 })));
    c['confirmar']();
    await atualizar();
    expect(mudou).toHaveBeenCalled();
    expect(texto()).toContain('A ficha mudou enquanto você olhava.');
    expect(screen.getByRole('button', { name: 'Renascer Kael' })).toBeTruthy();
  });

  it('sem a Glória da etapa só confirma com a escolha do Mestre, que vai no pedido', async () => {
    api.renascer.mockReturnValue(of({ ...previa, tipo: 'ASCENSAO', avisos: ['A 1ª ascensão tem 4 de 10 de Glória.'] }));
    const { c, texto } = await montar();

    expect(texto()).toContain('Ascender mesmo sem a Glória');
    expect(c['podeConfirmar']()).toBe(false);

    c['aoPassarPorCima'](true);
    expect(c['podeConfirmar']()).toBe(true);
    c['confirmar']();
    expect(api.renascer).toHaveBeenLastCalledWith(3, { tipo: 'RENASCIMENTO', numero: 1, passarPorCima: true });
  });

  it('diz o máximo de prospecções por sessão', async () => {
    const { texto } = await montar();
    expect(texto()).toContain('Até 4 prospecções de d4 por sessão.');
  });

  it('linha de Outros sem alvo não conta e trava até escolher ou tirar', async () => {
    const { c, atualizar, texto } = await montar();
    c['novaLinha']();
    await atualizar();

    expect(texto()).toContain('Usados 0 de 20');
    expect(texto()).toContain('Escolha onde entram os pontos');
    expect(c['podeConfirmar']()).toBe(false);

    c['tirarOutros'](1);
    api.renascer.mockClear();
    await new Promise((r) => setTimeout(r, 450));
    expect(c['podeConfirmar']()).toBe(true);
  });

  it('recusa ao conferir mantém a prévia e o digitado, com o erro junto', async () => {
    const { c, atualizar, texto } = await montar();
    c['anotarDado'](7, 4);
    api.renascer.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Base alta demais.' } })));
    c['simular']();
    await atualizar();

    expect(texto()).toContain('Base alta demais.');
    expect(texto()).toContain('Base que fica');
    expect(c['ganhos']().get(7)).toBe(4);
    expect(c['podeConfirmar']()).toBe(false);
  });
});
