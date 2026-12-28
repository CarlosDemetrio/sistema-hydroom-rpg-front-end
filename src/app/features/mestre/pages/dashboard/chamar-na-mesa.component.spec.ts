import { Component, EventEmitter, Input, Output, ɵSIGNAL as SIGNAL } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { ChamarNaMesaComponent } from './chamar-na-mesa.component';

@Component({ selector: 'app-janela-da-carteira', template: '<h2>{{ titulo }}</h2><ng-content /><ng-content select="[rodape]" />' })
class JanelaFalsa {
  @Input() titulo = '';
  @Input() travada = false;
  @Output() fechar = new EventEmitter<void>();
}

const PERSONAGENS = [
  { id: 1, nome: 'Bia' }, { id: 2, nome: 'Duda' }, { id: 3, nome: 'Lia' }, { id: 4, nome: 'Rui' },
  { id: 9, nome: 'Lobo', isNpc: true }, { id: 10, nome: 'Cão da Bia', donoFichaId: 1 },
];
const RESUMO = { origens: { atributos: [], bonus: [], aptidoes: [{ id: 1, configId: 3, nome: 'Furtividade', total: 6, origens: [] }] } };
const CHAMAR = '/api/v1/jogos/1/mesa/pedidos';

function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

describe('ChamarNaMesaComponent', () => {
  let fixture: ComponentFixture<ChamarNaMesaComponent>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let reler: ReturnType<typeof vi.fn<() => void>>;
  let fechou: ReturnType<typeof vi.fn<() => void>>;

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function abrir(marcados: number[] = [2], querRolar: number[] = [], personagens: object[] = PERSONAGENS) {
    reler = vi.fn<() => void>();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MesaStore, useValue: { reler: () => reler() } },
        { provide: PartesJogoService, useValue: { ligada: () => true, dadoDosTestes: () => 20 } },
      ],
    });
    TestBed.overrideComponent(ChamarNaMesaComponent, {
      remove: { imports: [JanelaDaCarteiraComponent] },
      add: { imports: [JanelaFalsa] },
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ChamarNaMesaComponent);
    por(fixture.componentInstance, 'jogoId', 1);
    por(fixture.componentInstance, 'personagens', personagens);
    por(fixture.componentInstance, 'marcados', marcados);
    por(fixture.componentInstance, 'querRolar', querRolar);
    fechou = vi.fn<() => void>();
    fixture.componentInstance.fechar.subscribe(() => fechou());
    el = fixture.nativeElement;
    await atualizar();
    await lerResumos();
  }

  async function lerResumos() {
    http.match((r) => r.url.endsWith('/resumo')).forEach((p) => p.flush(RESUMO));
    await atualizar();
  }

  afterEach(() => TestBed.resetTestingModule());

  const limpo = (t: string | null) => t!.replace(/\s+/g, ' ').trim();
  const botao = (nome: string) => Array.from(el.querySelectorAll<HTMLElement>("button, p-togglebutton"))
    .find((b) => (b.getAttribute('aria-label') ?? limpo(b.textContent)) === nome);
  async function tocar(nome: string) {
    expect(botao(nome), nome).toBeDefined();
    botao(nome)!.click();
    await atualizar();
  }
  const caixa = (nome: string) => Array.from(el.querySelectorAll('label'))
    .find((l) => limpo(l.textContent).startsWith(nome))!.querySelector('input')!;
  async function marcar(nome: string) {
    caixa(nome).click();
    await atualizar();
    await lerResumos();
  }
  async function escrever(rotulo: string, valor: string) {
    const campo = el.querySelector<HTMLInputElement>(`input[aria-label="${rotulo}"]`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }
  const principal = () => limpo(el.querySelector('[data-principal]')!.textContent);

  it('marca quem estava selecionado; NPC e companheiro não aparecem', async () => {
    await abrir([2, 9]);
    expect(caixa('Duda').checked).toBe(true);
    expect(caixa('Bia').checked).toBe(false);
    expect(el.textContent).not.toContain('Lobo');
    expect(el.textContent).not.toContain('Cão da Bia');
    expect(principal()).toBe('Chamar Duda');
  });

  it('quem quer rolar vem primeiro, com o aviso', async () => {
    await abrir([], [3]);
    const nomes = Array.from(el.querySelectorAll('[data-pessoa]')).map((l) => limpo(l.textContent));
    expect(nomes[0]).toBe('Lia quer rolar');
    expect(nomes.slice(1)).toEqual(['Bia', 'Duda', 'Rui']);
  });

  it('o rótulo com 1, 2 e 4; "Todos" marca todos', async () => {
    await abrir([1]);
    expect(principal()).toBe('Chamar Bia');
    await marcar('Duda');
    expect(principal()).toBe('Chamar Bia e Duda');
    await marcar('Todos');
    expect(principal()).toBe('Chamar 4');
    await marcar('Todos');
    expect(principal()).toBe('Chamar');
    expect(el.querySelector<HTMLButtonElement>('[data-principal]')!.disabled).toBe(true);
  });

  it('chama com o teste do primeiro marcado; dificuldade vazia não vai no pedido', async () => {
    await abrir([1, 2]);
    expect(el.querySelector<HTMLButtonElement>('[data-principal]')!.disabled).toBe(true);
    await tocar('Furtividade +6');
    expect(botao('Furtividade +6')!.getAttribute('aria-pressed')).toBe('true');
    await tocar('Chamar Bia e Duda');
    const pedido = http.expectOne(CHAMAR);
    expect(pedido.request.body).toEqual({
      chave: expect.any(String), fichaIds: [1, 2], tipo: 'APTIDAO', configId: 3, ajuste: 0,
    });
    pedido.flush({ aberta: true });
    await atualizar();
    expect(reler).toHaveBeenCalled();
    expect(fechou).toHaveBeenCalled();
  });

  it('dados livres, ajuste e dificuldade; sem resposta, tentar de novo usa a mesma chave', async () => {
    await abrir([1]);
    await tocar('Dados');
    await tocar('Juntar um d6');
    await tocar('Mais um no ajuste');
    await escrever('Dificuldade', '15');
    await tocar('Chamar Bia');
    const primeiro = http.expectOne(CHAMAR);
    expect(primeiro.request.body).toMatchObject({
      tipo: 'LIVRE', livre: { grupos: [{ faces: 6, quantos: 1 }], soma: 0 }, ajuste: 1, dificuldade: 15,
    });
    primeiro.flush(null, { status: 503, statusText: 'x' });
    await atualizar();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Tentar de novo não chama duas vezes');
    await tocar('Tentar de novo');
    expect(http.expectOne(CHAMAR).request.body).toEqual(primeiro.request.body);
  });

  it('recusa mostra o motivo, e o toque seguinte usa outra chave', async () => {
    await abrir([1]);
    await tocar('Furtividade +6');
    await tocar('Chamar Bia');
    const primeiro = http.expectOne(CHAMAR);
    primeiro.flush({ message: 'Este personagem não está em jogo.' }, { status: 422, statusText: 'x' });
    await atualizar();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Este personagem não está em jogo.');
    await tocar('Chamar Bia');
    expect(http.expectOne(CHAMAR).request.body.chave).not.toBe(primeiro.request.body.chave);
    expect(fechou).not.toHaveBeenCalled();
  });

  it('(FE-226) conta banida não aparece, não vem marcada do Painel nem entra em Todos', async () => {
    await abrir([2, 4], [], [...PERSONAGENS.filter((p) => p.id !== 4), { id: 4, nome: 'Rui', contaBanida: true }]);

    expect(Array.from(el.querySelectorAll('[data-pessoa]')).map((p) => limpo(p.textContent))).toEqual(['Bia', 'Duda', 'Lia']);
    expect(el.textContent).toContain('Chamar Duda');

    const todos = el.querySelector<HTMLInputElement>('label.pessoa input')!;
    todos.click();
    await atualizar();
    await lerResumos();
    expect(el.textContent).toContain('Chamar 3');
  });
});
