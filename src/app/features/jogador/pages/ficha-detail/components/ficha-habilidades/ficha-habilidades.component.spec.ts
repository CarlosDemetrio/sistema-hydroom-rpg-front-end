/**
 * Habilidades na ficha. Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não
 * liga input() pelo template; pelo mesmo motivo a ajuda vira um dublê.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';

import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { FichaHabilidade } from '@core/models/ficha-habilidade.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FichaHabilidadesComponent } from './ficha-habilidades.component';

const URL_LISTA = '/api/v1/fichas/7/habilidades';
const URL_CATALOGO = '/api/jogos/1/config/habilidades';

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaDubleComponent {
  @Input() chave = '';
}

@Component({ selector: 'app-empty-state', standalone: true, template: '{{ message }}' })
class VazioDubleComponent {
  @Input() icon = '';
  @Input() message = '';
  @Input() description = '';
}

const DO_JOGO: FichaHabilidade = {
  id: 1, habilidadeConfigId: 4, propria: false, nome: 'Giro', danoEfeito: '2D6+FOR', descricao: null, custoEssencia: 3,
};
const PROPRIA: FichaHabilidade = {
  id: 2, habilidadeConfigId: null, propria: true, nome: 'Grito', danoEfeito: 'medo', descricao: 'Assusta', custoEssencia: null,
};
const catalogo = [
  { id: 4, nome: 'Giro', danoEfeito: '2D6+FOR', descricao: null, custoEssencia: 3 },
  { id: 5, nome: 'Investida', danoEfeito: '1D8', descricao: 'Corre e golpeia', custoEssencia: 2 },
] as HabilidadeConfig[];

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

describe('FichaHabilidadesComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montar(lista: FichaHabilidade[] = [DO_JOGO, PROPRIA], opcoes: { podeEditar?: boolean; desligadas?: string[] } = {}) {
    const { podeEditar = true, desligadas = [] } = opcoes;
    const view = await render(FichaHabilidadesComponent, {
      detectChangesOnRender: false,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false) } },
        { provide: PartesJogoService, useValue: { ligada: (p: string) => !desligadas.includes(p) } },
      ],
      configureTestBed: (tb) => {
        tb.overrideComponent(FichaHabilidadesComponent, {
          remove: { imports: [AjudaComponent, EmptyStateComponent] },
          add: { imports: [AjudaDubleComponent, VazioDubleComponent] },
        });
      },
    });
    const c = view.fixture.componentInstance;
    setSignalInput(c, 'fichaId', 7);
    setSignalInput(c, 'jogoId', 1);
    setSignalInput(c, 'podeEditar', podeEditar);
    const atualizar = () => view.fixture.detectChanges();
    atualizar();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(URL_LISTA).flush(lista);
    atualizar();
    const clicar = (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      atualizar();
    };
    const abrir = (itens = catalogo) => {
      clicar('Adicionar habilidade');
      http.expectOne(URL_CATALOGO).flush(itens);
      atualizar();
    };
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { c: c as any, http, atualizar, clicar, abrir, texto };
  }

  it('mostra nome, efeito, custo e de quem é', async () => {
    const t = await montar();
    expect(t.texto()).toContain('Giro');
    expect(t.texto()).toContain('2D6+FOR');
    expect(t.texto()).toContain('3 de essência');
    expect(t.texto()).toContain('Só deste personagem');
  });

  it('da lista: manda só o id do jogo, sem as que já estão na ficha', async () => {
    const t = await montar();
    t.abrir();
    expect(t.c.disponiveis().map((h: HabilidadeConfig) => h.nome)).toEqual(['Investida']);
    t.c.escolhidoId.set(5);
    t.atualizar();
    t.clicar('Pôr na ficha');

    const pedido = t.http.expectOne(URL_LISTA);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ habilidadeConfigId: 5 });
  });

  it('criar a própria manda os quatro campos; o erro do servidor fica no diálogo', async () => {
    const t = await montar();
    t.abrir();
    t.c.modo.set('criar');
    t.c.nomeNovo.set(' Rugido ');
    t.c.dano.set('1D6');
    t.c.descricao.set('Faz recuar');
    t.c.custo.set(4);
    t.atualizar();
    t.clicar('Criar e pôr na ficha');

    const pedido = t.http.expectOne(URL_LISTA);
    expect(pedido.request.body).toEqual({ nome: 'Rugido', danoEfeito: '1D6', descricao: 'Faz recuar', custoEssencia: 4 });
    pedido.flush({ message: 'Nome longo demais.' }, { status: 400, statusText: 'x' });
    t.atualizar();

    expect(t.texto()).toContain('Nome longo demais.');
    expect(t.c.nomeNovo()).toBe(' Rugido ');
    expect(t.c.aberto()).toBe(true);
  });

  it('a da lista não tem "Editar"; a própria tem', async () => {
    const t = await montar();
    expect(t.c.acoesDe(DO_JOGO).map((a: { label?: string }) => a.label).filter(Boolean)).toEqual(['Tirar da ficha']);
    expect(t.c.acoesDe(PROPRIA).map((a: { label?: string }) => a.label).filter(Boolean)).toEqual(['Editar', 'Tirar da ficha']);
  });

  it('editar a própria manda os quatro campos com PUT', async () => {
    const t = await montar();
    t.c.editar(PROPRIA);
    t.atualizar();
    t.clicar('Salvar habilidade');

    const pedido = t.http.expectOne(`${URL_LISTA}/2`);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({ nome: 'Grito', danoEfeito: 'medo', descricao: 'Assusta', custoEssencia: null });
  });

  it('tirar pede confirmação e só então apaga e relê', async () => {
    const t = await montar();
    t.c.pedirRetirada(PROPRIA);
    t.atualizar();
    t.http.expectNone(`${URL_LISTA}/2`);
    expect(t.texto()).toContain('Ela é só dele e será apagada.');
    t.clicar('Tirar da ficha');

    const pedido = t.http.expectOne(`${URL_LISTA}/2`);
    expect(pedido.request.method).toBe('DELETE');
    pedido.flush(null);
    t.http.expectOne(URL_LISTA).flush([DO_JOGO]);
  });

  it('lista do jogo vazia abre em "Criar a minha" e explica', async () => {
    const t = await montar([]);
    t.abrir([]);
    expect(t.c.modo()).toBe('criar');
    expect(t.texto()).toContain('O jogo ainda não tem habilidades cadastradas');
  });

  it('sem habilidades mostra o vazio; sem permissão é só leitura', async () => {
    const t = await montar([], { podeEditar: false });
    expect(t.texto()).toContain('Nenhuma habilidade');
    expect(screen.queryByRole('button', { name: 'Adicionar habilidade' })).toBeNull();
  });

  it('essência desligada: não fala em custo', async () => {
    const t = await montar([DO_JOGO], { desligadas: ['ESSENCIA'] });
    expect(t.texto()).not.toContain('de essência');
  });

  it('habilidades desligadas: a seção some', async () => {
    const t = await montar([], { desligadas: ['HABILIDADES'] });
    expect(t.texto()).not.toContain('Habilidades');
  });
});
