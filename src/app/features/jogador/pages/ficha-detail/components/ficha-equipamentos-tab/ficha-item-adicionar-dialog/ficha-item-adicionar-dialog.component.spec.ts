/**
 * FichaItemAdicionarDialogComponent — Spec
 *
 * NOTA JIT: '@shared/ajuda/ajuda.testing' liga os input() do "?"; os do diálogo vão por ɵSIGNAL.
 */
import '@shared/ajuda/ajuda.testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FichaItemAdicionarDialogComponent } from './ficha-item-adicionar-dialog.component';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { DetalheConteudoComponent } from '@shared/components/detalhe/detalhe-conteudo.component';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);
registrarInputs(DetalheConteudoComponent, ['detalhe', 'comLigacoes']);

/** O detalhe lê o item e as regras pela fonte; `getItem` de cada teste decide o resultado */
const fonte = {
  regras: () => of(null),
  item: vi.fn(() => of({ ...item(1, 'Espada longa'), efeitos: [], requisitos: [] }) as any),
};

const item = (id: number, nome: string, raridadeId = 1) => ({
  id,
  nome,
  raridadeId,
  raridadeNome: raridadeId === 1 ? 'Comum' : 'Rara',
  raridadeCor: '#9d9d9d',
  tipoId: id,
  tipoNome: id === 1 ? 'Arma' : 'Aventura',
  categoria: 'ARMA',
  peso: 1.5,
});

const raridades = [
  { id: 1, nome: 'Comum', cor: '#9d9d9d', podeJogadorAdicionar: true },
  { id: 2, nome: 'Rara', cor: '#0070dd', podeJogadorAdicionar: false },
];

let api: Record<'listItens' | 'listRaridadesItem' | 'listKits', ReturnType<typeof vi.fn>> & { listMoedas?: unknown };

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

async function montar(isMestre = false) {
  const fixture = TestBed.createComponent(FichaItemAdicionarDialogComponent);
  definir(fixture.componentInstance, 'jogoId', 1);
  definir(fixture.componentInstance, 'isMestre', isMestre);
  fixture.componentInstance.visivel.set(true);
  document.body.appendChild(fixture.nativeElement);
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  return { fixture, atualizar };
}

const conteudo = () => document.querySelector('.p-dialog-content')!;
const rodape = () => document.querySelector('.p-dialog-footer')!;
const textoDe = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const botao = (texto: string, raiz: ParentNode = document) =>
  [...raiz.querySelectorAll('button')].find((b) => textoDe(b).includes(texto)) as HTMLButtonElement | undefined;

const opcao = (nome: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => textoDe(o).includes(nome))!;

/** O jogador abre em "Posso pegar": o trancado só aparece em "Todos" */
async function verTodos(atualizar: () => Promise<void>) {
  [...document.querySelectorAll<HTMLElement>('p-togglebutton, p-togglebutton button')]
    .find((b) => textoDe(b).trim() === 'Todos')!.click();
  await atualizar();
}

