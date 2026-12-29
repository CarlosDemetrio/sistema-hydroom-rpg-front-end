import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Component, EventEmitter, Input, Output, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Chamada, EstadoDaMesa, Jogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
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
  @Input() escondida = false;
  @Output() guardar = new EventEmitter<void>();
  @Output() verFicha = new EventEmitter<void>();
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
  @Input() emColuna = false;
  @Output() ampliar = new EventEmitter<void>();
  @Output() fechar = new EventEmitter<void>();
  @Output() rolar = new EventEmitter<Chamada | null>();
  @Output() adiou = new EventEmitter<string>();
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
  let faixa: ReturnType<typeof vi.fn<(v: boolean) => void>>;
  const celular = signal(false);
  const deitado = signal(false);
  const duasListas = signal(false);
  let aoLado: ReturnType<typeof vi.fn<(v: boolean) => void>>;

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    leituras = [];
    celular.set(false);
    deitado.set(false);
    duasListas.set(false);
    avisos = new Subject();
    api = { sair: vi.fn(() => of(undefined)), entrar: vi.fn(() => of({ aberta: true })), agoraNao: vi.fn(() => of(undefined)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: TempoRealService, useValue: { conectado: signal(true), mesa: () => avisos, voltas: () => new Subject() } },
        { provide: TelaCelular, useValue: { celular, deitado, duasListas } },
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
    faixa = vi.fn<(v: boolean) => void>();
    fixture.componentInstance.faixa.subscribe((v) => faixa(v));
    aoLado = vi.fn<(v: boolean) => void>();
    fixture.componentInstance.aoLado.subscribe((v) => aoLado(v));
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
    expect(texto()).toBe('Mesa online Nenhuma jogada ainda');
    await mesa({ jogadas: [jogada('b', 2, { anulada: true }), jogada('a', 1)] });
    store.pousar('a');
    store.concluir('a');
    await atualizar();
    expect(texto()).toBe('Mesa online Bia tirou 23 em Furtividade');
    await mesa({ jogadas: [{ id: 's', quem: 'Mestre', total: 27, em: '2026-12-28T10:05:00', soTotal: true, anulada: false }] });
    expect(texto()).toBe('Mesa online Mestre tirou 27');
  });

  it('na linha, quem corta é o nome; o total e o teste ficam num trecho à parte', async () => {
    await mesa();
    await mesa({ jogadas: [jogada('a', 1)] });
    const parte = (classe: string) => document.querySelector(`.troca strong .${classe}`)!.textContent!.trim();
    expect(parte('quem')).toBe('Bia');
    expect(parte('resto')).toBe('está rolando…');
    store.pousar('a');
    await atualizar();
    expect(parte('quem')).toBe('Bia');
    expect(parte('resto')).toBe('tirou 23 em Furtividade');
  });

  it('enquanto o dado rola, a linha não conta o total', async () => {
    await mesa();
    await mesa({ jogadas: [jogada('a', 1)] });
    expect(texto()).toBe('Mesa online Bia está rolando…');
    store.pousar('a');
    await atualizar();
    expect(texto()).toContain('tirou 23');
  });

  it('tocar na linha abre a mesa e avisa a ficha; fechar devolve', async () => {
    await mesa();
    await tocar('Mesa online Nenhuma jogada ainda');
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
    expect(texto()).toContain('O Mestre chamou · mais 1 Furtividade');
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
    await tocar('Mesa online Nenhuma jogada ainda');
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
    expect(texto()).toBe('Mesa online Nenhuma jogada ainda');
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
    await tocar('Mesa online Nenhuma jogada ainda');
    avisos.next();
    leituras.at(-1)!.next({ aberta: false });
    await atualizar();
    expect(texto()).toBeNull();
    expect(el.textContent).toContain('tela da mesa');
  });

  const linha = () => el.querySelector<HTMLElement>('.linha')!;

  it.each([
    ['celular', true, false, ['embaixo', 'sobre-abas']],
    ['celular deitado', true, true, ['embaixo']],
    ['computador', false, false, []],
  ])('a faixa no %s', async (_nome, eCelular, eDeitado, classes) => {
    celular.set(eCelular);
    deitado.set(eDeitado);
    await mesa();
    expect(Array.from(linha().classList).filter((c) => c !== 'linha')).toEqual(classes);
  });

  it('com chamada, a troca abre a mesa, "Rolar" a janela e "Agora não" responde, cada um só o seu', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await tocar('O Mestre chamou Furtividade');
    expect(el.textContent).toContain('tela da mesa');
    expect(el.textContent).not.toContain('janela de rolar');
    expect(api['agoraNao']).not.toHaveBeenCalled();
    TelaFalsa.aberta.fechar.emit();
    await atualizar();
    await tocar('Rolar');
    expect(el.textContent).toContain('janela de rolar');
    expect(el.textContent).not.toContain('tela da mesa');
    expect(api['agoraNao']).not.toHaveBeenCalled();
    JanelaFalsa.aberta.fechar.emit();
    await atualizar();
    await tocar('Agora não');
    expect(api['agoraNao']).toHaveBeenCalledOnce();
    expect(el.textContent).not.toContain('tela da mesa');
    expect(el.textContent).not.toContain('janela de rolar');
  });

  it('chamada sem ter entrado: não há troca, há "Rolar"', async () => {
    await mesa({ entrei: false, chamadas: [chamada('p1', 'Furtividade')] });
    expect(el.querySelector('button.troca')).toBeNull();
    expect(linha().querySelector('.troca')!.textContent).toContain('Furtividade');
    expect(botao('Rolar')).toBeDefined();
  });

  it('avisa a ficha quando a faixa entra e quando sai', async () => {
    await mesa();
    expect(faixa).toHaveBeenLastCalledWith(true);
    avisos.next();
    leituras.at(-1)!.next({ aberta: false });
    await atualizar();
    expect(faixa).toHaveBeenLastCalledWith(false);
  });

  async function abrirAMesa() {
    el.querySelector<HTMLButtonElement>('.linha button.troca')!.click();
    await atualizar();
  }

  it('celular com a mesa aberta: a faixa inteira é a volta, com chamada ou sem', async () => {
    celular.set(true);
    por(fixture.componentInstance, 'aba', 'Mochila');
    await mesa();
    await abrirAMesa();
    expect(texto()).toBe('Voltar à ficha Mochila');
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    expect(texto()).toBe('O Mestre chamou: FurtividadeVoltar à ficha Mochila');
    await tocar('Voltar à ficha Mochila');
    expect(el.textContent).not.toContain('tela da mesa');
    expect(api['sair']).not.toHaveBeenCalled();
    expect(texto()).toContain('O Mestre chamou');
  });

  it('a ficha fecha a mesa que a cobre; no computador não há o que fechar', async () => {
    await mesa();
    await abrirAMesa();
    expect(fixture.componentInstance.voltarAFicha()).toBe(false);
    celular.set(true);
    await atualizar();
    expect(fixture.componentInstance.voltarAFicha()).toBe(true);
    await atualizar();
    expect(el.textContent).not.toContain('tela da mesa');
    expect(fixture.componentInstance.voltarAFicha()).toBe(false);
  });

  it('"Agora não" de dentro da mesa tira a chamada da faixa', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await abrirAMesa();
    TelaFalsa.aberta.adiou.emit('p1');
    await atualizar();
    expect([...TelaFalsa.aberta.adiadas]).toEqual(['p1']);
    expect(texto()).toContain('Nenhuma jogada ainda');
  });

  it('janela guardada: "Rolar" da mesma chamada devolve a mesma; outra chamada, outra janela', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await tocar('Rolar');
    const primeira = JanelaFalsa.aberta;
    primeira.guardar.emit();
    await atualizar();
    expect(primeira.escondida).toBe(true);
    await tocar('Rolar');
    expect(JanelaFalsa.aberta).toBe(primeira);
    expect(primeira.escondida).toBe(false);
    primeira.guardar.emit();
    await atualizar();
    await abrirAMesa();
    TelaFalsa.aberta.rolar.emit(chamada('p2', 'Ofício'));
    await atualizar();
    expect(JanelaFalsa.aberta).not.toBe(primeira);
    expect(JanelaFalsa.aberta.escondida).toBe(false);
  });

  it('guardada, some com a chamada cancelada ou a mesa encerrada; "Agora não" não apaga', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await tocar('Rolar');
    JanelaFalsa.aberta.guardar.emit();
    await atualizar();
    await tocar('Agora não');
    expect(el.textContent).toContain('janela de rolar');
    await mesa({ chamadas: [] });
    expect(el.textContent).not.toContain('janela de rolar');

    await mesa({ chamadas: [chamada('p3', 'Ofício')] });
    await tocar('Rolar');
    JanelaFalsa.aberta.guardar.emit();
    await atualizar();
    avisos.next();
    leituras.at(-1)!.next({ aberta: false });
    await atualizar();
    expect(el.textContent).not.toContain('janela de rolar');
  });

  it('guardada não conta como mesa em uso nem cobre a mesa', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await tocar('Rolar');
    JanelaFalsa.aberta.guardar.emit();
    await atualizar();
    expect(emUso).toHaveBeenLastCalledWith(false);
    await abrirAMesa();
    expect(TelaFalsa.aberta.coberta).toBe(false);
  });

  it('"Ver a ficha" com a mesa aberta por baixo fecha as duas', async () => {
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    await abrirAMesa();
    TelaFalsa.aberta.rolar.emit(chamada('p1', 'Furtividade'));
    await atualizar();
    JanelaFalsa.aberta.verFicha.emit();
    await atualizar();
    expect(el.textContent).not.toContain('tela da mesa');
    expect(JanelaFalsa.aberta.escondida).toBe(true);
  });

  const telas = () => el.querySelectorAll('app-tela-da-mesa').length;
  async function encerrar() {
    avisos.next();
    leituras.at(-1)!.next({ aberta: false });
    await atualizar();
  }

  it('computador largo: quem entrou já vê a mesa ao lado, sem faixa', async () => {
    duasListas.set(true);
    await mesa();
    expect(telas()).toBe(1);
    expect(TelaFalsa.aberta.emColuna).toBe(true);
    expect(texto()).toBeNull();
    expect(el.classList).toContain('ao-lado');
    expect(faixa).toHaveBeenLastCalledWith(false);
    expect(aoLado).toHaveBeenLastCalledWith(true);
    expect(emUso).toHaveBeenLastCalledWith(false);
  });

  it('computador largo sem ter entrado: a faixa convida; entrando, a mesa vem ao lado', async () => {
    duasListas.set(true);
    await mesa({ entrei: false });
    expect(telas()).toBe(0);
    expect(botao('Entrar')).toBeDefined();
    await mesa();
    expect(telas()).toBe(1);
  });

  it('fechar a coluna traz a faixa, e tocar nela traz a coluna de volta', async () => {
    duasListas.set(true);
    await mesa();
    TelaFalsa.aberta.fechar.emit();
    await atualizar();
    expect(telas()).toBe(0);
    expect(faixa).toHaveBeenLastCalledWith(true);
    expect(aoLado).toHaveBeenLastCalledWith(false);
    expect(el.classList).not.toContain('ao-lado');
    await abrirAMesa();
    expect(TelaFalsa.aberta.emColuna).toBe(true);
    expect(emUso).toHaveBeenLastCalledWith(true);
  });

  it.each([['de 768 a 1279 px', false], ['no celular', true]])('%s a mesa não abre sozinha', async (_nome, eCelular) => {
    celular.set(eCelular);
    await mesa();
    expect(telas()).toBe(0);
    expect(texto()).toContain('Mesa online');
    await abrirAMesa();
    expect(TelaFalsa.aberta.emColuna).toBe(false);
  });

  it('mesa grande: uma só tela, e fechar volta à coluna', async () => {
    duasListas.set(true);
    await mesa();
    TelaFalsa.aberta.ampliar.emit();
    await atualizar();
    expect(telas()).toBe(1);
    expect(TelaFalsa.aberta.emColuna).toBe(false);
    TelaFalsa.aberta.fechar.emit();
    await atualizar();
    expect(TelaFalsa.aberta.emColuna).toBe(true);
  });

  it('"Ver a ficha" ao lado: a coluna fica; na mesa grande, fecha só a grande', async () => {
    duasListas.set(true);
    await mesa({ chamadas: [chamada('p1', 'Furtividade')] });
    TelaFalsa.aberta.ampliar.emit();
    await atualizar();
    TelaFalsa.aberta.rolar.emit(chamada('p1', 'Furtividade'));
    await atualizar();
    JanelaFalsa.aberta.verFicha.emit();
    await atualizar();
    expect(TelaFalsa.aberta.emColuna).toBe(true);
    expect(JanelaFalsa.aberta.escondida).toBe(true);
  });

  it('encerrada: a coluna que abriu sozinha some', async () => {
    duasListas.set(true);
    await mesa();
    await encerrar();
    expect(telas()).toBe(0);
    expect(aoLado).toHaveBeenLastCalledWith(false);
    expect(emUso).toHaveBeenLastCalledWith(false);
  });

  it('encerrada: a mesa que a pessoa abriu fica para ler', async () => {
    duasListas.set(true);
    await mesa();
    TelaFalsa.aberta.fechar.emit();
    await atualizar();
    await abrirAMesa();
    await encerrar();
    expect(telas()).toBe(1);
    expect(emUso).toHaveBeenLastCalledWith(true);
  });
});

// O jsdom não mede largura: confere a regra que deixa "Nenhuma jogada ainda" inteira
describe('faixa da mesa: o texto ocupa a largura (FE-241)', () => {
  const css = readFileSync(resolve(process.cwd(),
    'src/app/features/jogador/pages/ficha-detail/components/mesa-na-ficha/mesa-na-ficha.component.ts'), 'utf8');

  it('o bloco do texto cresce e o teto do resto só vale quando há nome', () => {
    expect(css).toMatch(/\.troca > span \{ flex: 1; min-width: 0; \}/);
    expect(css).toMatch(/\.quem ~ \.resto \{ max-width: calc\(100% - 4ch\); \}/);
    expect(css).not.toMatch(/^\s*\.resto \{[^}]*max-width/m);
  });
});
