import { Component, EventEmitter, Input, Output, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Chamada, EstadoDaMesa, Jogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { RolarNaMesaComponent } from '@shared/components/mesa/rolar-na-mesa.component';
import { MesaNaFichaComponent } from './mesa-na-ficha.component';
import { TelaDaMesaComponent } from './tela-da-mesa.component';

@Component({ selector: 'app-dado-da-mesa', template: '' })
class DadoFalso {}
@Component({ selector: 'app-rolar-na-mesa', template: 'janela de rolar' })
class JanelaFalsa {
  static aberta: JanelaFalsa;
  @Input() jogoId = 0;
  @Input() fichaId: number | null = null;
  @Input() resumo: unknown = null;
  @Input() chamada: Chamada | null = null;
  @Output() rolou = new EventEmitter<Jogada>();
  @Output() fechar = new EventEmitter<void>();
  constructor() {
    JanelaFalsa.aberta = this;
  }
}
@Component({ selector: 'app-tela-da-mesa', template: 'tela da mesa' })
class TelaFalsa {
  static aberta: TelaFalsa;
  @Input() jogoId = 0;
  @Input() fichaId = 0;
  @Input() adiadas: ReadonlySet<string> = new Set();
  @Input() coberta = false;
  @Output() fechar = new EventEmitter<void>();
  @Output() rolar = new EventEmitter<Chamada | null>();
  constructor() {
    TelaFalsa.aberta = this;
  }
}

const jogada = (id: string, minuto: number, extra: object = {}): Jogada => ({
  id, quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 17 }], bonus: 6, ajuste: 0,
  total: 23, em: `2026-12-28T10:0${minuto}:00`, fisico: false, sorte: false, minha: false, anulada: false, ...extra,
}) as Jogada;
const chamada = (id: string, titulo: string, fichaId = 7): Chamada => ({ id, fichaId, titulo, tipo: 'APTIDAO', configId: 3, ajuste: 0 });

/** Em JIT o `setInput` não acha as entradas de sinal */
function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