describe('FichaItemAdicionarDialogComponent: limites', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() => of({ content: [item(1, 'Espada longa')], totalElements: 201 })),
      listRaridadesItem: vi.fn(() => of(raridades)),
      listKits: vi.fn(() => of([])),
      listMoedas: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: api },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  /** 250 itens em páginas de 200 */
  const paginas = (falhaNaSegunda: () => boolean) =>
    vi.fn((_jogo: number, pagina: number) => {
      if (pagina === 1 && falhaNaSegunda()) return throwError(() => new Error('sem rede'));
      const [inicio, fim] = pagina === 0 ? [1, 200] : [201, 250];
      const content = Array.from({ length: fim - inicio + 1 }, (_, i) => item(inicio + i, `Item ${inicio + i}`));
      return of({ content, totalElements: 250 });
    });
  const opcoes = () => document.querySelectorAll('[role="option"]').length;

  it('250 itens em duas páginas aparecem todos', async () => {
    api.listItens = paginas(() => false);
    await montar();
    expect(opcoes()).toBe(250);
    expect(textoDe(conteudo())).not.toContain('Não foi possível');
  });

  it('falha na segunda página avisa, e "Tentar de novo" completa a lista', async () => {
    let falha = true;
    api.listItens = paginas(() => falha);
    const { atualizar } = await montar();
    expect(opcoes()).toBe(200);
    expect(textoDe(conteudo())).toContain('Não foi possível carregar todos os itens: aparecem 200 de 250');

    falha = false;
    botao('Tentar de novo', conteudo())!.click();
    await atualizar();
    expect(opcoes()).toBe(250);
    expect(textoDe(conteudo())).not.toContain('Não foi possível');
  });

  it('o preço aparece dividido nas moedas do jogo', async () => {
    api.listItens = vi.fn(() => of({ content: [{ ...item(1, 'Espada longa'), valor: 1250 }], totalElements: 1 }));
    api.listMoedas = vi.fn(() =>
      of([
        { nome: 'Prata', valorBase: 1, precoCatalogo: true },
        { nome: 'Ouro', valorBase: 100, precoCatalogo: false },
      ]),
    );
    await montar();
    expect(textoDe(opcao('Espada longa'))).toContain('12 Ouro e 50 Prata');
  });
});

