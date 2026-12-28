import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EstadoDaMesa, Jogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { MesaDeDadosComponent } from '@shared/components/dado/mesa-de-dados.component';
import { BAIXAR_DESENHO, DadoDaMesaComponent } from './dado-da-mesa.component';
import { MesaStore } from './mesa.store';

@Component({ selector: 'app-mesa-de-dados', template: '' })
class MesaFalsaComponent {
  static lancados: unknown[] = [];
  static pousar: () => void = () => undefined;
  rolar(dados: unknown): Promise<void> {
    MesaFalsaComponent.lancados.push(dados);
    return new Promise((r) => (MesaFalsaComponent.pousar = r));
  }
  pular(): void {
    MesaFalsaComponent.pousar();
  }
}

const jogada = (id: string, total = 23): Jogada => ({
  id, quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 17 }], bonus: 6, ajuste: 0, total,
  em: `2026-12-28T10:00:0${id.length}`, fisico: false, sorte: false, minha: false, anulada: false,
});

describe('DadoDaMesaComponent', () => {
  let pedidos: Subject<EstadoDaMesa>[];
  let fixture: ComponentFixture<DadoDaMesaComponent>;
  let store: MesaStore;
  let el: HTMLElement;
  let baixar: ReturnType<typeof vi.fn<() => Promise<unknown>>>;

  async function passar(ms = 0) {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  }

  async function abrir() {
    pedidos = [];
    MesaFalsaComponent.lancados = [];
    baixar = vi.fn<() => Promise<unknown>>().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        MesaStore,
        { provide: BAIXAR_DESENHO, useValue: () => baixar() },
        { provide: TempoRealService, useValue: { conectado: signal(true), mesa: () => new Subject(), voltas: () => new Subject() } },
        { provide: PartesJogoService, useValue: { mesaMudou: () => undefined } },
        {
          provide: MesaApiService,
          useValue: {
            estado: () => {
              const r = new Subject<EstadoDaMesa>();
              pedidos.push(r);
              return r;
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(DadoDaMesaComponent, {
      remove: { imports: [MesaDeDadosComponent] },
      add: { imports: [MesaFalsaComponent] },
    });
    store = TestBed.inject(MesaStore);
    store.ligar(1);
    fixture = TestBed.createComponent(DadoDaMesaComponent);
    el = fixture.nativeElement;
    await passar();
  }

  async function entrarNaMesa() {
    pedidos[0].next({ aberta: true, codigo: 'm1', entrei: true, jogadas: [] });
    await passar();
  }

  async function chega(j: Jogada) {
    store.receber(j);
    await passar();
    await passar();
  }

  const tela = () => el.textContent!.replace(/\s+/g, ' ').trim();
  const anuncio = () => el.querySelector('[role="status"]')!.textContent!.trim();
  const cartao = () => el.querySelector<HTMLElement>('.cartao');

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('baixa o desenho ao entrar na mesa aberta, antes da primeira jogada', async () => {
    await abrir();
    expect(baixar).not.toHaveBeenCalled();
    await entrarNaMesa();
    expect(baixar).toHaveBeenCalledTimes(1);
    expect(cartao()).toBeNull();
  });

  it('dois aparelhos recebem a mesma jogada e os dois lançam as mesmas faces', async () => {
    const lancados: unknown[] = [];
    for (let i = 0; i < 2; i++) {
      TestBed.resetTestingModule();
      await abrir();
      await entrarNaMesa();
      await chega(jogada('a'));
      lancados.push(MesaFalsaComponent.lancados);
    }
    expect(lancados).toEqual([[[{ faces: 20, valor: 17, fora: false }]], [[{ faces: 20, valor: 17, fora: false }]]]);
  });

  it('mostra quem e o teste; o total só quando o dado para, também para o leitor de tela', async () => {
    await abrir();
    await entrarNaMesa();
    await chega(jogada('a'));
    expect(tela()).toContain('Bia · Furtividade');
    expect(tela()).not.toContain('23');
    expect(anuncio()).toBe('Bia está rolando…');

    MesaFalsaComponent.pousar();
    await passar();
    expect(cartao()!.textContent).toContain('23');
    expect(anuncio()).toBe('Bia rolou Furtividade: 23');
    expect(store.rolando().size).toBe(0);
  });

  it('(FE-217C) "20 natural", "1 natural" e "Número da sorte!" só quando o dado para, como na linha', async () => {
    await abrir();
    await entrarNaMesa();
    const com = (id: string, valor: number, extra: object = {}) =>
      ({ ...jogada(id), dados: [{ faces: 20, valor }], ...extra }) as Jogada;
    await chega(com('a', 20, { sorte: true }));
    expect(tela()).not.toMatch(/natural|sorte/);
    MesaFalsaComponent.pousar();
    await passar();
    expect(cartao()!.textContent).toContain('20 natural · Número da sorte!');
    expect(anuncio()).toBe('Bia rolou Furtividade: 23. 20 natural · Número da sorte!');

    cartao()!.click();
    await passar();
    await chega(com('b', 1, { tipo: 'LIVRE' }));
    MesaFalsaComponent.pousar();
    await passar();
    expect(cartao()!.textContent).not.toContain('natural');
  });

  it('sem o desenho responder, o total sai em 4 s; depois a peça some e vem a próxima', async () => {
    await abrir();
    await entrarNaMesa();
    await chega(jogada('a'));
    await chega(jogada('bb', 12));
    await passar(4000);
    expect(cartao()!.textContent).toContain('23');
    await passar(2500);
    expect(MesaFalsaComponent.lancados).toHaveLength(2);
    expect(cartao()!.textContent).not.toContain('12');
    await passar(4000);
    await passar(2500);
    expect(cartao()).toBeNull();
    expect(anuncio()).toBe('');
  });

  it('tocar pula; tocar de novo fecha', async () => {
    await abrir();
    await entrarNaMesa();
    await chega(jogada('a'));
    el.querySelector<HTMLButtonElement>('button[aria-label="Pular"]')!.click();
    await passar();
    expect(cartao()!.textContent).toContain('23');
    cartao()!.click();
    await passar();
    expect(cartao()).toBeNull();
  });

  it('ao sair da tela, nenhuma linha fica "rolando"', async () => {
    await abrir();
    await entrarNaMesa();
    await chega(jogada('a'));
    fixture.destroy();
    expect(store.rolando().size).toBe(0);
  });
});
