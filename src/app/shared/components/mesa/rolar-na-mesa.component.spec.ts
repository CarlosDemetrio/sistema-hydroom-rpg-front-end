import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, Output, ɵSIGNAL as SIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FichaResumo } from '@core/models/ficha.model';
import type { Chamada, Jogada, JogarRequest } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { MesaStore } from './mesa.store';
import { RolarNaMesaComponent } from './rolar-na-mesa.component';

@Component({
  selector: 'app-janela-da-carteira',
  template: '<h2>{{ titulo }}</h2><ng-content /><ng-content select="[rodape]" />',
})
class JanelaFalsaComponent {
  @Input() titulo = '';
  @Input() travada = false;
  @Output() fechar = new EventEmitter<void>();
}

const RESUMO = {
  origens: {
    atributos: [],
    aptidoes: [{ id: 1, configId: 3, nome: 'Furtividade', total: 6, origens: [] }, { id: 2, configId: 4, nome: 'Ofício', total: 1, origens: [] }],
    bonus: [{ id: 3, configId: 9, nome: 'Defesa', total: -1, origens: [] }],
  },
} as unknown as FichaResumo;

const jogada = (extra: object = {}): Jogada => ({
  id: 'j1', quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 17 }], bonus: 6, ajuste: 0,
  total: 23, em: '2026-12-28T10:00:00', fisico: false, sorte: false, minha: true, anulada: false, ...extra,
});

/** Em JIT o `setInput` não acha as entradas de sinal */
function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

interface Opcoes {
  mestre?: boolean;
  chamada?: Chamada;
  resumo?: FichaResumo | null;
  desligadas?: string[];
  noFisico?: boolean;
}