describe('FichaItemAdicionarDialogComponent', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() => of({ content: [item(1, 'Espada longa'), item(2, 'Lâmina antiga', 2)] })),
      listRaridadesItem: vi.fn(() => of(raridades)),
      listKits: vi.fn(() => of([])),
      listMoedas: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: api },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('escolhido o item, a lista some e a confirmação fica no rodapé (MB-50)', async () => {
    const { atualizar } = await montar();
    fireEvent.click(opcao('Espada longa'));
    await atualizar();

    expect(textoDe(conteudo())).not.toContain('Lâmina antiga');
    expect(botao('Adicionar à mochila', rodape())).toBeTruthy();
    expect(botao('Adicionar à mochila', conteudo())).toBeUndefined();
  });

  it('"Outro item" volta para a lista', async () => {
    const { atualizar } = await montar();
    fireEvent.click(opcao('Espada longa'));
    await atualizar();
    fireEvent.click(botao('Outro item')!);
    await atualizar();
    expect(opcao('Espada longa')).toBeTruthy();
    expect(botao('Adicionar à mochila')).toBeUndefined();
  });

  it('"Cancelar" na confirmação volta à lista, com a busca e a rolagem (FE-175)', async () => {
    api.listItens = vi.fn(() => of({
      content: Array.from({ length: 12 }, (_, i) => item(i + 1, `Item ${i + 1}`)),
      totalElements: 12,
    }));
    const { fixture, atualizar } = await montar();
    const comp = fixture.componentInstance as any;
    comp.filtroNome.set('Item 1');
    await atualizar();
    conteudo().scrollTop = 120;
    opcao('Item 11').click();
    await atualizar();
    conteudo().scrollTop = 0;

    botao('Cancelar', rodape())!.click();
    await atualizar();

    expect(comp.visivel()).toBe(true);
    expect(comp.filtroNome()).toBe('Item 1');
    expect(opcao('Item 11')).toBeTruthy();
    expect(conteudo().scrollTop).toBe(120);

    botao('Fechar', rodape())!.click();
    expect(comp.visivel()).toBe(false);
  });

  const doze = () => vi.fn(() => of({
    content: Array.from({ length: 12 }, (_, i) => item(i + 1, `Item ${i + 1}`)),
    totalElements: 12,
  }));

  it('"Outro item" volta com a rolagem como estava (FE-175)', async () => {
    api.listItens = doze();
    const { atualizar } = await montar();
    conteudo().scrollTop = 120;
    opcao('Item 11').click();
    await atualizar();
    conteudo().scrollTop = 0;

    botao('Outro item', conteudo())!.click();
    await atualizar();

    expect(conteudo().scrollTop).toBe(120);
  });

  it.each(['Cancelar', 'Outro item'])('item próprio: "%s" volta à lista, com a rolagem (FE-175)', async (rotulo) => {
    api.listItens = doze();
    const { fixture, atualizar } = await montar(true);
    conteudo().scrollTop = 40;
    botao('Criar item só para esta ficha')!.click();
    await atualizar();
    conteudo().scrollTop = 0;

    botao(rotulo)!.click();
    await atualizar();

    expect((fixture.componentInstance as any).visivel()).toBe(true);
    expect(opcao('Item 11')).toBeTruthy();
    expect(conteudo().scrollTop).toBe(40);
  });

  /** Deixa um envio no ar e devolve o que a janela avisa a partir daí */
  function enviando(componente: FichaItemAdicionarDialogComponent) {
    const saiu = vi.fn();
    (componente as any).outraTela?.subscribe(saiu);
    definir(componente, 'salvando', true);
    return saiu;
  }

  it.each(['do catálogo', 'próprio'])('enviando o item %s, "Cancelar" fecha a janela (FE-175)', async (qual) => {
    const { fixture, atualizar } = await montar(true);
    if (qual === 'próprio') botao('Criar item só para esta ficha')!.click();
    else opcao('Espada longa').click();
    await atualizar();
    enviando(fixture.componentInstance);
    await atualizar();

    botao('Cancelar', rodape())!.click();

    expect(fixture.componentInstance.visivel()).toBe(false);
  });

  it.each([['com um item escolhido', false], ['em item próprio', true]])('o "voltar" do celular, %s, volta à lista e só depois fecha', async (_nome, proprio) => {
    window.history.replaceState(null, '');
    const { fixture, atualizar } = await montar(true);
    const comp = fixture.componentInstance as any;
    const assentar = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => setTimeout(r, 60));
        await atualizar();
      }
    };
    await assentar();
    if (proprio) {
      comp.abrirProprio();
      comp.proprioNome.set('Lanterna torta');
    } else opcao('Espada longa').click();
    await assentar();
    expect(botao('Outro item', conteudo())).toBeDefined();

    window.history.back();
    await assentar();
    expect(comp.visivel()).toBe(true);
    expect(opcao('Espada longa')).toBeDefined();
    // Quem voltou sem querer não perde o que escreveu
    if (proprio) expect(comp.proprioNome()).toBe('Lanterna torta');

    window.history.back();
    await assentar();
    expect(comp.visivel()).toBe(false);
  });

  it('"Outro item" durante o envio volta à lista e avisa que o envio ficou para trás (FE-175)', async () => {
    const { fixture, atualizar } = await montar();
    opcao('Espada longa').click();
    await atualizar();
    const saiu = enviando(fixture.componentInstance);

    botao('Outro item', conteudo())!.click();
    await atualizar();

    expect(saiu).toHaveBeenCalled();
    expect(fixture.componentInstance.visivel()).toBe(true);
    expect(opcao('Espada longa')).toBeTruthy();
  });

  it('sem envio no ar, "Outro item" não avisa nada (FE-175)', async () => {
    const { fixture, atualizar } = await montar();
    const saiu = vi.fn();
    (fixture.componentInstance as any).outraTela?.subscribe(saiu);
    opcao('Espada longa').click();
    await atualizar();

    botao('Outro item', conteudo())!.click();

    expect(saiu).not.toHaveBeenCalled();
  });

  it('confirmar envia o pedido e não descarta a escolha antes da resposta', async () => {
    const { fixture, atualizar } = await montar();
    const spy = vi.fn();
    fixture.componentInstance.adicionarItem.subscribe(spy);
    fireEvent.click(opcao('Espada longa'));
    await atualizar();
    fireEvent.click(botao('Adicionar à mochila')!);
    await atualizar();

    expect(spy).toHaveBeenCalledWith({ itemConfigId: 1, quantidade: 1, notas: undefined, forcarAdicao: false });
    expect(botao('Adicionar à mochila')).toBeTruthy();
  });

  it('receber é sempre permitido: não há caixa para forçar os requisitos', async () => {
    const { atualizar } = await montar(true);
    fireEvent.click(opcao('Espada longa'));
    await atualizar();
    expect(textoDe(document.body)).not.toContain('requisitos');
  });

  it('para o jogador, raridade restrita diz "Só o Mestre" e não abre', async () => {
    const { atualizar } = await montar();
    await verTodos(atualizar);
    const restrito = opcao('Lâmina antiga');
    expect(restrito.getAttribute('aria-disabled')).toBe('true');
    expect(textoDe(restrito)).toContain('Só o Mestre');
    expect(botao('Criar item só para esta ficha')).toBeUndefined();
    fireEvent.click(restrito);
    expect(botao('Adicionar à mochila')).toBeUndefined();
  });

  it('item próprio pede a raridade, sem escolher a primeira às escondidas (J51)', async () => {
    const { fixture, atualizar } = await montar(true);
    const spy = vi.fn();
    fixture.componentInstance.adicionarCustomizado.subscribe(spy);
    fireEvent.click(botao('Criar item só para esta ficha')!);
    await atualizar();
    fireEvent.input(document.querySelector('#nomeProprio')!, { target: { value: 'Amuleto' } });
    await atualizar();

    expect(botao('Criar e adicionar', rodape())!.disabled).toBe(true);
    expect(textoDe(rodape())).toContain('Escolha a raridade');

    (fixture.componentInstance as any).proprioRaridadeId.set(2);
    await atualizar();
    fireEvent.click(botao('Criar e adicionar')!);
    expect(spy).toHaveBeenCalledWith({ nome: 'Amuleto', raridadeId: 2, peso: 0, quantidade: 1, notas: undefined });
  });

  it('o peso do item próprio abre vazio, não com 0; vazio vai como 0', async () => {
    const t = await montar(true);
    const c = t.fixture.componentInstance as any;
    c.abrirProprio();
    expect(c.proprioPeso()).toBeNull();
  });

  it('jogo sem raridades explica o que falta e leva até lá', async () => {
    api.listRaridadesItem.mockReturnValue(of([]));
    const { atualizar } = await montar(true);
    fireEvent.click(botao('Criar item só para esta ficha')!);
    await atualizar();
    expect(textoDe(conteudo())).toContain('Cadastre uma raridade');
    expect(document.querySelector('a[href="/mestre/config/raridades-item"]')).toBeTruthy();
  });

  it('catálogo vazio avisa, com o caminho para o Mestre', async () => {
    api.listItens.mockReturnValue(of({ content: [] }));
    await montar(true);
    expect(textoDe(conteudo())).toContain('Este jogo não tem itens cadastrados.');
    expect(document.querySelector('a[href="/mestre/config/itens"]')).toBeTruthy();
  });

  it('erro no catálogo oferece tentar de novo', async () => {
    api.listItens.mockReturnValueOnce(throwError(() => new Error('x')));
    const { atualizar } = await montar();
    fireEvent.click(botao('Tentar novamente')!);
    await atualizar();
    expect(textoDe(conteudo())).toContain('Espada longa');
  });
});

