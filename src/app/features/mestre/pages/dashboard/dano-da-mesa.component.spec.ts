import { Component, EventEmitter, Input, Output, ɵSIGNAL as SIGNAL } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Dano, JogadaAVista } from '@core/models/mesa.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { DanoDaMesaComponent } from './dano-da-mesa.component';
import { DanoFeitoComponent } from './dano-feito.component';

@Component({ selector: 'app-janela-da-carteira', template: '<h2>{{ titulo }}</h2><ng-content /><ng-content select="[rodape]" />' })
class JanelaFalsa {
  @Input() titulo = '';
  @Input() travada = false;
  @Output() fechar = new EventEmitter<void>();
}

const ALVOS = [{ id: 5, nome: 'Bram' }, { id: 6, nome: 'Vigia' }];
const DANOS = '/api/v1/jogos/1/mesa/danos';
const jogada = (tipo: 'LIVRE' | 'APTIDAO'): JogadaAVista => ({
  id: 'j1', quem: 'Bia', titulo: 'Golpe', tipo, dados: [{ faces: 6, valor: 6 }], bonus: 0, ajuste: 0, total: 12,
  em: '2026-12-28T10:00:00', fisico: false, sorte: false, minha: false, anulada: false,
});
const dano = (extra: Partial<Dano> = {}): Dano =>
  ({ acaoId: 'acao-0001', fichaId: 5, nome: 'Bram', valor: 12, desfeito: false, podeDesfazer: true, ...extra });

function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

const limpo = (t: string | null) => t!.replace(/\s+/g, ' ').trim();
let el: HTMLElement;
let fixture: ComponentFixture<unknown>;
let http: HttpTestingController;
let reler: ReturnType<typeof vi.fn<() => void>>;
let gravados: number[];

async function atualizar() {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}
const botao = (nome: string) => Array.from(el.querySelectorAll('button'))
  .find((b) => (b.getAttribute('aria-label') ?? limpo(b.textContent)) === nome);
async function tocar(nome: string) {
  expect(botao(nome), nome).toBeDefined();
  botao(nome)!.click();
  await atualizar();
}
const campo = (rotulo: string) => el.querySelector<HTMLInputElement>(`input[aria-label="${rotulo}"]`)!;
async function escrever(rotulo: string, valor: string) {
  campo(rotulo).value = valor;
  campo(rotulo).dispatchEvent(new Event('input'));
  await atualizar();
}

function configurar(partes: string[] = []) {
  reler = vi.fn<() => void>();
  gravados = [];
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: MesaStore, useValue: { reler: () => reler() } },
      {
        provide: PartesJogoService,
        useValue: {
          ligada: (p: string) => partes.includes(p),
          danoExcedenteContinua: () => false,
          danoMembroAfetaVidaTotal: () => true,
        },
      },
    ],
  });
  TestBed.overrideComponent(DanoDaMesaComponent, {
    remove: { imports: [JanelaDaCarteiraComponent] },
    add: { imports: [JanelaFalsa] },
  });
  http = TestBed.inject(HttpTestingController);
}

afterEach(() => {
  http.verify();
  TestBed.resetTestingModule();
});

