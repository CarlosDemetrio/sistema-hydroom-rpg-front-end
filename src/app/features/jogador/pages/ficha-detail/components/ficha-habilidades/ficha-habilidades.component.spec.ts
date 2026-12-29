/**
 * Habilidades na ficha. Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não
 * liga input() pelo template; pelo mesmo motivo a ajuda vira um dublê.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { FichaHabilidade, ProgressaoHabilidades } from '@core/models/ficha-habilidade.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EscadaHabilidadeComponent } from '@shared/components/progressao/escada-habilidade.component';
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

/** O Vitest (JIT) não liga input() pelo template */
@Component({ selector: 'app-escada-habilidade', standalone: true,
  template: '@for (d of degraus; track d.id) { <p>{{ d.nome }}{{ d.id === atualId ? " (aqui)" : "" }}</p> }' })
class EscadaDubleComponent {
  @Input() degraus: HabilidadeConfig[] = [];
  @Input() atualId: number | null = null;
  @Input() comEssencia = true;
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
          remove: { imports: [AjudaComponent, EmptyStateComponent, EscadaHabilidadeComponent] },
          add: { imports: [AjudaDubleComponent, VazioDubleComponent, EscadaDubleComponent] },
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

  describe('progressão', () => {
    const degrau = (id: number, nome: string, nivelMinimo: number, evoluiDeId: number | null = null) =>
      ({ id, nome, nivelMinimo, evoluiDeId, classeIds: [1], ordemExibicao: id, danoEfeito: null, descricao: null, custoEssencia: 3 }) as unknown as HabilidadeConfig;
    const firme = degrau(4, 'Golpe Firme', 1);
    const quebra = degrau(6, 'Golpe Quebra-Guarda', 8, 4);
    const muralha = degrau(7, 'Muralha Viva', 11);
    const TODAS = [firme, quebra, muralha];
    const NA_FICHA: FichaHabilidade = { ...DO_JOGO, nome: 'Golpe Firme' };

    async function comProgressao(p: Partial<ProgressaoHabilidades> = {}, lista = [NA_FICHA], opcoes = {}) {
      const t = await montar(lista, opcoes);
      setSignalInput(t.c, 'classeId', 1);
      setSignalInput(t.c, 'classe', 'Guerreiro');
      setSignalInput(t.c, 'nivel', 8);
      setSignalInput(t.c, 'progressao', {
        entrega: 'JOGADOR_ADICIONA', podeAdicionar: true, disponiveis: [quebra], proximas: [muralha], ...p,
      });
      t.atualizar();
      for (const pedido of t.http.match(URL_CATALOGO)) pedido.flush(TODAS);
      t.atualizar();
      return t;
    }

    it('mostra a nova, de que nível é e o que ela substitui; e o que vem depois', async () => {
      const t = await comProgressao();
      expect(t.texto()).toContain('Habilidade nova disponível');
      expect(t.texto()).toContain('Entra no lugar de Golpe Firme.');
      expect(t.texto()).toContain('Chegou no nível 8');
      expect(t.texto()).toContain('Nível 11 · Muralha Viva');
    });

    it('"Evoluir" só chama o servidor depois de confirmar, e avisa a ficha', async () => {
      const t = await comProgressao();
      const mudou = vi.fn();
      t.c.mudou.subscribe(mudou);
      t.clicar('Evoluir para Golpe Quebra-Guarda');
      t.http.expectNone(URL_LISTA);
      expect(t.texto()).toContain('Golpe Firme sai e Golpe Quebra-Guarda entra.');
      t.clicar('Evoluir');
      const pedido = t.http.expectOne(URL_LISTA);
      expect(pedido.request.body).toEqual({ habilidadeConfigId: 6 });
      pedido.flush(NA_FICHA);
      expect(mudou).toHaveBeenCalled();
      t.http.expectOne(URL_LISTA).flush([NA_FICHA]);
    });

    it('sem poder adicionar, a frase fica no lugar do botão', async () => {
      const t = await comProgressao({ podeAdicionar: false, entrega: 'MESTRE_ENTREGA' });
      expect(t.texto()).toContain('O Mestre entrega as habilidades neste jogo.');
      expect(screen.queryByRole('button', { name: /Evoluir/ })).toBeNull();
    });

    it('só leitura: sem botão e sem frase', async () => {
      const t = await comProgressao({ podeAdicionar: false }, [NA_FICHA], { podeEditar: false });
      expect(t.texto()).not.toContain('O Mestre entrega');
      expect(screen.queryByRole('button', { name: /Evoluir/ })).toBeNull();
    });

    it('avisa as que não são da classe e mostra o que substituiu', async () => {
      const t = await comProgressao({ disponiveis: [], proximas: [] },
        [{ ...NA_FICHA, daClasse: false, anteriores: ['Golpe Simples'] }]);
      expect(t.texto()).toContain('Não é da classe Guerreiro: Golpe Firme.');
      expect(t.texto()).toContain('Antes: Golpe Simples');
    });

    it('tocar no nome abre a escada, com a atual marcada', async () => {
      const t = await comProgressao({ disponiveis: [] });
      t.clicar('Detalhes de Golpe Firme');
      t.http.expectOne(URL_CATALOGO).flush(TODAS);
      t.atualizar();
      expect(t.texto()).toContain('Golpe Firme (aqui)');
      expect(t.texto()).toContain('Golpe Quebra-Guarda');
    });

    it('sem a progressão a lista continua, sem os blocos novos', async () => {
      const t = await montar([NA_FICHA]);
      expect(t.texto()).toContain('Golpe Firme');
      expect(t.texto()).not.toContain('Habilidade nova disponível');
      expect(t.texto()).not.toContain('Próximas');
    });

    it('"Da lista": o jogador não vê a de nível acima nem a de outra classe; o Mestre vê', async () => {
      const t = await comProgressao({ disponiveis: [] }, []);
      t.abrir([...TODAS, { ...degrau(9, 'Sombra', 1), classeIds: [2] }]);
      const nomes = () => t.c.disponiveis().map((h: HabilidadeConfig) => h.nome);
      expect(nomes()).toEqual(['Golpe Firme', 'Golpe Quebra-Guarda']);
      setSignalInput(t.c, 'isMestre', true);
      expect(nomes()).toEqual(['Golpe Firme', 'Golpe Quebra-Guarda', 'Muralha Viva', 'Sombra']);
    });
  });