describe('FichaItemAdicionarDialogComponent: imagem e descrição', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() =>
        of({
          content: [
            { ...item(1, 'Espada longa'), descricao: 'Ferro antigo', imagem: { url: '/img/1', urlMiniatura: '/m' } },
            item(2, 'Corda'),
          ],
        }),
      ),
      listRaridadesItem: vi.fn(() => of(raridades)),
      listKits: vi.fn(() => of([])),
      listMoedas: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: api },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('com imagem: aparece no item escolhido, não na lista', async () => {
    const { atualizar } = await montar();
    expect(conteudo().querySelector('img')).toBeNull();

    fireEvent.click(opcao('Espada longa'));
    await atualizar();
    expect(conteudo().querySelector('img')!.getAttribute('src')).toBe('/img/1');
    expect(conteudo().textContent).toContain('Ferro antigo');
  });

  it('sem imagem nem descrição: nada no lugar', async () => {
    const { atualizar } = await montar();
    fireEvent.click(opcao('Corda'));
    await atualizar();
    const detalhe = conteudo().querySelector('app-detalhe-cadastro') as HTMLElement;
    expect(detalhe.style.display).toBe('none');
    expect(conteudo().querySelector('img')).toBeNull();
  });
});

describe('FichaItemAdicionarDialogComponent: detalhe do item', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() => of({ content: [item(1, 'Espada longa')] })),
      listRaridadesItem: vi.fn(() => of(raridades)),
      listKits: vi.fn(() => of([])),
      listMoedas: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: api },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('se o item inteiro não vier, ainda dá para adicionar', async () => {
    fonte.item.mockReturnValueOnce(throwError(() => new Error('fora')));
    const { fixture, atualizar } = await montar();
    const adicionar = vi.fn();
    fixture.componentInstance.adicionarItem.subscribe(adicionar);
    fireEvent.click(opcao('Espada longa'));
    await atualizar();
    expect(textoDe(conteudo())).toContain('Não foi possível carregar o que o item faz');
    botao('Adicionar', rodape())!.click();
    expect(adicionar).toHaveBeenCalledWith(expect.objectContaining({ itemConfigId: 1 }));
  });
});