describe('RolarNaMesaComponent', () => {
  let pedidos: { jogoId: number; corpo: JogarRequest; resposta: Subject<Jogada> }[];
  let fixture: ComponentFixture<RolarNaMesaComponent>;
  let el: HTMLElement;
  let rolou: ReturnType<typeof vi.fn<(j: Jogada) => void>>;
  let fechou: ReturnType<typeof vi.fn<() => void>>;
  let recebidas: Jogada[];

  beforeEach(() => {
    pedidos = [];
    recebidas = [];
  });
  afterEach(() => vi.useRealTimers());

  async function abrir(o: Opcoes = {}) {
    const desligadas = o.desligadas ?? [];
    TestBed.configureTestingModule({
      providers: [
        { provide: MesaStore, useValue: { receber: (j: Jogada) => recebidas.push(j) } },
        {
          provide: PartesJogoService,
          useValue: {
            ligada: (parte: string) => !desligadas.includes(parte),
            dadoDosTestes: () => (desligadas.includes('DADO_TESTE') ? null : 20),
          },
        },
        {
          provide: MesaApiService,
          useValue: {
            jogar: (jogoId: number, corpo: JogarRequest) => {
              const resposta = new Subject<Jogada>();
              pedidos.push({ jogoId, corpo, resposta });
              return resposta;
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(RolarNaMesaComponent, {
      remove: { imports: [JanelaDaCarteiraComponent] },
      add: { imports: [JanelaFalsaComponent] },
    });
    fixture = TestBed.createComponent(RolarNaMesaComponent);
    const comp = fixture.componentInstance;
    por(comp, 'jogoId', 1);
    por(comp, 'fichaId', o.resumo === null ? null : 7);
    por(comp, 'resumo', o.resumo === undefined ? RESUMO : o.resumo);
    por(comp, 'chamada', o.chamada ?? null);
    por(comp, 'mestre', !!o.mestre);
    por(comp, 'comecarNoFisico', !!o.noFisico);
    rolou = vi.fn<(j: Jogada) => void>();
    fechou = vi.fn<() => void>();
    comp.rolou.subscribe((j) => rolou(j));
    comp.fechar.subscribe(() => fechou());
    el = fixture.nativeElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => el.textContent!.replace(/\s+/g, ' ');
  const botao = (nome: string) => Array.from(el.querySelectorAll('button'))
    .find((b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === nome);
  async function tocar(nome: string) {
    const b = botao(nome);
    expect(b, nome).toBeDefined();
    b!.click();
    await atualizar();
  }
  async function escrever(rotulo: string, valor: string, indice = 0) {
    const campo = el.querySelectorAll<HTMLInputElement>(`input[aria-label="${rotulo}"]`)[indice];
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }
  const teste = () => tocar('Furtividade +6');

  it('o pedido leva o teste escolhido e nunca bônus nem total', async () => {
    await abrir();
    await teste();
    expect(texto()).toContain('Furtividade +6');
    await tocar('Mais um no ajuste');
    await tocar('Rolar');
    const { jogoId, corpo } = pedidos[0];
    expect(jogoId).toBe(1);
    expect(corpo).toEqual({ chave: corpo.chave, fichaId: 7, tipo: 'APTIDAO', configId: 3, ajuste: 1 });
    expect(corpo.chave).toMatch(/^[A-Za-z0-9-]{8,40}$/);
  });

  it('busca a aptidão sem ligar para acento', async () => {
    await abrir();
    await escrever('Buscar aptidão', 'oficio');
    expect(botao('Ofício +1')).toBeDefined();
    expect(botao('Furtividade +6')).toBeUndefined();
  });

  it('o ajuste fica entre −99 e 99', async () => {
    await abrir();
    await teste();
    for (let i = 0; i < 101; i++) botao('Menos um no ajuste')!.click();
    await atualizar();
    await tocar('Rolar');
    expect(pedidos[0].corpo.ajuste).toBe(-99);
  });

  it('dados livres: junta, tira, soma e diz para quê', async () => {
    await abrir({ resumo: null, mestre: true });
    expect(botao('Aptidão')).toBeUndefined();
    await tocar('Juntar um d6');
    await tocar('Juntar um d6');
    await tocar('Juntar um d100');
    await tocar('Juntar um d4');
    await tocar('Tirar um d4, tem 1');
    await escrever('Somar ao total', '-3');
    await escrever('Para quê?', ' dano ');
    await tocar('Continuar');
    await tocar('Rolar');
    const { corpo } = pedidos[0];
    expect(corpo).toEqual({
      chave: corpo.chave, tipo: 'LIVRE', livre: { grupos: [{ faces: 6, quantos: 2 }, { faces: 100, quantos: 1 }], soma: -3 },
      titulo: 'dano', ajuste: 0, visibilidade: 'ESCONDIDA',
    });
  });

  it('não passa de 30 dados', async () => {
    await abrir({ resumo: null });
    for (let i = 0; i < 31; i++) botao('Juntar um d6')!.click();
    await atualizar();
    expect(botao('Tirar um d6, tem 30')).toBeDefined();
  });

  it('o Mestre sem tocar em nada manda ESCONDIDA; o jogador não vê "Quem vê"', async () => {
    await abrir({ mestre: true });
    await teste();
    expect(texto()).toContain('Quem vê');
    await tocar('Rolar');
    expect(pedidos[0].corpo.visibilidade).toBe('ESCONDIDA');

    TestBed.resetTestingModule();
    await abrir();
    await teste();
    expect(texto()).not.toContain('Quem vê');
  });

  it('em "Quem vê", o apoio do Mestre muda ao escolher "Todos"', async () => {
    await abrir({ mestre: true });
    await teste();
    expect(texto()).toContain('Você pode mostrar depois.');
    // As opções do p-selectbutton não são <button>
    Array.from(el.querySelectorAll<HTMLElement>('p-togglebutton')).find((o) => o.textContent!.trim() === 'Todos')!.click();
    await atualizar();
    expect(texto()).toContain('À vista: todos veem os dados e o bônus.');
    expect(texto()).not.toContain('Você pode mostrar depois.');
  });

  it('com ROLAR_DADOS desligado não há "Rolar": só o dado físico', async () => {
    await abrir({ desligadas: ['ROLAR_DADOS'] });
    await teste();
    expect(botao('Rolar')).toBeUndefined();
    expect(botao('Digitar dado físico')).toBeUndefined();
    expect(botao('Enviar resultado')!.disabled).toBe(true);
    await escrever('d20', '21');
    expect(botao('Enviar resultado')!.disabled).toBe(true);
    await escrever('d20', '12');
    await tocar('Enviar resultado');
    expect(pedidos[0].corpo.fisicos).toEqual([12]);
  });

  it('ascensão pede dois números no dado físico', async () => {
    const resumo = { ...RESUMO, renascimento: { dadoAscensao: { nome: 'Dado da ascensão', faces: 6 } } } as unknown as FichaResumo;
    await abrir({ resumo });
    await teste();
    await tocar('Digitar dado físico');
    await escrever('d20', '17');
    expect(botao('Enviar resultado')!.disabled).toBe(true);
    await escrever('Dado da ascensão', '4');
    await tocar('Enviar resultado');
    expect(pedidos[0].corpo.fisicos).toEqual([17, 4]);
  });

  it('com chamada vai direto, o ajuste não muda e vai o pedidoId', async () => {
    const chamada: Chamada = { id: 'p1', fichaId: 7, titulo: 'Furtividade', tipo: 'APTIDAO', configId: 3, ajuste: -2 };
    await abrir({ chamada, mestre: true });
    expect(texto()).toContain('Furtividade +6');
    expect(texto()).toContain('Ajuste do Mestre: −2');
    expect(botao('Mais um no ajuste')).toBeUndefined();
    expect(botao('Voltar')).toBeUndefined();
    expect(texto()).not.toContain('Quem vê');
    await tocar('Rolar');
    const { corpo } = pedidos[0];
    expect(corpo).toEqual({ chave: corpo.chave, fichaId: 7, tipo: 'APTIDAO', configId: 3, ajuste: -2, pedidoId: 'p1' });
  });

  it('com a resposta, entrega a jogada à mesa e fecha, sem mostrar total nem dado', async () => {
    await abrir();
    await teste();
    await tocar('Rolar');
    pedidos[0].resposta.next(jogada());
    await atualizar();
    expect(recebidas).toEqual([jogada()]);
    expect(rolou).toHaveBeenCalledWith(jogada());
    expect(fechou).toHaveBeenCalledTimes(1);
    expect(texto()).not.toContain('23');
    expect(el.querySelector('app-mesa-de-dados')).toBeNull();
  });

  it('sem resposta: trava o resto e "Tentar de novo" manda a mesma chave', async () => {
    await abrir({ mestre: true });
    await teste();
    await tocar('Rolar');
    expect(botao('Voltar')!.disabled).toBe(true);
    expect(botao('Mais um no ajuste')!.disabled).toBe(true);
    pedidos[0].resposta.error(new HttpErrorResponse({ status: 0 }));
    await atualizar();
    expect(texto()).toContain('Sem resposta do servidor. Tentar de novo não rola outra vez.');
    expect(botao('Rolar')).toBeUndefined();
    expect(botao('Digitar dado físico')).toBeUndefined();
    expect(botao('Voltar')!.disabled).toBe(true);
    await tocar('Tentar de novo');
    expect(pedidos[1].corpo).toEqual(pedidos[0].corpo);
  });

  it('15 s sem resposta vale como sem resposta', async () => {
    await abrir();
    await teste();
    vi.useFakeTimers();
    botao('Rolar')!.click();
    vi.advanceTimersByTime(15_000);
    fixture.detectChanges();
    expect(texto()).toContain('Sem resposta do servidor');
  });

  it('recusa mostra o texto do servidor; a rolagem seguinte leva outra chave', async () => {
    await abrir();
    await teste();
    await tocar('Rolar');
    pedidos[0].resposta.error(new HttpErrorResponse({ status: 422, error: { message: 'Espere o Mestre chamar.' } }));
    await atualizar();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Espere o Mestre chamar.');
    await tocar('Rolar');
    expect(pedidos[1].corpo.chave).not.toBe(pedidos[0].corpo.chave);
  });

  it('mesa encerrada: diz e só deixa fechar', async () => {
    await abrir();
    await teste();
    await tocar('Rolar');
    pedidos[0].resposta.error(new HttpErrorResponse({ status: 409, error: { message: 'A mesa online está encerrada.' } }));
    await atualizar();
    expect(texto()).toContain('O Mestre encerrou a mesa.');
    expect(botao('Rolar')).toBeUndefined();
    await tocar('Fechar');
    expect(fechou).toHaveBeenCalled();
  });

  it('some o que a parte desligada ou a falta de ficha tiram', async () => {
    await abrir({ desligadas: ['APTIDOES'] });
    expect(botao('Aptidão')).toBeUndefined();
    expect(botao('Defesa −1')).toBeDefined();

    TestBed.resetTestingModule();
    await abrir({ desligadas: ['DADO_TESTE'] });
    expect(botao('Bônus')).toBeUndefined();
    expect(botao('Juntar um d20')).toBeDefined();
  });

  it('(FE-218B) "Digitar por Duda" abre já no dado físico, e dá para voltar ao aplicativo', async () => {
    await abrir({ mestre: true, chamada: { id: 'p1', fichaId: 7, titulo: 'Furtividade', tipo: 'APTIDAO', configId: 3, ajuste: 0 }, noFisico: true });
    expect(el.querySelector('input[aria-label="d20"]')).not.toBeNull();
    expect(el.textContent).toContain('Enviar resultado');
    expect(el.textContent).toContain('Rolar no aplicativo');
  });

  const chamadaDoJogador: Chamada = { id: 'p1', fichaId: 7, titulo: 'Furtividade', tipo: 'APTIDAO', configId: 3, ajuste: 0 };
  const janela = () => fixture.debugElement.query(By.directive(JanelaFalsaComponent))?.componentInstance as JanelaFalsaComponent;
  async function esconder(sim: boolean) {
    por(fixture.componentInstance, 'escondida', sim);
    await atualizar();
  }
  function ouvir() {
    const guardar = vi.fn<() => void>();
    const verFicha = vi.fn<() => void>();
    fixture.componentInstance.guardar.subscribe(() => guardar());
    fixture.componentInstance.verFicha.subscribe(() => verFicha());
    return { guardar, verFicha };
  }

  it('com chamada de jogador, fechar guarda: o digitado e o modo físico voltam', async () => {
    await abrir({ chamada: chamadaDoJogador });
    const { guardar, verFicha } = ouvir();
    await tocar('Digitar dado físico');
    await escrever('d20', '14');
    janela().fechar.emit();
    await atualizar();
    expect(guardar).toHaveBeenCalledOnce();
    expect(fechou).not.toHaveBeenCalled();
    await esconder(true);
    expect(el.querySelector('app-janela-da-carteira')).toBeNull();
    await esconder(false);
    expect(el.querySelector<HTMLInputElement>('input[aria-label="d20"]')!.value).toBe('14');
    await tocar('Ver a ficha');
    expect(verFicha).toHaveBeenCalledOnce();
    await tocar('Enviar resultado');
    expect(pedidos[0].corpo.fisicos).toEqual([14]);
    expect(botao('Ver a ficha')!.disabled).toBe(true);
  });

  it('em "Sem resposta", guardar e voltar mantém a chave do pedido', async () => {
    await abrir({ chamada: chamadaDoJogador });
    await tocar('Rolar');
    pedidos[0].resposta.error(new HttpErrorResponse({ status: 0 }));
    await atualizar();
    await esconder(true);
    await esconder(false);
    await tocar('Tentar de novo');
    expect(pedidos[1].corpo.chave).toBe(pedidos[0].corpo.chave);
  });

  it.each([
    ['sem chamada', {} as Opcoes],
    ['do Mestre com chamada', { mestre: true, chamada: chamadaDoJogador } as Opcoes],
  ])('%s: fechar descarta, e não há "Ver a ficha"', async (_nome, opcoes) => {
    await abrir(opcoes);
    const { guardar } = ouvir();
    if (!opcoes.chamada) await teste();
    expect(botao('Ver a ficha')).toBeUndefined();
    janela().fechar.emit();
    expect(fechou).toHaveBeenCalledOnce();
    expect(guardar).not.toHaveBeenCalled();
  });
});
