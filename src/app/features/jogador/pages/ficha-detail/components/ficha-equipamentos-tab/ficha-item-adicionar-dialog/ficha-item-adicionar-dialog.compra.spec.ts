/**
 * Adicionar item: o que o jogador pode pegar, e Comprei ou Ganhei.
 *
 * NOTA JIT: os input() do diálogo vão por ɵSIGNAL.
 */
import '@shared/ajuda/ajuda.testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent } from '@testing-library/angular';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ModoPegarItem, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { DetalheConteudoComponent } from '@shared/components/detalhe/detalhe-conteudo.component';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { registrarPreco } from '@shared/preco/moedas.testing';
import { ComprasPendentes } from '../compras-pendentes.service';
import { FichaItemAdicionarDialogComponent } from './ficha-item-adicionar-dialog.component';

registrarPreco();
registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);
registrarInputs(DetalheConteudoComponent, ['detalhe', 'comLigacoes']);

const item = (id: number, nome: string, extra: object = {}) => ({
  id, nome, raridadeId: 1, raridadeNome: 'Comum', raridadeCor: '#9d9d9d', tipoId: 1, tipoNome: 'Arma',
  categoria: 'ARMA', peso: 1, valor: 60, ...extra,
});
const raridades = [
  { id: 1, nome: 'Comum', podeJogadorAdicionar: true },
  { id: 2, nome: 'Rara', podeJogadorAdicionar: false },
];
const prata = (quantidade = 100, extra: object = {}) => ({
  podeEditar: true,
  podeSomar: true,
  moedas: [{ moedaId: 2, nome: 'Prata', cor: '#ccc', valorBase: 1, precoCatalogo: true, quantidade }],
  ...extra,
});

let itens: ReturnType<typeof item>[];
let kits: object[];
let carteira: object;
let modo: ModoPegarItem;

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

async function montar(isMestre = false) {
  const fixture = TestBed.createComponent(FichaItemAdicionarDialogComponent);
  definir(fixture.componentInstance, 'jogoId', 1);
  definir(fixture.componentInstance, 'fichaId', 10);
  definir(fixture.componentInstance, 'isMestre', isMestre);
  fixture.componentInstance.visivel.set(true);
  document.body.appendChild(fixture.nativeElement);
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  const pedidos: any[] = [];
  const kitsPedidos: any[] = [];
  fixture.componentInstance.adicionarItem.subscribe((p) => pedidos.push(p));
  fixture.componentInstance.adicionarKit.subscribe((p) => kitsPedidos.push(p));
  const escolher = async (nome: string) => {
    fireEvent.click(opcao(nome)!);
    await atualizar();
  };
  /** Opção de um p-selectbutton, pelo texto */
  const trocar = async (rotulo: string) => {
    [...document.querySelectorAll<HTMLElement>('p-togglebutton, p-togglebutton button')]
      .find((b) => texto(b).trim() === rotulo)!.click();
    await atualizar();
  };
  const tocar = async (nome: string) => {
    fireEvent.click(botao(nome)!);
    await atualizar();
  };
  return { fixture, atualizar, pedidos, kitsPedidos, escolher, trocar, tocar };
}

const texto = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const tela = () => texto(document.body);
const opcoes = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
const opcao = (nome: string) => opcoes().find((o) => texto(o).includes(nome));
const botao = (nome: string) =>
  [...document.querySelectorAll('button')].find((b) => texto(b).trim() === nome) as HTMLButtonElement | undefined;