  const DO_ITEM: FichaHabilidade = {
    id: -40, habilidadeConfigId: 5, propria: false, nome: 'Investida', danoEfeito: '1D8', descricao: null, custoEssencia: 2,
    daClasse: false, pelosItens: ['Anel da Força'],
  };

  it('(FE-189) a do item diz de onde vem e não tem Ações nem aviso de classe', async () => {
    const t = await montar([DO_ITEM]);
    expect(t.texto()).toContain('Pelo item: Anel da Força');
    expect(screen.queryByRole('button', { name: 'Ações de Investida' })).toBeNull();
    expect(t.texto()).not.toContain('Não é da classe');
  });

  it('(FE-189) a do item não conta como do personagem: ainda dá para pôr na ficha', async () => {
    const t = await montar([DO_ITEM]);
    t.abrir();
    expect(t.c.disponiveis().map((h: HabilidadeConfig) => h.id)).toContain(5);
  });

  it('(FE-189) a só do item sem cadastro não diz "Só deste personagem"; a gravada continua com Ações', async () => {
    const t = await montar([
      { ...DO_ITEM, id: -41, habilidadeConfigId: null, propria: true },
      { ...DO_JOGO, pelosItens: ['Botas Leves', 'Elmo'] },
    ]);
    expect(t.texto()).not.toContain('Só deste personagem');
    expect(t.texto()).toContain('Pelos itens: Botas Leves e Elmo');
    expect(screen.getByRole('button', { name: 'Ações de Giro' })).toBeTruthy();
  });

  it('a descrição começa fechada; a seta abre uma por vez', async () => {
    const outra: FichaHabilidade = { ...PROPRIA, id: 3, nome: 'Uivo', descricao: 'Chama a alcateia' };
    const t = await montar([DO_JOGO, PROPRIA, outra]);
    expect(t.texto()).not.toContain('Assusta');
    expect(screen.queryByRole('button', { name: 'Descrição de Giro' })).toBeNull();
    const seta = screen.getByRole('button', { name: 'Descrição de Grito' });
    expect(seta.getAttribute('aria-expanded')).toBe('false');

    t.clicar('Descrição de Grito');
    expect(t.texto()).toContain('Assusta');

    t.clicar('Descrição de Uivo');
    expect(t.texto()).toContain('Chama a alcateia');
    expect(t.texto()).not.toContain('Assusta');

    t.clicar('Descrição de Uivo');
    expect(t.texto()).not.toContain('Chama a alcateia');
  });

  it.each([
    ['todas na ficha', [catalogo[0]], 'Este personagem já tem todas as do jogo'],
    ['falta uma que ainda não dá', [catalogo[0], { ...catalogo[1], nivelMinimo: 9 }],
      'Nenhuma disponível agora. As próximas chegam com o nível.'],
  ])('lista vazia, %s', async (_caso, itens, frase) => {
    const t = await montar([DO_JOGO]);
    t.abrir(itens as HabilidadeConfig[]);
    expect(t.c.disponiveis()).toEqual([]);
    expect(t.c.semDisponiveis()).toBe(frase);
  });

});
