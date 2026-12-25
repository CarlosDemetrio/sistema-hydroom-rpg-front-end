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

let api: Record<'listItens' | 'listRaridadesItem', ReturnType<typeof vi.fn>> & { listMoedas?: unknown };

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

describe('FichaItemAdicionarDialogComponent: limites', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() => of({ content: [item(1, 'Espada longa')], totalElements: 201 })),
      listRaridadesItem: vi.fn(() => of(raridades)),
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

  it('avisa quando o catalogo veio cortado', async () => {
    await montar();
    expect(textoDe(conteudo())).toContain('Mostrando 1 de 201 itens do jogo');
  });
});

describe('FichaItemAdicionarDialogComponent', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    api = {
      listItens: vi.fn(() => of({ content: [item(1, 'Espada longa'), item(2, 'Lâmina antiga', 2)] })),
      listRaridadesItem: vi.fn(() => of(raridades)),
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
    expect(textoDe(conteudo())).toContain('Lâmina antiga');
    expect(botao('Adicionar à mochila')).toBeUndefined();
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
    await montar();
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