describe('FichaItemAdicionarDialogComponent: kits', () => {
  const kit = (mudanca: object = {}) => ({
    id: 4, nome: 'Kit do Viajante', descricao: 'Para a estrada', icone: null, pesoTotal: 4.2, valorTotal: null,
    jogadorPodeAbrir: true,
    pecas: [{ itemConfigId: 1, nome: 'Espada longa', quantidade: 1 }, { itemConfigId: 2, nome: 'Lâmina antiga', quantidade: 6 }],
    ...mudanca,
  });
  const carga = { peso: 3.1, limite: 8, temFaixas: false, faixa: null, aliviar: null };

  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() => of({ content: [item(1, 'Espada longa'), item(2, 'Lâmina antiga', 2)], totalElements: 2 })),
      listRaridadesItem: vi.fn(() => of(raridades)),
      listKits: vi.fn(() => of([kit()])),
      listMoedas: vi.fn(() => of([])),
    };
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: api },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  async function nosKits(isMestre = false, pesoAgora: unknown = carga) {
    const tela = await montar(isMestre);
    definir(tela.fixture.componentInstance, 'carga', pesoAgora);
    (tela.fixture.componentInstance as any).trocarAba('KITS');
    (tela.fixture.componentInstance as any).abrirKit(4);
    await tela.atualizar();
    return tela;
  }

  it('jogo sem kit: a janela é a de antes, sem a escolha no topo', async () => {
    api.listKits = vi.fn(() => of([]));
    await montar();
    expect(textoDe(conteudo())).not.toContain('Kits');
    expect(opcao('Espada longa')).toBeDefined();
  });

  it('com kit, abre em Itens', async () => {
    await montar();
    expect(document.querySelector('p-selectbutton')).not.toBeNull();
    expect(opcao('Espada longa')).toBeDefined();
    expect(textoDe(conteudo())).not.toContain('O kit chega em peças separadas');
  });

  it('enviando, o segundo toque não manda outro pedido', async () => {
    const { fixture, atualizar } = await nosKits();
    const pedidos: unknown[] = [];
    fixture.componentInstance.adicionarKit.subscribe((pedido) => {
      pedidos.push(pedido);
      definir(fixture.componentInstance, 'salvando', true);
    });

    botao('Adicionar kit')!.click();
    await atualizar();
    botao('Adicionar kit')!.click();

    expect(pedidos).toEqual([{ kitId: 4, nome: 'Kit do Viajante', itens: 7 }]);
  });

  it.each(['trocarAba', 'abrirKit'])('com o kit no ar, %s avisa que o envio ficou para trás (FE-175)', async (gesto) => {
    const { fixture } = await nosKits();
    const saiu = vi.fn();
    (fixture.componentInstance as any).outraTela?.subscribe(saiu);
    definir(fixture.componentInstance, 'salvando', true);

    (fixture.componentInstance as any)[gesto](gesto === 'trocarAba' ? 'ITENS' : 9);

    expect(saiu).toHaveBeenCalled();
  });

  it('kit com peça Rara: desligado para o jogador, com o motivo', async () => {
    api.listKits = vi.fn(() => of([kit({ jogadorPodeAbrir: false })]));
    await nosKits(false);
    expect(botao('Adicionar kit')!.disabled).toBe(true);
    expect(textoDe(conteudo())).toContain('Só o Mestre: Lâmina antiga é Rara.');
  });

  it('o mesmo kit fica ligado para o Mestre', async () => {
    api.listKits = vi.fn(() => of([kit({ jogadorPodeAbrir: false })]));
    await nosKits(true);
    expect(botao('Adicionar kit')!.disabled).toBe(false);
    expect(textoDe(conteudo())).not.toContain('Só o Mestre:');
  });

  it('tocar numa peça mostra o detalhe do item, e voltar deixa o kit aberto', async () => {
    const pedidos = vi.fn();
    const { fixture, atualizar } = await nosKits();
    fixture.componentInstance.adicionarItem.subscribe(pedidos);
    api.listItens.mockClear();
    botao('Lâmina antiga')!.click();
    await atualizar();
    expect(textoDe(conteudo())).toContain('Lâmina antiga');
    expect(textoDe(conteudo())).toContain('Rara');
    expect(fonte.item).toHaveBeenLastCalledWith(1, 2);
    expect(document.querySelector('app-detalhe-conteudo')).not.toBeNull();
    // Só para ver: nada aqui adiciona a peça solta
    expect(document.querySelector('#quantidadeItem')).toBeNull();
    expect(botao('Adicionar à mochila')).toBeUndefined();

    botao('Voltar para Kit do Viajante')!.click();
    await atualizar();
    expect(botao('Adicionar kit')).toBeDefined();
    expect(pedidos).not.toHaveBeenCalled();
  });

  it('o "voltar" do celular vai da peça ao kit, e só depois fecha', async () => {
    window.history.replaceState(null, '');
    const { fixture, atualizar } = await nosKits();
    const assentar = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => setTimeout(r, 60));
        await atualizar();
      }
    };
    await assentar();
    botao('Espada longa')!.click();
    await assentar();
    expect(botao('Voltar para Kit do Viajante')).toBeDefined();

    window.history.back();
    await assentar();
    expect(fixture.componentInstance.visivel()).toBe(true);
    expect(botao('Adicionar kit')).toBeDefined();

    window.history.back();
    await assentar();
    expect(fixture.componentInstance.visivel()).toBe(false);
  });

  it('peça que não carregou no catálogo aparece, mas não vira botão', async () => {
    api.listItens = vi.fn(() => of({ content: [item(1, 'Espada longa')], totalElements: 1 }));
    await nosKits();
    expect(textoDe(conteudo())).toContain('Lâmina antiga');
    expect(botao('Lâmina antiga')).toBeUndefined();
    expect(botao('Espada longa')).toBeDefined();
  });

  it('mostra a conta do peso; passar do limite avisa e deixa seguir', async () => {
    await nosKits(false, carga);
    expect(textoDe(conteudo())).toContain('Mochila: 3,1 de 8 kg. Com o kit: 7,3 kg.');
    expect(conteudo().querySelector('p-message')).toBeNull();
  });

  it('acima do limite', async () => {
    await nosKits(false, { ...carga, peso: 5 });
    expect(textoDe(conteudo())).toContain('Com o kit: 9,2 kg.');
    expect(textoDe(conteudo())).toContain('Peso 9,2 de 8 kg. Sem penalidade neste jogo.');
    expect(botao('Adicionar kit')!.disabled).toBe(false);
  });

  it('no corte exato da faixa não conta como acima (0,82 kg a 150% = 1,23 kg)', async () => {
    api.listKits = vi.fn(() => of([kit({ pesoTotal: 0.73 })]));
    const { fixture, atualizar } = await nosKits(false, { peso: 0.5, limite: 0.82, temFaixas: true, faixa: null, aliviar: null });
    (fixture.componentInstance as any).dadosDoJogo.set({
      faixasCarga: [{ aPartirDe: 150, penalidades: [{ alvo: 'DESLOCAMENTO', valor: 3 }] }],
    });
    await atualizar();

    expect(textoDe(conteudo())).toContain('Com o kit: 1,23 kg.');
    expect(textoDe(conteudo())).toContain('ainda sem penalidade');
    expect(textoDe(conteudo())).not.toContain('−3');
  });

  it('limite 0 é sem limite: não aparece na conta (FE-175)', async () => {
    await nosKits(false, { ...carga, peso: 14.4, limite: 0, temFaixas: true });
    expect(textoDe(conteudo())).toContain('Mochila: 14,4 kg. Com o kit: 18,6 kg.');
    expect(textoDe(conteudo())).not.toContain('de 0');
  });

  it('com Peso e carga desligada a conta some', async () => {
    localStorage.setItem('regras:1', JSON.stringify({ desligadas: ['PESO_CARGA'], afetaVida: true }));
    await nosKits(false, null);
    expect(textoDe(conteudo())).not.toContain('Com o kit');
    expect(textoDe(conteudo())).not.toContain('4,2 kg');
  });
});