describe('DanoDaMesaComponent', () => {
  let fechou: ReturnType<typeof vi.fn<() => void>>;

  async function abrir(j: JogadaAVista | null = null, partes: string[] = [], alvo: number | null = null) {
    configurar(partes);
    const f = TestBed.createComponent(DanoDaMesaComponent);
    fixture = f;
    por(f.componentInstance, 'jogoId', 1);
    por(f.componentInstance, 'alvos', ALVOS);
    por(f.componentInstance, 'jogada', j);
    por(f.componentInstance, 'alvo', alvo);
    fechou = vi.fn<() => void>();
    f.componentInstance.fechar.subscribe(() => fechou());
    f.componentInstance.danoGravado.subscribe((id) => gravados.push(id));
    el = f.nativeElement;
    await atualizar();
  }
  const principal = () => el.querySelector<HTMLButtonElement>('[data-principal]')!;

  it('ninguém vem marcado; teste não preenche a quantia e Dados preenche', async () => {
    await abrir(jogada('APTIDAO'));
    expect(el.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(campo('Quanto').value).toBe('');
    expect(principal().disabled).toBe(true);
    TestBed.resetTestingModule();
    await abrir(jogada('LIVRE'));
    expect(campo('Quanto').value).toBe('12');
    expect(principal().disabled).toBe(true);
    await tocar('Bram');
    expect(limpo(principal().textContent)).toBe('Aplicar 12 em Bram');
  });

  it('com alvo, já vem escolhido e o corpo é lido; sem ele, nada escolhido', async () => {
    await abrir(null, ['DANO_MEMBRO']);
    expect(el.querySelector('[aria-pressed="true"]')).toBeNull();
    http.expectNone((r) => r.url.includes('/estado-combate'));

    TestBed.resetTestingModule();
    await abrir(null, ['DANO_MEMBRO'], 6);
    expect(el.querySelector('[aria-pressed="true"]')!.textContent).toContain('Vigia');
    http.expectOne('/api/v1/fichas/6/estado-combate').flush({ membros: [] });
  });

  it('quem já vem escolhido abre a lista, que é curta; tocar em outro não mexe na ordem', async () => {
    const lista = () => Array.from(el.querySelectorAll('.lista button'), (i) => limpo(i.textContent));
    await abrir(null, [], 6);
    expect(lista()).toEqual(['Vigia', 'Bram']);
    await tocar('Bram');
    expect(lista()).toEqual(['Vigia', 'Bram']);
  });

  it('busca o alvo pelo nome', async () => {
    await abrir();
    await escrever('Buscar quem leva', 'vig');
    expect(botao('Vigia')).toBeDefined();
    expect(botao('Bram')).toBeUndefined();
  });

  it('um toque aplica pela mesa, avisa quem foi e fecha', async () => {
    await abrir(jogada('LIVRE'));
    await tocar('Bram');
    await tocar('Aplicar 12 em Bram');
    const pedido = http.expectOne(DANOS);
    expect(pedido.request.body).toEqual({ acaoId: expect.any(String), fichaId: 5, valor: 12, jogadaId: 'j1' });
    pedido.flush(dano());
    await atualizar();
    expect(gravados).toEqual([5]);
    expect(reler).toHaveBeenCalled();
    expect(fechou).toHaveBeenCalled();
    http.expectNone((r) => r.url.includes('/sessao'));
  });

  it('sem resposta, tentar de novo manda o mesmo acaoId', async () => {
    await abrir();
    await tocar('Bram');
    await escrever('Quanto', '7');
    await tocar('Aplicar 7 em Bram');
    const primeiro = http.expectOne(DANOS);
    primeiro.error(new ProgressEvent('error'));
    await atualizar();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Tentar de novo não conta duas vezes');
    expect(campo('Quanto').readOnly).toBe(true);
    await tocar('Tentar de novo');
    const segundo = http.expectOne(DANOS);
    expect(segundo.request.body).toEqual(primeiro.request.body);
    expect(segundo.request.body.jogadaId).toBeUndefined();
    segundo.flush(dano({ valor: 7 }));
  });

  it('o motivo da resposta aparece e a janela fica', async () => {
    await abrir(jogada('LIVRE'));
    await tocar('Bram');
    await tocar('Aplicar 12 em Bram');
    const primeiro = http.expectOne(DANOS);
    primeiro.flush(dano({ podeDesfazer: false, motivo: 'A ficha já está sem vida.' }));
    await atualizar();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('A ficha já está sem vida.');
    expect(fechou).not.toHaveBeenCalled();
    await tocar('Aplicar 12 em Bram');
    const segundo = http.expectOne(DANOS);
    expect(segundo.request.body.acaoId).not.toBe(primeiro.request.body.acaoId);
    segundo.flush(dano());
  });

  it('com dano no membro: lê o estado de quem foi escolhido e manda o membro', async () => {
    await abrir(jogada('LIVRE'), ['DANO_MEMBRO']);
    await tocar('Bram');
    http.expectOne('/api/v1/fichas/5/estado-combate').flush({
      vidaAtual: 30, vidaTotal: 30, essenciaAtual: null, essenciaTotal: null,
      membros: [{ membroCorpoConfigId: 4, nome: 'Braço', vida: 8, danoRecebido: 0, porcentagemVida: 0.25 }],
    });
    await atualizar();
    const braco = Array.from(el.querySelectorAll('app-corpo label')).find((l) => l.textContent!.includes('Braço'))!;
    braco.querySelector('input')!.click();
    await atualizar();
    await tocar('Aplicar 12 em Bram');
    const pedido = http.expectOne(DANOS);
    expect(pedido.request.body.membroId).toBe(4);
    pedido.flush(dano());
  });
});

describe('DanoFeitoComponent', () => {
  async function mostrar(d: Dano) {
    configurar();
    const f = TestBed.createComponent(DanoFeitoComponent);
    fixture = f;
    por(f.componentInstance, 'jogoId', 1);
    por(f.componentInstance, 'dano', d);
    f.componentInstance.danoGravado.subscribe((id) => gravados.push(id));
    el = f.nativeElement;
    await atualizar();
  }

  it('desfazer manda um id novo, o mesmo ao tentar de novo; desfeito fica riscado', async () => {
    await mostrar(dano());
    expect(limpo(el.textContent)).toContain('12 de dano em Bram');
    await tocar('Desfazer');
    const primeiro = http.expectOne(`${DANOS}/acao-0001/desfazer`);
    expect(primeiro.request.body.acaoId).not.toBe('acao-0001');
    primeiro.flush(null, { status: 500, statusText: 'x' });
    await atualizar();
    await tocar('Tentar de novo');
    const segundo = http.expectOne(`${DANOS}/acao-0001/desfazer`);
    expect(segundo.request.body).toEqual(primeiro.request.body);
    segundo.flush(dano({ desfeito: true, podeDesfazer: false }));
    await atualizar();
    expect(el.querySelector('s')!.textContent).toContain('12 de dano em Bram');
    expect(el.textContent).toContain('Desfeito');
    expect(botao('Desfazer')).toBeUndefined();
    expect(gravados).toEqual([5]);
    expect(reler).toHaveBeenCalled();
  });

  it('sem poder desfazer, sem o botão; a recusa mostra o motivo', async () => {
    await mostrar(dano({ podeDesfazer: false }));
    expect(el.querySelector('button')).toBeNull();
    TestBed.resetTestingModule();
    await mostrar(dano());
    await tocar('Desfazer');
    http.expectOne(`${DANOS}/acao-0001/desfazer`).flush(dano({ motivo: 'A ficha mudou depois.' }));
    await atualizar();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('A ficha mudou depois.');
  });
});
