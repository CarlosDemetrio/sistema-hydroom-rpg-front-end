import { Component, Input, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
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
  /** Falso: aparelho sem 3D */
  static tem3d = true;
  static onde: string[] = [];
  static limpezas = 0;
  @Input() lugar = 'solto';
  temDado = false;
  rolar(dados: unknown): Promise<void> {
    MesaFalsaComponent.lancados.push(dados);
    MesaFalsaComponent.onde.push(this.lugar);
    this.temDado = MesaFalsaComponent.tem3d;
    if (!this.temDado) return Promise.resolve();
    return new Promise((r) => (MesaFalsaComponent.pousar = r));
  }
  pular(): void {
    MesaFalsaComponent.pousar();
  }
  desenhado(): Promise<boolean> {
    return Promise.resolve(this.temDado);
  }
  limpar(): void {
    if (this.temDado) MesaFalsaComponent.limpezas++;
    this.temDado = false;
    MesaFalsaComponent.pousar();
  }
}

/** Em JIT o `setInput` não acha as entradas de sinal */
function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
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
    Object.assign(MesaFalsaComponent, { lancados: [], onde: [], limpezas: 0, tem3d: true, pousar: () => undefined });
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

  describe('(FE-230B) no centro da mesa', () => {
    let centro: ComponentFixture<DadoDaMesaComponent>;
    let noMeio: HTMLElement;

    /** O `abrir` já montou o cartão (`fixture`); aqui entra a peça do centro */
    async function doisLugares() {
      await abrir();
      centro = TestBed.createComponent(DadoDaMesaComponent);
      noMeio = centro.nativeElement;
      por(centro.componentInstance, 'lugar', 'centro');
      await entrarNaMesa();
      await ambos();
    }

    async function ambos(ms = 0) {
      for (let i = 0; i < 3; i++) {
        fixture.detectChanges();
        centro.detectChanges();
        await vi.advanceTimersByTimeAsync(i ? 0 : ms);
      }
      fixture.detectChanges();
      centro.detectChanges();
    }

    async function joga(j: Jogada) {
      store.receber(j);
      await ambos();
    }

    async function cobrir(sim: boolean) {
      por(centro.componentInstance, 'coberta', sim);
      await ambos();
    }

    async function parar() {
      MesaFalsaComponent.pousar();
      await ambos();
    }

    const meio = () => noMeio.textContent!.replace(/\s+/g, ' ').trim();
    const anuncios = () => [fixture.nativeElement, noMeio]
      .map((e: HTMLElement) => e.querySelector('[role="status"]')!.textContent!.trim()).filter(Boolean);
    const total = () => noMeio.querySelector('.total')!.textContent!.trim();
    const linhas = () => [...noMeio.querySelectorAll('.resultado > *')].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    const semDado = () => noMeio.querySelector('.palco-do-centro')!.classList.contains('vazio');
    const toque = async () => {
      noMeio.querySelector<HTMLElement>('.toque')!.click();
      await ambos();
    };

    afterEach(() => vi.unstubAllGlobals());

    it('vazia diz que não há jogada, e tocar não faz nada', async () => {
      await doisLugares();
      expect(meio()).toContain('Nenhuma jogada ainda');
      expect(meio()).toContain('O Mestre chama quem rola.');
      await toque();
      expect(MesaFalsaComponent.lancados).toEqual([]);
    });

    it('com a mesa à vista só o centro lança e o cartão não aparece', async () => {
      await doisLugares();
      await joga(jogada('a'));
      expect(MesaFalsaComponent.onde).toEqual(['centro']);
      expect(cartao()).toBeNull();
      expect(linhas()).toEqual(['Bia', 'Furtividade', '…']);
      expect(meio()).not.toContain('d20');
      expect(semDado()).toBe(false);
      expect(noMeio.querySelector('button')!.textContent!.trim()).toBe('Pular');
      expect(anuncios()).toEqual(['Bia está rolando…']);

      await parar();
      expect(total()).toBe('23');
      expect(meio()).toContain('d20 17 + 6');
      expect(noMeio.querySelector('button')).toBeNull();
      expect(anuncios()).toEqual(['Bia rolou Furtividade: 23']);
    });

    it('sem a mesa à vista, só o cartão lança', async () => {
      let avisar!: IntersectionObserverCallback;
      vi.stubGlobal('IntersectionObserver', class {
        constructor(aviso: IntersectionObserverCallback) { avisar = aviso; }
        observe(): void {}
        disconnect(): void {}
      });
      const ver = async (razao: number) => {
        avisar([{ isIntersecting: razao > 0, intersectionRatio: razao } as IntersectionObserverEntry], {} as IntersectionObserver);
        await ambos();
      };
      await doisLugares();
      await ver(0.3);
      await joga(jogada('a'));
      expect(MesaFalsaComponent.onde).toEqual(['solto']);
      expect(cartao()).not.toBeNull();
      await parar();
      await ambos(2500);

      await ver(0.8);
      await joga(jogada('bb', 12));
      expect(MesaFalsaComponent.onde).toEqual(['solto', 'centro']);
      expect(cartao()).toBeNull();
    });

    it('coberta manda o próximo dado para o cartão', async () => {
      await doisLugares();
      await cobrir(true);
      await joga(jogada('a'));
      expect(MesaFalsaComponent.onde).toEqual(['solto']);
      expect(cartao()).not.toBeNull();
    });

    it('trocar de lugar no meio não lança de novo: dado parado, total e um anúncio só', async () => {
      await doisLugares();
      await cobrir(true);
      await joga(jogada('a'));
      await cobrir(false);
      expect(cartao()).toBeNull();
      expect(total()).toBe('23');
      expect(semDado()).toBe(false);
      expect(anuncios()).toEqual(['Bia rolou Furtividade: 23']);
      expect(store.rolando().size).toBe(0);
    });

    it('cobrir o centro com o dado rolando tira o 3D de lá e o cartão mostra o total', async () => {
      await doisLugares();
      await joga(jogada('a'));
      await cobrir(true);
      expect(MesaFalsaComponent.limpezas).toBe(1);
      expect(cartao()!.textContent).toContain('23');
      expect(anuncios()).toEqual(['Bia rolou Furtividade: 23']);
    });

    it('o resultado e o dado ficam depois de 2,5 s; dado físico tira o dado e mostra o total', async () => {
      await doisLugares();
      await joga(jogada('a'));
      await parar();
      await ambos(2500);
      expect(store.atual()).toBeNull();
      expect(total()).toBe('23');
      expect(semDado()).toBe(false);
      expect(anuncios()).toEqual([]);

      await joga({ ...jogada('bb', 12), fisico: true } as Jogada);
      expect(total()).toBe('12');
      expect(meio()).toContain('d20 17 + 6 · dado físico');
      expect(semDado()).toBe(true);
      expect(MesaFalsaComponent.limpezas).toBe(1);
    });

    it('anular a última volta para a anterior, sem dado', async () => {
      await doisLugares();
      await joga({ ...jogada('a', 8), fisico: true } as Jogada);
      await joga(jogada('bb', 12));
      await parar();
      await ambos(2500);
      expect(total()).toBe('12');
      await joga({ ...jogada('bb', 12), anulada: true } as Jogada);
      expect(total()).toBe('8');
      expect(semDado()).toBe(true);
    });

    it('só o total: quem e o total, mais nada', async () => {
      await doisLugares();
      await joga({ id: 'a', quem: 'Mestre', total: 27, em: '2026-12-28T10:00:00', soTotal: true, anulada: false });
      expect(meio()).toBe('Mestre27');
      expect(semDado()).toBe(true);
    });

    it('sem 3D, o total sai na hora, no meio', async () => {
      await doisLugares();
      MesaFalsaComponent.tem3d = false;
      await joga(jogada('a'));
      expect(total()).toBe('23');
      expect(semDado()).toBe(true);
      expect(noMeio.querySelector('.resultado')!.classList).toContain('no-meio');
    });

    it('destaque e segredo só com o dado parado', async () => {
      await doisLugares();
      await joga({ ...jogada('a'), dados: [{ faces: 20, valor: 20 }], visibilidade: 'ESCONDIDA' } as Jogada);
      expect(meio()).not.toContain('natural');
      expect(meio()).not.toContain('Só você vê');
      await parar();
      expect(meio()).toContain('20 natural');
      expect(meio()).toContain('Só você vê');
    });

    it('(FE-235) cada parte do resultado na sua linha: o segredo antes, e o destaque junto da conta', async () => {
      await doisLugares();
      await joga({ ...jogada('a'), dados: [{ faces: 20, valor: 20 }], visibilidade: 'ESCONDIDA' } as Jogada);
      await parar();
      expect(linhas()).toEqual(['Bia', 'Furtividade', '23', 'Só você vê', '20 natural · d20 20 + 6']);
      expect(noMeio.querySelector('.detalhe')!.classList).toContain('curto');
    });

    it('(FE-235) a jogada mais velha chega depois: rola, e o centro volta à última com o dado', async () => {
      await doisLugares();
      // quem rolou recebe a própria (mais nova) antes da do colega
      await joga(jogada('bb', 12));
      await joga(jogada('a'));
      await parar();
      await ambos(2500);
      expect(total()).toBe('…');
      await parar();
      expect(total()).toBe('23');
      await ambos(2500);
      expect(store.atual()).toBeNull();
      expect(total()).toBe('12');
      expect(semDado()).toBe(false);
      expect(MesaFalsaComponent.lancados).toHaveLength(3);
      expect(MesaFalsaComponent.limpezas).toBe(0);
      expect(anuncios()).toEqual([]);
    });

    it('tocar pula; tocar de novo passa para a próxima da fila', async () => {
      await doisLugares();
      await joga(jogada('a'));
      await joga(jogada('bb', 12));
      await toque();
      expect(total()).toBe('23');
      await toque();
      expect(MesaFalsaComponent.lancados).toHaveLength(2);
      expect(total()).toBe('…');
    });

    it('destruir o centro com o dado rolando não prende a linha em "está rolando…"', async () => {
      await doisLugares();
      await joga(jogada('a'));
      centro.destroy();
      await passar();
      await passar();
      expect(cartao()).not.toBeNull();
      await passar(4000);
      expect(store.noCentro()).toBe(false);
      expect(store.rolando().size).toBe(0);
    });
  });
});