describe('FichaItemAdicionarDialogComponent: efeito especial no catálogo', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('a linha aparece no item com efeito e não no Comum', async () => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    const comEfeito = { ...item(1, 'Lâmina'), descricao: 'Aço.\n\nEfeito especial · Fio faminto: ataque de novo.' };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConfigApiService,
          useValue: {
            listItens: () => of({ content: [comEfeito, item(2, 'Faca')], totalElements: 2 }),
            listRaridadesItem: () => of(raridades),
            listKits: () => of([]),
            listMoedas: () => of([]),
          },
        },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
    await montar();

    expect(textoDe(opcao('Lâmina'))).toContain('Efeito especial: Fio faminto');
    expect(textoDe(opcao('Faca'))).not.toContain('Efeito especial');
  });
});

describe('(FE-189) item que só o Mestre entrega', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    const anel = { ...item(1, 'Anel negro'), soOMestreEntrega: true };
    api = {
      listItens: vi.fn(() => of({ content: [anel, item(2, 'Corda')], totalElements: 2 })),
      listRaridadesItem: vi.fn(() => of(raridades)),
      listKits: vi.fn(() => of([{ id: 9, nome: 'Kit sombrio', jogadorPodeAbrir: false, pesoTotal: 1, valorTotal: null,
        pecas: [{ itemConfigId: 1, nome: 'Anel negro', quantidade: 1 }] }])),
      listMoedas: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConfigApiService, useValue: api },
        { provide: FonteDetalheService, useValue: fonte },
        { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('para o jogador vem trancado, com a frase', async () => {
    const t = await montar(false);
    await verTodos(t.atualizar);
    expect(opcao('Anel negro').getAttribute('aria-disabled')).toBe('true');
    expect(textoDe(opcao('Anel negro'))).toContain('Só o Mestre entrega este item.');
    expect(opcao('Corda').getAttribute('aria-disabled')).not.toBe('true');
    expect(textoDe(opcao('Corda'))).not.toContain('Só o Mestre');
  });

  it('para o Mestre é livre', async () => {
    await montar(true);
    expect(opcao('Anel negro').getAttribute('aria-disabled')).not.toBe('true');
    expect(textoDe(opcao('Anel negro'))).not.toContain('Só o Mestre');
  });

  it('o kit com a peça diz o motivo ao jogador', async () => {
    const t = await montar(false);
    (t.fixture.componentInstance as any).trocarAba('KITS');
    await t.atualizar();
    (t.fixture.componentInstance as any).abrirKit(9);
    await t.atualizar();
    expect(textoDe(conteudo())).toContain('Só o Mestre entrega este item: Anel negro.');
  });
});