describe('MesaNaFichaComponent', () => {
  let leituras: Subject<EstadoDaMesa>[];
  let avisos: Subject<void>;
  let api: Record<string, ReturnType<typeof vi.fn<(...a: unknown[]) => unknown>>>;
  let fixture: ComponentFixture<MesaNaFichaComponent>;
  let el: HTMLElement;
  let store: MesaStore;
  let emUso: ReturnType<typeof vi.fn<(v: boolean) => void>>;

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    leituras = [];
    avisos = new Subject();
    api = { entrar: vi.fn(() => of({ aberta: true })), agoraNao: vi.fn(() => of(undefined)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: TempoRealService, useValue: { conectado: signal(true), mesa: () => avisos, voltas: () => new Subject() } },
        { provide: PartesJogoService, useValue: { mesaMudou: vi.fn() } },
        {
          provide: MesaApiService,
          useValue: {
            estado: () => {
              const r = new Subject<EstadoDaMesa>();
              leituras.push(r);
              return r;
            },
            entrar: (...a: unknown[]) => api['entrar'](...a),
            agoraNao: (...a: unknown[]) => api['agoraNao'](...a),
          },
        },
      ],
    });
    TestBed.overrideComponent(MesaNaFichaComponent, {
      remove: { imports: [DadoDaMesaComponent, RolarNaMesaComponent, TelaDaMesaComponent] },
      add: { imports: [DadoFalso, JanelaFalsa, TelaFalsa] },
    });
    fixture = TestBed.createComponent(MesaNaFichaComponent);
    por(fixture.componentInstance, 'jogoId', 1);
    por(fixture.componentInstance, 'fichaId', 7);
    por(fixture.componentInstance, 'resumo', {});
    emUso = vi.fn<(v: boolean) => void>();
    fixture.componentInstance.emUso.subscribe((v) => emUso(v));
    el = fixture.nativeElement;
    await atualizar();
    store = fixture.debugElement.injector.get(MesaStore);
  });

  async function mesa(extra: Partial<EstadoDaMesa> = {}) {
    avisos.next();
    leituras.at(-1)!.next({ aberta: true, codigo: 'm1', entrei: true, jogadas: [], chamadas: [], ...extra });
    await atualizar();
  }

  const texto = () => el.querySelector('.linha')?.textContent!.replace(/\s+/g, ' ').trim() ?? null;
  const botao = (nome: string) => Array.from(el.querySelectorAll('button'))
    .find((b) => b.textContent!.replace(/\s+/g, ' ').trim() === nome);
  async function tocar(nome: string) {
    expect(botao(nome), nome).toBeDefined();
    botao(nome)!.click();
    await atualizar();
  }

  it('sem leitura ainda, nada; sem entrar, convida e "Entrar" leva esta ficha', async () => {
    expect(texto()).toBeNull();
    await mesa({ entrei: false });
    expect(texto()).toContain('O Mestre abriu a mesa online');
    const antes = leituras.length;
    await tocar('Entrar');
    expect(api['entrar']).toHaveBeenCalledWith(1, 7);
    expect(leituras.length).toBe(antes + 1);
  });

  it('a última jogada, à vista ou só o total; anulada não conta; nenhuma', async () => {
    await mesa();
    expect(texto()).toBe('Mesa online aberta›');
    await mesa({ jogadas: [jogada('b', 2, { anulada: true }), jogada('a', 1)] });
    store.pousar('a');
    store.concluir('a');
    await atualizar();
    expect(texto()).toBe('Bia tirou 23 em Furtividade›');
    await mesa({ jogadas: [{ id: 's', quem: 'Mestre', total: 27, em: '2026-12-28T10:05:00', soTotal: true, anulada: false }] });
    expect(texto()).toBe('Mestre tirou 27›');
  });

  it('enquanto o dado rola, a linha não conta o total', async () => {
    await mesa();
    await mesa({ jogadas: [jogada('a', 1)] });
    expect(texto()).toBe('Bia está rolando…›');
    store.pousar('a');
    await atualizar();
    expect(texto()).toContain('tirou 23');
  });

  it('tocar na linha abre a mesa e avisa a ficha; fechar devolve', async () => {
    await mesa();
    await tocar('Mesa online aberta›');
    expect(el.textContent).toContain('tela da mesa');
    expect(emUso).toHaveBeenLastCalledWith(true);
    TelaFalsa.aberta.fechar.emit();
    await atualizar();
    expect(el.textContent).not.toContain('tela da mesa');
    expect(emUso).toHaveBeenLastCalledWith(false);
  });

  it('chamada: a mais antiga, "mais 1", só desta ficha; "Rolar" abre a janela com ela', async () => {
    await mesa({
      entrei: false,
      chamadas: [chamada('x', 'Defesa', 99), chamada('p1', 'Furtividade'), chamada('p2', 'Ofício')],
    });
    expect(texto()).toContain('O Mestre chamou: Furtividade mais 1');
    expect(el.querySelector('[role="status"]')!.textContent).toContain('O Mestre chamou: Furtividade');
    await tocar('Rolar');
    expect(JanelaFalsa.aberta.chamada!.id).toBe('p1');
    expect(emUso).toHaveBeenLastCalledWith(true);
    JanelaFalsa.aberta.fechar.emit();
    await atualizar();
    expect(el.textContent).not.toContain('janela de rolar');
  });

  it('a janela de rolar cobre a mesa; fechar descobre', async () => {
    await mesa();
    await tocar('Mesa online aberta›');
    expect(TelaFalsa.aberta.coberta).toBe(false);
    TelaFalsa.aberta.rolar.emit(null);
    await atualizar();
    expect(TelaFalsa.aberta.coberta).toBe(true);
    JanelaFalsa.aberta.fechar.emit();
    await atualizar();
    expect(TelaFalsa.aberta.coberta).toBe(false);
  });

  it('"Agora não" tira a chamada da linha e passa para a seguinte', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade'), chamada('p2', 'Ofício')] });
    await tocar('Agora não');
    expect(api['agoraNao']).toHaveBeenCalledWith(1, 'p1', 7);
    expect(texto()).toContain('O Mestre chamou: Ofício');
    await tocar('Agora não');
    expect(texto()).toBe('Mesa online aberta›');
  });

  it('a tela da mesa sabe o que ficou para depois', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await tocar('Agora não');
    el.querySelector<HTMLButtonElement>('.linha button')!.click();
    await atualizar();
    expect([...TelaFalsa.aberta.adiadas]).toEqual(['p1']);
  });

  it('a chamada que o servidor diz AGORA_NAO não volta à linha depois de recarregar', async () => {
    await mesa({ chamadas: [
      { ...chamada('p1', 'Furtividade'), situacao: 'AGORA_NAO' },
      { ...chamada('p2', 'Ofício'), situacao: 'ESPERANDO' },
    ] });
    expect(texto()).toContain('O Mestre chamou: Ofício');
    expect(texto()).not.toContain('mais');
  });

  it('recusa do servidor aparece sem sumir com a linha', async () => {
    api['entrar'] = vi.fn(() => throwError(() => ({ error: { message: 'Este personagem não está em jogo.' } })));
    await mesa({ entrei: false });
    await tocar('Entrar');
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Este personagem não está em jogo.');
    expect(botao('Entrar')).toBeDefined();
  });

  it('não deu para ler: diz e deixa tentar de novo', async () => {
    leituras.at(-1)!.error({});
    await atualizar();
    expect(texto()).toContain('Não foi possível ler a mesa');
    const antes = leituras.length;
    await tocar('Tentar de novo');
    expect(leituras.length).toBe(antes + 1);
  });

  it('encerrada, a linha some; com a tela aberta, a tela fica', async () => {
    await mesa();
    await tocar('Mesa online aberta›');
    avisos.next();
    leituras.at(-1)!.next({ aberta: false });
    await atualizar();
    expect(texto()).toBeNull();
    expect(el.textContent).toContain('tela da mesa');
  });
});
