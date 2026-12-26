import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { EscadaApiService } from '@core/services/api/escada-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { FichaRenascimentosAnterioresComponent } from './ficha-renascimentos-anteriores.component';

const previa = {
  pontosAptidaoCalculados: 105, pontosVantagemCalculados: 159, pontosAtributoLivres: 0, pontosAptidaoLivres: 125,
  pontosVantagemLivres: 191, vidaTotal: 90, essenciaTotal: null, ameacaTotal: 8, avisos: ['Aviso do servidor.'],
};
const atual = {
  atributos: [{ atributoConfigId: 7, nome: 'Vigor', base: 2, nivel: 3, outros: 0, total: 5 }],
  bonus: [{ bonusConfigId: 3, nome: 'Defesa', outros: 0 }],
};
const etapas = Array.from({ length: 5 }, () => ({ dado: null, maximo: null }));

// Em JIT o input() do filho não recebe o que o pai passa
@Component({ selector: 'app-page-header', template: '' })
class CabecalhoDuble {
  @Input() title = '';
  @Input() backRoute: string | null = null;
}

describe('FichaRenascimentosAnterioresComponent', () => {
  const api = { getFicha: vi.fn(), getFichaResumo: vi.fn(), previewFicha: vi.fn(), renascimentosAnteriores: vi.fn(), renascimentos: vi.fn() };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };

  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.useRealTimers());

  async function montar(o: { isNpc?: boolean; ascensao?: typeof etapas; nivel?: number; comTela?: boolean; atos?: unknown[] } = {}) {
    api.getFicha.mockReturnValue(of({ id: 3, jogoId: 5, nome: 'Kael', nivel: o.nivel ?? 20, xp: 0, isNpc: !!o.isNpc }));
    api.getFichaResumo.mockReturnValue(of({ renascimento: { renascimentos: 0, ascensoes: 0 }, gloria: null }));
    api.previewFicha.mockReturnValue(of(atual));
    api.renascimentos.mockReturnValue(of(o.atos ?? []));
    api.renascimentosAnteriores.mockReturnValue(of(previa));
    router.navigate.mockReturnValue(Promise.resolve(true));
    const view = await render(FichaRenascimentosAnterioresComponent, {
      providers: [
        { provide: FichasApiService, useValue: api },
        { provide: EscadaApiService, useValue: { buscar: () => of({ renascimento: etapas, ascensao: o.ascensao ?? etapas }) } },
        { provide: ConfigApiService, useValue: { listNiveis: () => of([{ nivel: 1 }, { nivel: 35 }]) } },
        { provide: PartesJogoService, useValue: { ligada: () => true, ler: () => of({}) } },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false) } },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }), queryParamMap: convertToParamMap({ r: '3', a: '0' }) } },
        },
      ],
      configureTestBed: (tb: TestBed) => {
        tb.overrideComponent(FichaRenascimentosAnterioresComponent, o.comTela
          ? { remove: { imports: [PageHeaderComponent] }, add: { imports: [CabecalhoDuble] } }
          : { set: { template: '' } });
      },
    });
    return view.fixture.componentInstance as any;
  }

  const ultimo = () => api.renascimentosAnteriores.mock.lastCall![1];

  it('abre com os números do diálogo e os calculados do servidor', async () => {
    const c = await montar();

    expect(ultimo()).toEqual({
      renascimentos: 3, ascensoes: 0, nivelDosCiclos: null, pontosAptidao: null, pontosVantagem: null, simular: true,
    });
    expect(c.previa().pontosAptidaoCalculados).toBe(105);
    expect(c.previa().pontosVantagemCalculados).toBe(159);
    expect(c.outrosEsperados()).toBe(60);
  });

  it('digitar troca o calculado; "Usar o calculado" volta a nulo; só o que mudou vai', async () => {
    const c = await montar();
    vi.useFakeTimers();

    c.mudarPontos('aptidao', 105);
    expect(c.aptidao()).toBeNull();
    c.mudarPontos('aptidao', 150);
    c.mudarAtributo(atual.atributos[0], 'outros', 4);
    vi.advanceTimersByTime(400);
    expect(ultimo().pontosAptidao).toBe(150);
    expect(ultimo().atributos).toEqual([{ atributoConfigId: 7, base: 2, nivel: 3, outros: 4 }]);
    expect(ultimo().bonus).toBeUndefined();

    c.usarCalculado('aptidao');
    vi.advanceTimersByTime(400);
    expect(ultimo().pontosAptidao).toBeNull();
  });

  it('resposta velha não vence', async () => {
    const c = await montar();
    const velha = new Subject<typeof previa>();
    api.renascimentosAnteriores.mockReturnValueOnce(velha).mockReturnValueOnce(of({ ...previa, vidaTotal: 1 }));
    c.simular();
    c.simular();
    velha.next({ ...previa, vidaTotal: 999 });
    expect(c.previa().vidaTotal).toBe(1);
  });

  it('ascensão só depois de todos os renascimentos', async () => {
    const c = await montar();
    c.mudarVezes(3, 2);
    expect(c.ascensoes()).toBe(0);
    c.mudarVezes(5, 4);
    expect(c.ascensoes()).toBe(4);
  });

  it('aviso não trava; no nível 1 sem XP pede o XP do ciclo', async () => {
    const c = await montar({ nivel: 1 });
    c.salvar();
    expect(ultimo().simular).toBeUndefined();
    expect(c.pedeXp()).toBe(true);
    c.concederXp();
    expect(router.navigate).toHaveBeenCalledWith(['/mestre/fichas', 3], { queryParams: { conceder: 1 } });
  });

  it('409 mostra o que o servidor diz', async () => {
    const c = await montar();
    api.renascimentosAnteriores.mockReturnValue(throwError(() =>
      new HttpErrorResponse({ status: 409, error: { message: 'Desfaça antes de informar outro número.' } })));
    c.salvar();
    expect(c.erro()).toBe('Desfaça antes de informar outro número.');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('sem mudar nada além do que veio gravado sai sem pergunta só depois de salvar', async () => {
    const c = await montar();
    expect(c.podeSair()).toBeInstanceOf(Promise);
    c.salvar();
    expect(c.podeSair()).toBe(true);
  });

  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

  it('a tela mostra calculados, esperado e aviso', async () => {
    await montar({ comTela: true });
    await new Promise((r) => setTimeout(r));
    expect(texto()).toContain('calculado: 105');
    expect(texto()).toContain('calculado: 159');
    expect(texto()).toContain('Outros esperado dos renascimentos: 60');
    expect(texto()).toContain('Aviso do servidor.');
    expect(texto()).toContain('já inclui o que vem da raça, dos itens e dos efeitos');
    expect(texto()).toContain('Salvar renascimentos');
  });

  it('NPC sem a seção de pontos; escada sem ascensão esconde o campo', async () => {
    await montar({ comTela: true, isNpc: true, ascensao: [] });
    await new Promise((r) => setTimeout(r));
    expect(texto()).not.toContain('Pontos de ciclos anteriores');
    expect(texto()).not.toContain('Ascensões');
  });

  it('abre com o que o Mestre tinha digitado no informe anterior', async () => {
    const c = await montar({ atos: [{ id: 9, informado: true, pontosAptidaoDigitados: 150, pontosVantagemDigitados: null }] });

    expect(c.aptidao()).toBe(150);
    expect(ultimo().pontosAptidao).toBe(150);
    expect(ultimo().pontosVantagem).toBeNull();
  });

  it('Outros não desce do que vem de fora', async () => {
    const c = await montar();
    c.resumo.set({ origens: { atributos: [{ configId: 7, origens: [{ origem: 'OUTROS', valor: 3 }] }] } });
    const vigor = { ...atual.atributos[0], outros: 5 };
    vi.useFakeTimers();

    expect(c.deFora(vigor)).toBe(2);
    c.mudarAtributo(vigor, 'outros', 1);
    expect(c.valoresDe(vigor).outros).toBe(5);
    c.mudarAtributo(vigor, 'outros', 2);
    expect(c.valoresDe(vigor).outros).toBe(2);
  });
});