describe('Adicionar item: comprar ou ganhar', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    itens = [
      item(1, 'Adaga'),
      item(2, 'Lâmina antiga', { raridadeId: 2, raridadeNome: 'Rara' }),
      item(3, 'Anel negro', { soOMestreEntrega: true }),
    ];
    kits = [];
    carteira = prata();
    modo = 'LIVRE';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: {
          listItens: () => of({ content: itens, totalElements: itens.length }),
          listRaridadesItem: () => of(raridades),
          listKits: () => of(kits),
          listMoedas: () => of([]),
        } },
        { provide: CarteiraApiService, useValue: { obter: () => of(carteira) } },
        { provide: PartesJogoService, useValue: { ligada: () => true, modoPegarItem: () => modo } },
        { provide: FonteDetalheService, useValue: { regras: () => of(null), item: () => of(null) } },
        { provide: FichaBusinessService, useValue: {} },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('o jogador abre no que pode pegar; "Todos" mostra o resto', async () => {
    const t = await montar();
    expect(opcoes()).toHaveLength(1);
    expect(opcao('Adaga')).toBeDefined();
    await t.trocar('Todos');
    expect(opcoes()).toHaveLength(3);
  });

  it('o Mestre vê os três, sem o seletor', async () => {
    await montar(true);
    expect(opcoes()).toHaveLength(3);
    expect(tela()).not.toContain('Posso pegar');
  });

  it('sem item trancado não há seletor', async () => {
    itens = [item(1, 'Adaga')];
    await montar();
    expect(tela()).not.toContain('Posso pegar');
  });

  it('busca que só acha trancados diz quantos há em Todos', async () => {
    const t = await montar();
    (t.fixture.componentInstance as any).filtroNome.set('an');
    await t.atualizar();
    expect(tela()).toContain('Nenhum que você possa pegar. 2 em Todos.');
    await t.tocar('Ver todos');
    expect(opcoes()).toHaveLength(2);
  });

  it('livre: vem "Ganhei", e o pedido vai como hoje', async () => {
    const t = await montar();
    await t.escolher('Adaga');
    expect(tela()).toContain('Ganhei');
    expect(tela()).not.toContain('Custa');
    await t.tocar('Adicionar à mochila');
    expect(t.pedidos[0]).toEqual({ itemConfigId: 1, quantidade: 1, notas: undefined, forcarAdicao: false });
  });

  it('"Comprei" diz o custo, o que tem e o que sobra, e manda forma e compraId', async () => {
    const t = await montar();
    await t.escolher('Adaga');
    await t.trocar('Comprei');
    expect(tela()).toContain('Custa 60 de Prata. Você tem 100. Sobram 40.');
    await t.tocar('Comprar');
    expect(t.pedidos[0]).toMatchObject({ itemConfigId: 1, forma: 'COMPREI' });
    expect(t.pedidos[0].compraId).toBeTruthy();
  });

  it('repetir depois de falha usa o mesmo compraId; comprado, a próxima tem outro', async () => {
    const t = await montar();
    await t.escolher('Adaga');
    await t.trocar('Comprei');
    await t.tocar('Comprar');
    await t.tocar('Comprar');
    expect(t.pedidos[1].compraId).toBe(t.pedidos[0].compraId);
    expect(TestBed.inject(ComprasPendentes).concluir(t.pedidos[0].compraId)).toBe('Compra feita: Adaga por 60 de Prata.');
    await t.tocar('Comprar');
    expect(t.pedidos[2].compraId).not.toBe(t.pedidos[0].compraId);
  });

  it('pagando: só o custo e "Comprar"', async () => {
    modo = 'PAGANDO';
    const t = await montar();
    await t.escolher('Adaga');
    expect(tela()).not.toContain('Ganhei');
    expect(tela()).toContain('Custa 60 de Prata. Você tem 100.');
    expect(botao('Adicionar à mochila')).toBeUndefined();
    await t.tocar('Comprar');
    expect(t.pedidos[0].forma).toBe('COMPREI');
  });

  it('sem saldo diz quanto falta e não envia', async () => {
    carteira = prata(20);
    const t = await montar();
    await t.escolher('Adaga');
    await t.trocar('Comprei');
    expect(tela()).toContain('Faltam 40 de Prata.');
    expect(botao('Comprar')!.disabled).toBe(true);
    await t.tocar('Comprar');
    expect(t.pedidos).toHaveLength(0);
    expect(tela()).not.toContain('Troque as outras moedas');
  });

  it('sem saldo na moeda do preço, mas com outra: manda trocar', async () => {
    const bolsa = prata(20);
    carteira = { ...bolsa, moedas: [...bolsa.moedas, { ...bolsa.moedas[0], moedaId: 3, nome: 'Ouro', precoCatalogo: false, quantidade: 5 }] };
    const t = await montar();
    await t.escolher('Adaga');
    await t.trocar('Comprei');
    expect(tela()).toContain('Faltam 40 de Prata. Troque as outras moedas no Dinheiro.');
  });

  it('servidor antigo: sem "Comprei" e sem campos novos', async () => {
    carteira = prata(100, { podeSomar: undefined });
    const t = await montar();
    await t.escolher('Adaga');
    expect(tela()).not.toContain('Comprei');
    await t.tocar('Adicionar à mochila');
    expect('forma' in t.pedidos[0]).toBe(false);
  });

  it('item sem preço: livre não oferece "Comprei"; pagando diz por que não compra', async () => {
    itens = [item(1, 'Adaga', { valor: null })];
    const livre = await montar();
    await livre.escolher('Adaga');
    expect(tela()).not.toContain('Comprei');
    livre.fixture.destroy();
    document.body.innerHTML = '';

    modo = 'PAGANDO';
    const pagando = await montar();
    await pagando.escolher('Adaga');
    expect(tela()).toContain('Adaga não tem preço. Peça ao Mestre.');
    expect(botao('Comprar')!.disabled).toBe(true);
  });

  it('o Mestre escolhe entre "Dar", já marcado, e "Cobrar"', async () => {
    modo = 'PAGANDO';
    const t = await montar(true);
    await t.escolher('Adaga');
    expect(tela()).toContain('Dar');
    expect(botao('Adicionar à mochila')).toBeDefined();
    await t.trocar('Cobrar');
    expect(tela()).toContain('Custa 60 de Prata. O personagem tem 100. Sobram 40.');
    await t.tocar('Comprar');
    expect(t.pedidos[0].forma).toBe('COMPREI');
  });

  it('kit comprado: a soma das peças, sem a frase de que não desconta', async () => {
    kits = [{ id: 4, nome: 'Kit do Viajante', jogadorPodeAbrir: true, pesoTotal: 1, valorTotal: 70,
      pecas: [{ itemConfigId: 1, nome: 'Adaga', quantidade: 1, valor: 60 }] }];
    const t = await montar();
    await t.trocar('Kits');
    expect(tela()).toContain('O dinheiro não é descontado.');
    (t.fixture.componentInstance as any).abrirKit(4);
    await t.atualizar();
    await t.trocar('Comprei');
    expect(tela()).not.toContain('O dinheiro não é descontado.');
    expect(tela()).toContain('Custa 70 de Prata. Você tem 100. Sobram 30.');
    await t.tocar('Comprar');
    expect(t.kitsPedidos[0]).toMatchObject({ kitId: 4, compra: { forma: 'COMPREI' } });
    expect(t.kitsPedidos[0].compra.compraId).toBeTruthy();
  });
});
