import { Component, Input, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Chamada, EstadoDaMesa, Jogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { LinhaDaJogadaComponent } from '@shared/components/mesa/linha-da-jogada.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { MesaDesenhadaComponent } from '@shared/components/mesa/mesa-desenhada.component';
import { VoltarFechaGaveta } from '@shared/voltar-fecha/voltar-fecha';
import { TelaDaMesaComponent } from './tela-da-mesa.component';

@Component({ selector: 'app-empty-state', template: '{{ message }} {{ description }}' })
class VazioFalso {
  @Input() icon = '';
  @Input() message = '';
  @Input() description = '';
  @Input() actionLabel = '';
}
@Component({ selector: 'app-ajuda', template: '' })
class AjudaFalsa {
  @Input() chave = '';
}
@Component({ selector: 'app-mesa-desenhada', template: 'mesa desenhada <ng-content />' })
class MesaFalsa {
  static aberta: MesaFalsa;
  @Input() pessoas: unknown;
  @Input() minhaVez = false;
  constructor() {
    MesaFalsa.aberta = this;
  }
}
@Component({ selector: 'app-dado-da-mesa', template: 'centro' })
class DadoFalso {
  static aberto: DadoFalso;
  @Input() lugar = 'solto';
  @Input() coberta = false;
  constructor() {
    DadoFalso.aberto = this;
  }
}
@Component({ selector: 'app-linha-da-jogada', template: '[{{ jogada.id }}]' })
class LinhaFalsa {
  @Input() jogada!: Jogada;
}

const jogada = (id: string, minuto: number): Jogada => ({
  id, quem: 'Mestre', total: 10, em: `2026-12-28T10:0${minuto}:00`, soTotal: true, anulada: false,
});
const pessoas = [{ nome: 'Mestre', mestre: true, eu: false, fora: false }];
const chamada: Chamada = { id: 'p1', fichaId: 7, titulo: 'Furtividade', tipo: 'APTIDAO', configId: 3, ajuste: -2 };

function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

describe('TelaDaMesaComponent', () => {
  let leituras: Subject<EstadoDaMesa>[];
  let api: Record<string, ReturnType<typeof vi.fn<(...a: unknown[]) => unknown>>>;
  let fixture: ComponentFixture<TelaDaMesaComponent>;
  let store: MesaStore;
  let tela: { celular: ReturnType<typeof signal<boolean>>; duasListas: ReturnType<typeof signal<boolean>> };
  let fechou: ReturnType<typeof vi.fn<() => void>>;
  let rolar: ReturnType<typeof vi.fn<(c: Chamada | null) => void>>;

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
    leituras = [];
    tela = { celular: signal(true), duasListas: signal(false) };
    api = {
      agoraNao: vi.fn(() => of(undefined)), entrar: vi.fn(() => of(undefined)), queroRolar: vi.fn(() => of(undefined)), sair: vi.fn(() => of(undefined)), jogar: vi.fn(),
      jogadas: vi.fn(() => of({ jogadas: [jogada('a', 1)], temMais: false })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        MesaStore,
        { provide: TelaCelular, useValue: tela },
        { provide: TempoRealService, useValue: { conectado: signal(true), mesa: () => new Subject(), voltas: () => new Subject() } },
        { provide: PartesJogoService, useValue: { mesaMudou: vi.fn() } },
        {
          provide: MesaApiService,
          useValue: {
            estado: () => {
              const r = new Subject<EstadoDaMesa>();
              leituras.push(r);
              return r;
            },
            ...Object.fromEntries(['agoraNao', 'entrar', 'queroRolar', 'sair', 'jogar', 'jogadas'].map((n) => [n, (...a: unknown[]) => api[n](...a)])),
          },
        },
      ],
    });
    TestBed.overrideComponent(TelaDaMesaComponent, {
      remove: { imports: [EmptyStateComponent, AjudaComponent, MesaDesenhadaComponent, DadoDaMesaComponent, LinhaDaJogadaComponent] },
      add: { imports: [VazioFalso, AjudaFalsa, MesaFalsa, DadoFalso, LinhaFalsa] },
    });
    store = TestBed.inject(MesaStore);
    store.ligar(1);
    fixture = TestBed.createComponent(TelaDaMesaComponent);
    por(fixture.componentInstance, 'jogoId', 1);
    por(fixture.componentInstance, 'fichaId', 7);
    fechou = vi.fn<() => void>();
    rolar = vi.fn<(c: Chamada | null) => void>();
    fixture.componentInstance.fechar.subscribe(() => fechou());
    fixture.componentInstance.rolar.subscribe((c) => rolar(c));
    await atualizar();
  });

  afterEach(() => {
    fixture.destroy();
    document.body.innerHTML = '';
  });

  async function mesa(extra: Partial<EstadoDaMesa> = {}) {
    store.reler();
    leituras.at(-1)!.next({ aberta: true, codigo: 'm1', entrei: true, rolagemLivre: false, jogadas: [], chamadas: [], pessoas, ...extra });
    await atualizar();
  }

  const texto = () => document.body.textContent!.replace(/\s+/g, ' ');
  const botao = (nome: string) => Array.from(document.body.querySelectorAll('button'))
    .find((b) => (b.getAttribute('aria-label') ?? b.textContent!.replace(/\s+/g, ' ').trim()) === nome);
  async function tocar(nome: string) {
    expect(botao(nome), nome).toBeDefined();
    botao(nome)!.click();
    await atualizar();
  }

  it('carregando mostra o esqueleto; vazia não repete o vazio que o centro da mesa já diz', async () => {
    expect(document.querySelector('p-skeleton')).not.toBeNull();
    expect(document.querySelector('app-mesa-desenhada')).toBeNull();
    await mesa();
    expect(document.querySelector('p-skeleton')).toBeNull();
    expect(document.querySelector('app-empty-state')).toBeNull();
  });

  it('a mesa recebe as pessoas, com o dado no centro dela', async () => {
    await mesa();
    expect(MesaFalsa.aberta.pessoas).toEqual(pessoas);
    expect(document.querySelector('app-mesa-desenhada app-dado-da-mesa')).not.toBeNull();
    expect(DadoFalso.aberto.lugar).toBe('centro');
  });

  it('"sua vez" só com chamada desta ficha sem resposta', async () => {
    await mesa({ chamadas: [{ ...chamada, id: 'x', fichaId: 99 }] });
    expect(MesaFalsa.aberta.minhaVez).toBe(false);
    await mesa({ chamadas: [chamada] });
    expect(MesaFalsa.aberta.minhaVez).toBe(true);
    await mesa({ chamadas: [{ ...chamada, situacao: 'AGORA_NAO' }] });
    expect(MesaFalsa.aberta.minhaVez).toBe(false);
  });

  it('depois de "Agora não" nesta tela, não é mais a vez', async () => {
    por(fixture.componentInstance, 'adiadas', new Set([chamada.id]));
    await mesa({ chamadas: [chamada] });
    expect(MesaFalsa.aberta.minhaVez).toBe(false);
  });

  it('a janela por cima chega ao dado', async () => {
    await mesa();
    expect(DadoFalso.aberto.coberta).toBe(false);
    por(fixture.componentInstance, 'coberta', true);
    await atualizar();
    expect(DadoFalso.aberto.coberta).toBe(true);
  });

  it('computador largo: mesa e jogadas em duas colunas; no celular, uma', async () => {
    await mesa();
    const corpo = () => document.querySelector('.corpo')!;
    expect(corpo().classList).not.toContain('lado');
    tela.duasListas.set(true);
    await atualizar();
    expect(corpo().classList).not.toContain('lado');
    tela.celular.set(false);
    await atualizar();
    expect(corpo().classList).toContain('lado');
    // as utilitárias .flex são !important e desmanchariam a grade
    expect(corpo().classList).not.toContain('flex');
  });

  it('jogadas com a mais nova em cima e "Ver mais antigas"', async () => {
    await mesa({ jogadas: [jogada('c', 3), jogada('b', 2)], temMais: true });
    expect(texto()).toContain('[c][b]');
    await tocar('Ver mais antigas');
    expect(texto()).toContain('[c][b][a]');
    expect(botao('Ver mais antigas')).toBeUndefined();
  });

  it('sem rolagem livre não há "Rolar"; "Quero rolar" pede e não rola', async () => {
    await mesa();
    expect(botao('Rolar')).toBeUndefined();
    await tocar('Quero rolar');
    expect(api['queroRolar']).toHaveBeenCalledWith(1, true);
    expect(api['jogar']).not.toHaveBeenCalled();
    expect(rolar).not.toHaveBeenCalled();

    await mesa({ queroRolar: true });
    expect(texto()).toContain('Você pediu para rolar');
    await tocar('Cancelar');
    expect(api['queroRolar']).toHaveBeenLastCalledWith(1, false);
  });

  it('mesa reaberta, ainda sem entrar: "Entrar" no lugar de "Quero rolar", e entra com esta ficha', async () => {
    for (const extra of [{}, { queroRolar: true }, { rolagemLivre: true }]) {
      await mesa({ entrei: false, ...extra });
      expect(botao('Quero rolar')).toBeUndefined();
      expect(botao('Rolar')).toBeUndefined();
      expect(texto()).not.toContain('Você pediu para rolar');
      expect(botao('Entrar')).toBeDefined();
    }
    const antes = leituras.length;
    await tocar('Entrar');
    expect(api['entrar']).toHaveBeenCalledWith(1, 7);
    expect(leituras.length).toBe(antes + 1);
  });

  it('com rolagem livre, "Rolar" abre a janela sem chamada', async () => {
    await mesa({ rolagemLivre: true });
    expect(botao('Quero rolar')).toBeUndefined();
    await tocar('Rolar');
    expect(rolar).toHaveBeenCalledWith(null);
  });

  it('com chamada desta ficha, o principal é "Rolar {teste}"', async () => {
    await mesa({ rolagemLivre: true, chamadas: [{ ...chamada, id: 'x', fichaId: 99 }, chamada] });
    expect(botao('Rolar')).toBeUndefined();
    await tocar('Rolar Furtividade');
    expect(rolar).toHaveBeenCalledWith(chamada);
  });

  it('depois de "Agora não", o teste fica como secundário e volta "Rolar" da rolagem livre', async () => {
    await mesa({ rolagemLivre: true, chamadas: [{ ...chamada, situacao: 'AGORA_NAO' }] });
    await tocar('Rolar');
    expect(rolar).toHaveBeenLastCalledWith(null);
    expect(botao('Rolar Furtividade')!.textContent!.trim()).toBe('Rolar Furtividade');
    expect(botao('Rolar Furtividade')!.getAttribute('severity') ?? botao('Rolar Furtividade')!.className).toContain('secondary');
    await tocar('Rolar Furtividade');
    expect(rolar).toHaveBeenLastCalledWith(expect.objectContaining({ id: chamada.id }));
  });

  it('adiada nesta tela, antes de o servidor responder, volta "Quero rolar" sem rolagem livre', async () => {
    por(fixture.componentInstance, 'adiadas', new Set([chamada.id]));
    await mesa({ chamadas: [chamada] });
    expect(botao('Rolar Furtividade')).toBeDefined();
    await tocar('Quero rolar');
    expect(api['queroRolar']).toHaveBeenCalledWith(1, true);
  });

  it('com uma adiada e outra sem resposta, o principal é o da sem resposta', async () => {
    const outra = { ...chamada, id: 'outra', titulo: 'Ofício' };
    await mesa({ rolagemLivre: true, chamadas: [{ ...chamada, situacao: 'AGORA_NAO' }, outra] });
    expect(botao('Rolar')).toBeUndefined();
    expect(botao('Rolar Ofício')!.className).toContain('w-full');
    expect(botao('Rolar Furtividade')!.className).not.toContain('w-full');
  });

  it('recusa do servidor aparece no rodapé', async () => {
    api['queroRolar'] = vi.fn(() => throwError(() => ({ error: { message: 'Entre na mesa primeiro.' } })));
    await mesa();
    await tocar('Quero rolar');
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('Entre na mesa primeiro.');
  });

  it('encerrada: diz no topo, sem mesa nem rodapé, e as jogadas ficam para ler', async () => {
    await mesa({ jogadas: [jogada('a', 1)] });
    store.reler();
    leituras.at(-1)!.next({ aberta: false });
    await atualizar();
    expect(texto()).toContain('O Mestre encerrou a mesa.');
    expect(document.querySelector('app-mesa-desenhada')).toBeNull();
    expect(botao('Quero rolar')).toBeUndefined();
    expect(botao('Mais opções da mesa')).toBeUndefined();
    expect(texto()).toContain('[a]');
  });

  it('o "voltar" do celular fecha só a tela: não sai da mesa', async () => {
    await mesa();
    const gaveta = fixture.debugElement.query(By.directive(VoltarFechaGaveta)).injector.get(VoltarFechaGaveta);
    gaveta.fechar();
    await atualizar();
    expect(fechou).toHaveBeenCalled();
    expect(api['sair']).not.toHaveBeenCalled();
  });

  it('"Sair da mesa" sai e fecha a tela', async () => {
    await mesa();
    await tocar('Mais opções da mesa');
    const item = Array.from(document.body.querySelectorAll<HTMLElement>('.p-menu a, .p-menu [data-pc-section="itemcontent"] > *'))
      .find((a) => a.textContent!.includes('Sair da mesa'))!;
    item.click();
    await new Promise((r) => setTimeout(r, 50));
    await atualizar();
    expect(api['sair']).toHaveBeenCalledWith(1);
    expect(fechou).toHaveBeenCalled();
  });

  it('"Agora não" só com chamada sem resposta: responde e avisa a faixa', async () => {
    const adiou = vi.fn<(id: string) => void>();
    fixture.componentInstance.adiou.subscribe((id) => adiou(id));
    await mesa({ chamadas: [{ ...chamada, situacao: 'AGORA_NAO' }] });
    expect(botao('Agora não')).toBeUndefined();
    await mesa({ chamadas: [chamada] });
    await tocar('Agora não');
    expect(api['agoraNao']).toHaveBeenCalledWith(1, 'p1', 7);
    expect(adiou).toHaveBeenCalledWith('p1');
    expect(rolar).not.toHaveBeenCalled();
  });

  it('a recusa do "Agora não" aparece no rodapé', async () => {
    api['agoraNao'] = vi.fn(() => throwError(() => ({ error: { message: 'Essa chamada já saiu.' } })));
    await mesa({ chamadas: [chamada] });
    await tocar('Agora não');
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('Essa chamada já saiu.');
  });

  async function emColuna() {
    tela.celular.set(false);
    tela.duasListas.set(true);
    por(fixture.componentInstance, 'emColuna', true);
    await mesa();
    await new Promise((r) => setTimeout(r, 20));
    await atualizar();
  }
  const menu = () => Array.from(document.body.querySelectorAll<HTMLElement>('.p-menu a, .p-menu [data-pc-section="itemcontent"] > *'));

  it('em coluna não há gaveta nem fundo, e a mesa fica numa coluna só', async () => {
    await emColuna();
    expect(document.querySelector('.p-drawer')).toBeNull();
    expect(document.querySelector('.p-drawer-mask, .p-overlay-mask')).toBeNull();
    const coluna = fixture.nativeElement.querySelector('aside[aria-label="Mesa online"]')!;
    expect(coluna.querySelector('app-mesa-desenhada')).not.toBeNull();
    expect(coluna.querySelector('.corpo')!.classList).not.toContain('lado');
    await tocar('Fechar');
    expect(fechou).toHaveBeenCalled();
  });

  it('"Ver a mesa grande" só em coluna', async () => {
    const ampliar = vi.fn<() => void>();
    fixture.componentInstance.ampliar.subscribe(() => ampliar());
    await mesa();
    await tocar('Mais opções da mesa');
    expect(menu().some((a) => a.textContent!.includes('Ver a mesa grande'))).toBe(false);
    await tocar('Mais opções da mesa');
    await emColuna();
    await tocar('Mais opções da mesa');
    menu().find((a) => a.textContent!.includes('Ver a mesa grande'))!.click();
    await new Promise((r) => setTimeout(r, 50));
    expect(ampliar).toHaveBeenCalled();
  });
});
