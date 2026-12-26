import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { BuscaAnotacoesComponent } from './busca-anotacoes.component';
import { realcar } from './realce';
import { BuscaDeAnotacoes } from '@models/anotacao.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';

@Component({ selector: 'app-page-header', template: '' })
class CabecalhoStub {
  @Input() title?: string;
  @Input() ajuda?: string;
  @Input() backRoute?: string;
}

const achado = {
  fichaId: 4, fichaNome: 'Coveiro', tipoFicha: 'NPC' as const, anotacaoId: 8, titulo: 'Dívida',
  trecho: 'Enterrou no Cemitério velho', pasta: null, atualizadaEm: '2026-12-01T10:00:00',
};

async function montar(endereco: Record<string, string> = {}) {
  const respostas: Subject<BuscaDeAnotacoes>[] = [];
  const api = { buscarAnotacoes: vi.fn(() => { const s = new Subject<BuscaDeAnotacoes>(); respostas.push(s); return s; }) };
  TestBed.overrideComponent(BuscaAnotacoesComponent, {
    remove: { imports: [PageHeaderComponent] }, add: { imports: [CabecalhoStub] },
  });
  const r = await render(BuscaAnotacoesComponent, {
    providers: [
      provideRouter([]),
      { provide: FichasApiService, useValue: api },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10 } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(endereco) } } },
    ],
  });
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = r.fixture.componentInstance as any;
  const texto = () => { r.fixture.detectChanges(); return (r.container.textContent ?? '').replace(/\s+/g, ' '); };
  return { ...r, c, api, respostas, navegar, texto };
}

describe('BuscaAnotacoesComponent', () => {
  afterEach(() => vi.useRealTimers());

  it('começa em NPCs, com o campo em foco, e só procura a partir de 2 letras', async () => {
    const focar = vi.spyOn(HTMLInputElement.prototype, 'focus');
    const t = await montar();
    expect(focar).toHaveBeenCalled();
    focar.mockRestore();
    vi.useFakeTimers();
    t.c.digitar('c');
    vi.advanceTimersByTime(500);
    expect(t.api.buscarAnotacoes).not.toHaveBeenCalled();

    t.c.digitar('cemi');
    t.c.digitar('cemiterio');
    vi.advanceTimersByTime(500);
    expect(t.api.buscarAnotacoes).toHaveBeenCalledTimes(1);
    expect(t.api.buscarAnotacoes).toHaveBeenCalledWith(10, 'cemiterio', 'NPC');
    expect(t.navegar).toHaveBeenLastCalledWith([], expect.objectContaining({
      queryParams: { texto: 'cemiterio', tipo: 'NPC' },
    }));
  });

  it('volta como estava, destaca o achado e a resposta velha não passa por cima', async () => {
    vi.useFakeTimers();
    const t = await montar({ texto: 'cemiterio', tipo: 'TODOS' });
    t.fixture.detectChanges();
    vi.advanceTimersByTime(1);
    expect(t.api.buscarAnotacoes).toHaveBeenCalledWith(10, 'cemiterio', 'TODOS');

    t.c.filtrar('NPC');
    vi.advanceTimersByTime(1);
    t.respostas[1].next({ total: 70, resultados: [achado] });
    t.respostas[0].next({ total: 0, resultados: [] });

    expect(t.texto()).toContain('Mostrando 1 de 70');
    expect(t.texto()).toContain('Coveiro · Dívida');
    expect(t.container.querySelector('mark')?.textContent).toBe('Cemitério');
    const link = t.container.querySelector('a')!.getAttribute('href');
    expect(link).toBe('/mestre/fichas/4?aba=diario&anotacao=8&daBusca=1');
  });

  it('erro em uma frase, com o motivo do servidor', async () => {
    vi.useFakeTimers();
    const t = await montar();
    t.api.buscarAnotacoes.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Escreva de 2 a 100 letras.' } })) as never);
    t.c.digitar('xx');
    vi.advanceTimersByTime(500);
    expect(t.texto()).toContain('Escreva de 2 a 100 letras.');
  });

  it('realce sem acento, com várias palavras e sem perder letra', () => {
    const pedacos = realcar('A Espada do cemitério', 'ESPADA Cemiterio');
    expect(pedacos.filter((p) => p.achado).map((p) => p.texto)).toEqual(['Espada', 'cemitério']);
    expect(pedacos.map((p) => p.texto).join('')).toBe('A Espada do cemitério');
  });
});
