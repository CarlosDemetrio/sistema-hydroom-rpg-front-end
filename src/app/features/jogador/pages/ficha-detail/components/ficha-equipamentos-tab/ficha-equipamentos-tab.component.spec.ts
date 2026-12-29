/**
 * FichaEquipamentosTabComponent — Spec: a mochila inteira, com os filhos reais.
 *
 * NOTA JIT: o Vitest não enxerga input()/output()/model(); os decoradores abaixo os ligam.
 */
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef } from '@angular/core';
import '@shared/ajuda/ajuda.testing';
import { ɵSIGNAL as SIGNAL_SYM, Input, Output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent } from '@testing-library/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FichaItemResponse, FichaInventarioResponse } from '@core/models/ficha-item.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ComprasPendentes } from './compras-pendentes.service';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ligarCarteira } from '../carteira/carteira.testing';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { FichaEquipamentosTabComponent } from './ficha-equipamentos-tab.component';
import { FichaItemAcaoComponent, FichaItemCardComponent, FichaItemMotivosComponent } from './ficha-item-card/ficha-item-card.component';
import { FichaItemDetalheDrawerComponent } from './ficha-item-detalhe-drawer/ficha-item-detalhe-drawer.component';
import { FichaItemEfeitoDialogComponent } from './ficha-item-efeito-dialog/ficha-item-efeito-dialog.component';
import { By } from '@angular/platform-browser';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { DetalheConteudoComponent } from '@shared/components/detalhe/detalhe-conteudo.component';
import { FichaItemAdicionarDialogComponent } from './ficha-item-adicionar-dialog/ficha-item-adicionar-dialog.component';
import { registrarPreco } from '@shared/preco/moedas.testing';
import { map } from 'rxjs';
import { RegistroItensComponent } from './registro-itens/registro-itens.component';
import { PassarItemDialogComponent } from './passar-item-dialog/passar-item-dialog.component';

registrarPreco();

const ligar = (classe: { prototype: object }, entradas: string[], saidas: string[] = []) => {
  for (const nome of entradas) Input({ isSignal: true, alias: nome } as Input)(classe.prototype, nome);
  for (const nome of saidas) Output(nome)(classe.prototype, nome);
};
ligar(FichaItemCardComponent, ['item', 'podeEditar', 'ocupado', 'rascunho', 'encerrada'], ['equipar', 'desequipar', 'usar', 'verDetalhes']);
ligar(
  FichaItemDetalheDrawerComponent,
  ['visivel', 'item', 'podeEditar', 'isMestre', 'podeRepor', 'ocupado', 'rascunho', 'encerrada'],
  ['equipar', 'desequipar', 'remover', 'alterarDurabilidade', 'usar', 'gastar', 'passar', 'repor', 'darEfeito',
    'editarEfeito', 'retirarEfeito'],
);
ligar(RegistroItensComponent, ['fichaId', 'podeDesfazer', 'versao'], ['desfeito']);
ligar(PassarItemDialogComponent, ['fichaId', 'item'], ['fechou', 'passou']);
// A saída do model() é o próprio signal
Output('visivelChange')(FichaItemDetalheDrawerComponent.prototype, 'visivel');
ligar(FichaItemAcaoComponent, ['item', 'podeEditar', 'ocupado', 'rascunho', 'encerrada', 'idMotivos'], ['equipar', 'desequipar', 'usar']);
ligar(FichaItemMotivosComponent, ['item', 'idMotivos', 'rascunho']);
ligar(FichaItemEfeitoDialogComponent, ['fichaId', 'alvos'], ['salvo']);
ligar(
  FichaItemAdicionarDialogComponent,
  ['visivel', 'jogoId', 'isMestre', 'salvando', 'carga'],
  ['adicionarKit', 'adicionarItem', 'adicionarCustomizado', 'outraTela'],
);
Output('visivelChange')(FichaItemAdicionarDialogComponent.prototype, 'visivel');
ligar(DetalheConteudoComponent, ['detalhe', 'comLigacoes']);
ligar(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel'], ['action']);
ligar(AvisoCargaComponent, ['carga', 'comLinha']);
ligar(BarraAcoesComponent, ['principal', 'secundaria', 'mais', 'rotulo']);
ligarCarteira();

const item = (extra: Partial<FichaItemResponse> = {}): FichaItemResponse => ({
  id: 1,
  fichaId: 10,
  itemConfigId: 5,
  nome: 'Corda',
  equipado: false,
  duracaoAtual: null,
  duracaoPadrao: null,
  quantidade: 1,
  peso: 0,
  pesoEfetivo: 2,
  notas: null,
  adicionadoPor: 'Ana',
  raridadeId: null,
  raridadeNome: null,
  raridadeCor: null,
  dataCriacao: '2024-01-01T00:00:00',
  ...extra,
});

const inventario = (extra: Partial<FichaInventarioResponse> = {}): FichaInventarioResponse => ({
  equipados: [],
  inventario: [item()],
  pesoTotal: 12,
  capacidadeCarga: 30,
  sobrecarregado: false,
  ...extra,
});

const celular = signal(false);
let api: Record<
  'listarInventario' | 'equipar' | 'desequipar' | 'remover' | 'alterarDurabilidade' | 'agir'
  | 'criarEfeito' | 'atualizarEfeito' | 'removerEfeito', ReturnType<typeof vi.fn>>
  & Partial<Record<'gastar' | 'desfazerGasto' | 'destinos' | 'transferir', ReturnType<typeof vi.fn>>>;

const ALVOS = {
  atributos: [], aptidoes: [], bonus: [{ id: 4, nome: 'B.B.A' }], essencia: true, ameaca: true,
};
/** Resposta de sessao/acoes para o que foi enviado */
const respondeu = (delta: number, motivo: string | null = null, restam?: number) =>
  vi.fn((_ficha: number, acao: { id: string }) =>
    of({ estado: restam === undefined ? {} : { itens: [{ id: 1, nome: 'Flecha', quantidade: restam }] }, resultados: [{ id: acao.id, vida: 0, essencia: 0, membroId: null, membro: 0, motivo, itemId: 1, item: delta }] }));
const flecha = (extra: Partial<FichaItemResponse> = {}) =>
  item({ nome: 'Flecha', quantidade: 10, consumivel: true, ...extra });
const comFlecha = (extra: Partial<FichaItemResponse> = {}) =>
  api.listarInventario.mockReturnValue(of(inventario({ inventario: [flecha(extra)] })));
let toast: { success: ReturnType<typeof vi.fn> };

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

async function montar({ podeEditar = true, isMestre = false, ativa = true, rascunho = false, encerrada = false } = {}) {
  const fixture = TestBed.createComponent(FichaEquipamentosTabComponent);
  const alterado = vi.fn();
  for (const [nome, valor] of Object.entries({ fichaId: 10, jogoId: 1, podeEditar, isMestre, ativa, rascunho, encerrada, alvos: ALVOS })) {
    definir(fixture.componentInstance, nome, valor);
  }
  fixture.componentInstance.inventarioAlterado.subscribe(alterado);
  document.body.appendChild(fixture.nativeElement);
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  const raiz = fixture.nativeElement as HTMLElement;
  return { fixture, raiz, atualizar, alterado };
}

const textoDe = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const botoes = (nome: string) =>
  [...document.querySelectorAll('button')].filter(
    (b) => (b.getAttribute('aria-label') ?? textoDe(b).trim()) === nome,
  );
const botao = (nome: string) => botoes(nome)[0];

describe('FichaEquipamentosTabComponent', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    celular.set(false);
    api = {
      listarInventario: vi.fn(() => of(inventario())),
      equipar: vi.fn(() => of(item({ equipado: true }))),
      desequipar: vi.fn(),
      remover: vi.fn(() => of(undefined)),
      alterarDurabilidade: vi.fn(),
      agir: respondeu(-1),
      criarEfeito: vi.fn(() => of({})),
      atualizarEfeito: vi.fn(() => of({})),
      removerEfeito: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        { provide: CarteiraApiService, useValue: { obter: () => of({ moedas: [], podeEditar: true }) } },
        { provide: FichaItemService, useValue: api },
        { provide: ConfigApiService, useValue: {} },
        { provide: ConfigStore, useValue: {
          atributos: () => [{ id: 1, abreviacao: 'FOR', nome: 'Força' }, { id: 2, abreviacao: 'CON', nome: 'Constituição' }],
          atributoCargaId: () => 2,
        } },
        { provide: ToastService, useValue: toast },
        { provide: TelaCelular, useValue: { celular, deitado: signal(false) } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('(FE-206) cada requisito numa linha, e "Posso usar" deixa só o que dá para usar', async () => {
    const motivos = ['Precisa do nível 20. Você está no 15.', 'Precisa de Força 42. Você tem 30.'];
    api.listarInventario.mockReturnValue(of(inventario({
      inventario: [item(), item({ id: 2, nome: 'Arco', podeEquipar: false, motivos })],
    })));
    const t = await montar();
    expect([...t.raiz.querySelectorAll('li')].map((l) => l.textContent!.trim())).toEqual(expect.arrayContaining(motivos));

    [...t.raiz.querySelectorAll<HTMLElement>('p-togglebutton, p-togglebutton button')].find((b) => textoDe(b).includes('Posso usar (1)'))!.click();
    await t.atualizar();

    expect(t.raiz.textContent).toContain('Corda');
    expect(t.raiz.textContent).not.toContain('Arco');
  });

  it('(FE-206) sem item travado não há filtro', async () => {
    const t = await montar();
    expect(textoDe(t.raiz)).not.toContain('Posso usar');
  });

  /** Janela e store reais: envia "Cantil", sai por "Outro item" e escolhe "Pederneira", com a resposta presa */
  async function sairDoEnvio() {
    const doCatalogo = (id: number, nome: string) => ({
      id, nome, raridadeId: 1, raridadeNome: 'Comum', raridadeCor: '#9d9d9d',
      tipoId: 1, tipoNome: 'Aventura', categoria: 'AVENTURA', peso: 1,
    });
    const resposta = new Subject<FichaItemResponse>();
    const adicionar = vi.fn(() => resposta);
    Object.assign(api, { adicionar });
    TestBed.overrideProvider(ConfigApiService, { useValue: {
      listItens: () => of({ content: [doCatalogo(1, 'Cantil'), doCatalogo(2, 'Pederneira')], totalElements: 2 }),
      listRaridadesItem: () => of([{ id: 1, nome: 'Comum', podeJogadorAdicionar: true }]),
      listKits: () => of([]),
      listMoedas: () => of([]),
    } });
    TestBed.overrideProvider(FonteDetalheService, { useValue: {
      regras: () => of(null),
      item: () => of({ ...doCatalogo(1, 'Cantil'), efeitos: [], requisitos: [] }),
    } });
    TestBed.overrideProvider(FichaBusinessService, { useValue: {} });
    const t = await montar();
    const escolher = async (nome: string) => {
      fireEvent.click([...document.querySelectorAll('[role="option"]')].find((o) => textoDe(o).includes(nome))!);
      await t.atualizar();
    };
    (t.fixture.componentInstance as any).store.abrirDialogAdicionar();
    await t.atualizar();

    await escolher('Cantil');
    fireEvent.click(botao('Adicionar à mochila'));
    await t.atualizar();
    fireEvent.click(botao('Outro item'));
    await t.atualizar();
    await escolher('Pederneira');
    expect(adicionar).toHaveBeenCalledTimes(1);
    return { ...t, resposta, janela: () => document.querySelector('.p-dialog-content') };
  }

  it('envio no ar, "Outro item" e nova escolha: a resposta deixa a janela e a escolha (FE-175)', async () => {
    const t = await sairDoEnvio();

    t.resposta.next(item({ id: 9, nome: 'Cantil' }));
    await t.atualizar();

    expect(toast.success).toHaveBeenCalledWith('Item adicionado à mochila.');
    expect(t.janela()).not.toBeNull();
    expect(textoDe(t.janela()!)).toContain('Pederneira');
    expect(botao('Adicionar à mochila').disabled).toBe(false);
  });

  it('resposta perdida depois de sair: relê uma vez e trava o botão até a releitura voltar (FE-175)', async () => {
    const aviso = vi.fn();
    Object.assign(toast, { warning: aviso });
    const t = await sairDoEnvio();
    const releitura = new Subject<FichaInventarioResponse>();
    api.listarInventario.mockClear().mockReturnValue(releitura);

    t.resposta.error(new HttpErrorResponse({ status: 0 }));
    await t.atualizar();

    expect(api.listarInventario).toHaveBeenCalledTimes(1);
    expect(botao('Adicionar à mochila').disabled).toBe(true);
    expect(aviso).not.toHaveBeenCalled();

    releitura.next(inventario());
    releitura.complete();
    await t.atualizar();

    expect(api.listarInventario).toHaveBeenCalledTimes(1);
    expect(botao('Adicionar à mochila').disabled).toBe(false);
    expect(textoDe(t.janela()!)).toContain('Pederneira');
    expect(aviso).toHaveBeenCalledExactlyOnceWith('A resposta não chegou. Confira a mochila antes de repetir.');
  });

  it('a ajuda da carga nomeia o atributo de carga das regras, não a sigla FOR', async () => {
    const t = await montar();
    const tela = t.fixture.componentInstance as unknown as { valoresCarga: () => { atributoCarga?: string } };
    expect(tela.valoresCarga().atributoCarga).toBe('Constituição');
  });

  it('equipar relê peso e capacidade e avisa a ficha', async () => {
    const t = await montar();
    api.listarInventario.mockReturnValue(
      of(inventario({ equipados: [item({ equipado: true })], inventario: [], pesoTotal: 14, capacidadeCarga: 45 })),
    );
    fireEvent.click(botao('Equipar Corda'));
    await t.atualizar();

    expect(textoDe(t.raiz)).toContain('14 de 45 kg');
    expect(textoDe(t.raiz)).toContain('Equipados (1)');
    expect(t.alterado).toHaveBeenCalledTimes(1);
  });

  it('com limite 0 mostra só o peso, sem barra', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ capacidadeCarga: 0 })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Peso');
    expect(textoDe(t.raiz)).toContain('12 kg');
    expect(textoDe(t.raiz)).not.toContain('de 0');
    expect(t.raiz.querySelector('p-progressbar')).toBeNull();
    expect(textoDe(t.raiz)).not.toContain('FOR x 3');
  });

  it('o aviso de excesso segue a API, e não um percentual fixo (J50)', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ pesoTotal: 25 })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Perto do limite');
    expect(textoDe(t.raiz)).not.toContain('mais que o limite');
  });

  it('com penalidade, o aviso diz o que caiu e quanto aliviar, uma vez só', async () => {
    api.listarInventario.mockReturnValue(of(inventario({
      pesoTotal: 42, capacidadeCarga: 32, sobrecarregado: true,
      carga: {
        peso: 42, limite: 32, temFaixas: true, aliviar: 10,
        faixa: { aPartirDe: 100, penalidades: [{ alvo: 'ATRIBUTO', alvoConfigId: 3, alvoNome: 'Agilidade', valor: 2 }] },
      },
    })));
    const t = await montar();

    expect(textoDe(t.raiz)).toContain('Peso 42 de 32 kg. Agilidade −2. Alivie 10 kg para voltar ao normal.');
    expect(textoDe(t.raiz)).not.toContain('mais que o limite');
  });

  it('acima do limite avisa em texto', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ pesoTotal: 31, sobrecarregado: true })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Você está carregando mais que o limite.');
    expect(textoDe(t.raiz)).not.toContain('Perto do limite');
  });

  it('para quem não é o dono o aviso de peso fala da ficha', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ pesoTotal: 31, sobrecarregado: true })));
    const t = await montar();
    definir(t.fixture.componentInstance, 'ehDono', false);
    t.fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    t.fixture.detectChanges();
    expect(textoDe(t.raiz)).toContain('Carregando mais que o limite.');
    expect(textoDe(t.raiz)).not.toContain('Você está');
    expect(textoDe(t.raiz)).not.toContain('Perto do limite');
  });

  it('mochila vazia tem um botão só de adicionar', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ inventario: [], pesoTotal: 0 })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('A mochila está vazia.');
    expect(botoes('Adicionar item')).toHaveLength(1);
  });

  it('no celular o "Adicionar item" vai para a barra, uma vez só', async () => {
    celular.set(true);
    const t = await montar();
    expect(t.raiz.querySelector('app-barra-acoes')).toBeTruthy();
    expect(botoes('Adicionar item')).toHaveLength(1);
  });

  it('sem barra com a aba escondida ou só para leitura', async () => {
    celular.set(true);
    const fora = await montar({ ativa: false });
    expect(fora.raiz.querySelector('app-barra-acoes')).toBeNull();
    fora.raiz.remove();
    const leitura = await montar({ podeEditar: false });
    expect(leitura.raiz.querySelector('app-barra-acoes')).toBeNull();
  });

  it('no jogo em que só o Mestre entrega, o jogador lê isso no lugar do botão', async () => {
    TestBed.overrideProvider(PartesJogoService, { useValue: { modoPegarItem: () => 'SO_O_MESTRE', ligada: () => true } });
    const jogador = await montar();
    expect(botoes('Adicionar item')).toHaveLength(0);
    expect(textoDe(jogador.raiz)).toContain('Neste jogo, o Mestre entrega os itens.');
    jogador.raiz.remove();
    const mestre = await montar({ isMestre: true });
    expect(botoes('Adicionar item')).toHaveLength(1);
    expect(textoDe(mestre.raiz)).not.toContain('o Mestre entrega os itens');
  });

  it.each([['LIVRE', true], ['PAGANDO', false], ['SO_O_MESTRE', false]])('modo %s: o jogador repõe? %s', async (modo, pode) => {
    TestBed.overrideProvider(PartesJogoService, { useValue: { modoPegarItem: () => modo, ligada: () => true } });
    const jogador = await montar();
    const drawer = (t: typeof jogador) => t.fixture.debugElement.query(By.directive(FichaItemDetalheDrawerComponent)).componentInstance;
    expect(drawer(jogador).podeRepor()).toBe(pode);
    jogador.raiz.remove();
    expect(drawer(await montar({ isMestre: true })).podeRepor()).toBe(true);
  });

  it('só leitura não mostra "Adicionar item"', async () => {
    await montar({ podeEditar: false });
    expect(botoes('Adicionar item')).toHaveLength(0);
  });

  it('comprado: o aviso diz o preço e o dinheiro é relido', async () => {
    Object.assign(api, { adicionar: vi.fn(() => of(item({ id: 9, nome: 'Adaga' }))) });
    const t = await montar();
    const id = TestBed.inject(ComprasPendentes).id('10:item:1:1', 'Compra feita: Adaga por 60 de Prata.');
    // viewChild não liga em JIT
    const reler = vi.fn();
    (t.fixture.componentInstance as any).carteira = () => ({ reler });

    (t.fixture.componentInstance as any).onAdicionarItem({
      itemConfigId: 1, quantidade: 1, forcarAdicao: false, forma: 'COMPREI', compraId: id });
    await t.atualizar();

    expect(toast.success).toHaveBeenCalledWith('Compra feita: Adaga por 60 de Prata.');
    expect(reler).toHaveBeenCalledTimes(1);
  });

  it('tabela no computador e linhas no celular', async () => {
    const computador = await montar();
    expect(computador.raiz.querySelector('p-table')).toBeTruthy();
    computador.raiz.remove();
    celular.set(true);
    const telefone = await montar();
    expect(telefone.raiz.querySelector('p-table')).toBeNull();
    expect(telefone.raiz.querySelector('app-ficha-item-card')).toBeTruthy();
  });

  it('erro ao carregar oferece tentar de novo', async () => {
    api.listarInventario.mockReturnValueOnce(throwError(() => new Error('x')));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Não foi possível carregar a mochila.');
    fireEvent.click(botao('Tentar novamente'));
    await t.atualizar();
    expect(textoDe(t.raiz)).toContain('Corda');
  });

  async function pedirRemocao() {
    const t = await montar();
    const confirmacao = t.fixture.debugElement.injector.get(ConfirmationService);
    const confirmar = vi.spyOn(confirmacao, 'confirm');
    fireEvent.click(botao('Ver detalhes de Corda'));
    await t.atualizar();
    fireEvent.click(botao('Remover'));
    await t.atualizar();
    return { t, pedido: confirmar.mock.calls[0][0] };
  }

  it('remover pede confirmação e só comemora depois da resposta (J49)', async () => {
    const { t, pedido } = await pedirRemocao();
    expect(api.remover).not.toHaveBeenCalled();
    pedido.accept!();
    await t.atualizar();
    expect(api.remover).toHaveBeenCalledWith(10, 1);
    expect(toast.success).toHaveBeenCalledWith('"Corda" removido da mochila.');
    expect(t.alterado).toHaveBeenCalled();
  });

  it('remoção que falha não diz que removeu (J49)', async () => {
    api.remover.mockReturnValue(throwError(() => new Error('x')));
    const { t, pedido } = await pedirRemocao();
    pedido.accept!();
    await t.atualizar();
    expect(toast.success).not.toHaveBeenCalled();
    expect(t.alterado).not.toHaveBeenCalled();
  });
});

/** O gasto, contado na mesma lista de `agir`: cada toque é uma ação com o seu id */
const gastarPorAgir = () => vi.fn((ficha: number, itemId: number, quantidade: number, chave: string) =>
  (api.agir as any)(ficha, { id: chave, tipo: 'ITEM', itemId, valor: -quantidade }).pipe(map((r: any) => {
    const motivo = r.resultados[0].motivo;
    if (motivo) throw new HttpErrorResponse({ status: 400, error: { message: motivo } });
    return { movimentoId: 77, itemId, nome: 'Flecha', restante: r.estado.itens?.[0].quantidade ?? 10 - quantidade };
  })));

describe('FichaEquipamentosTabComponent: usar, efeito próprio e requisito', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    celular.set(true);
    api = {
      listarInventario: vi.fn(() => of(inventario({ inventario: [flecha()] }))),
      equipar: vi.fn(), desequipar: vi.fn(), remover: vi.fn(() => of(undefined)), alterarDurabilidade: vi.fn(),
      agir: respondeu(-1),
      gastar: gastarPorAgir(),
      desfazerGasto: vi.fn(() => of({ movimentoId: 77, itemId: 1, nome: 'Flecha', restante: 10 })),
      criarEfeito: vi.fn(() => of({})), atualizarEfeito: vi.fn(() => of({})), removerEfeito: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        { provide: FichaItemService, useValue: api },
        { provide: ConfigApiService, useValue: {} },
        { provide: ConfigStore, useValue: { atributos: () => [], atributoCargaId: () => null } },
        { provide: ToastService, useValue: toast },
        { provide: TelaCelular, useValue: { celular, deitado: signal(false) } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  const acao = (chamada = 0) => api.agir.mock.calls[chamada][1];
  /** A releitura depois do uso já vem com uma a menos */
  const releComNove = () => api.listarInventario
    .mockReturnValueOnce(of(inventario({ inventario: [flecha()] })))
    .mockReturnValue(of(inventario({ inventario: [flecha({ quantidade: 9 })] })));

  it('"Usar" manda a ação de item, diz o que sobrou e desfaz pelo alvo', async () => {
    releComNove();
    const t = await montar();
    expect(botao('Equipar Flecha')).toBeUndefined();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();

    expect(api.agir).toHaveBeenCalledTimes(1);
    expect(acao()).toEqual({ id: expect.any(String), tipo: 'ITEM', itemId: 1, valor: -1 });
    expect(textoDe(t.raiz)).toContain('Usou 1 Flecha. Restam 9.');
    expect(t.alterado).toHaveBeenCalled();

    fireEvent.click(botao('Desfazer'));
    await t.atualizar();
    expect(api.desfazerGasto).toHaveBeenCalledWith(10, 77);
    expect(botao('Desfazer')).toBeUndefined();
  });

  it('dois toques com o envio aberto são uma chamada só', async () => {
    api.agir.mockImplementation(() => new Subject());
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(api.agir).toHaveBeenCalledTimes(1);
    expect((botao('Usar Flecha') as HTMLButtonElement).disabled).toBe(true);
  });

  it('falhou: "Tentar de novo" repete o mesmo id', async () => {
    // O servidor gravou e a resposta se perdeu: o reenvio devolve a mesma contagem
    api.agir = respondeu(-1, null, 9).mockImplementationOnce(() => throwError(() => new Error('sem rede')));
    releComNove();
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    fireEvent.click(botao('Tentar de novo'));
    await t.atualizar();
    expect(api.agir).toHaveBeenCalledTimes(2);
    expect(acao(1)).toEqual(acao(0));
    expect(textoDe(t.raiz)).toContain('Usou 1 Flecha.');
  });

  const semResposta = () => throwError(() => new HttpErrorResponse({ status: 0 }));

  it('resposta perdida: "Usar" de novo manda o mesmo id e relê a mochila; depois disso, id novo', async () => {
    api.agir.mockImplementationOnce(semResposta);
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(api.listarInventario).toHaveBeenCalledTimes(2);

    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(acao(1)).toEqual(acao(0));

    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(acao(2).id).not.toBe(acao(0).id);
  });

  it('usar outro item no meio não esquece o uso sem resposta', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ inventario: [flecha(), flecha({ id: 2, nome: 'Virote' })] })));
    api.agir.mockImplementationOnce(semResposta);
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    fireEvent.click(botao('Usar Virote'));
    await t.atualizar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(acao(2)).toEqual(acao(0));
  });

  it('o uso sem resposta gastou a última: tocar em "Tentar de novo" ainda confirma', async () => {
    api.listarInventario
      .mockReturnValueOnce(of(inventario({ inventario: [flecha({ quantidade: 1 })] })))
      .mockReturnValue(of(inventario({ inventario: [flecha({ quantidade: 0 })] })));
    api.agir.mockImplementationOnce(semResposta);
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    fireEvent.click(botao('Tentar de novo'));
    await t.atualizar();
    expect(acao(1)).toEqual(acao(0));
  });

  it('o item saiu da mochila: a mensagem aparece no topo da lista', async () => {
    api.listarInventario
      .mockReturnValueOnce(of(inventario({ inventario: [flecha()] })))
      .mockReturnValue(of(inventario({ inventario: [] })));
    api.agir = respondeu(0, 'Esse item não está mais na mochila.');
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(botao('Usar Flecha')).toBeUndefined();
    expect(textoDe(t.raiz)).toContain('Esse item não está mais na mochila.');
  });

  it('a quantidade mudou por fora: o aviso velho e o "Desfazer" somem', async () => {
    api.listarInventario
      .mockReturnValueOnce(of(inventario({ inventario: [flecha()] })))
      .mockReturnValueOnce(of(inventario({ inventario: [flecha({ quantidade: 9 })] })))
      .mockReturnValue(of(inventario({ inventario: [flecha({ quantidade: 8 })] })));
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(textoDe(t.raiz)).toContain('Restam 9.');
    t.fixture.componentInstance.reler();
    await t.atualizar();
    expect(textoDe(t.raiz)).not.toContain('Restam 9.');
    expect(botao('Desfazer')).toBeUndefined();
  });

  async function repor(t: Awaited<ReturnType<typeof montar>>, quantidade: number) {
    fireEvent.click(botao('Ver detalhes de Flecha'));
    await t.atualizar();
    t.fixture.debugElement.query(By.directive(FichaItemDetalheDrawerComponent))
      .componentInstance.repor.emit({ itemId: 1, quantidade });
    await t.atualizar();
  }

  it('usar perdido, repor, usar manda id novo', async () => {
    api.agir.mockImplementationOnce(semResposta);
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    await repor(t, 5);
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(acao(2).id).not.toBe(acao(0).id);
  });

  it('repor perdido, usar, repor manda id novo', async () => {
    api.agir.mockImplementationOnce(semResposta);
    const t = await montar();
    await repor(t, 5);
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    await repor(t, 5);
    expect(acao(2)).toMatchObject({ valor: 5 });
    expect(acao(2).id).not.toBe(acao(0).id);
  });

  it('pedido pendurado: em 15 s libera o botão e o toque seguinte manda o mesmo id', async () => {
    api.agir.mockImplementationOnce(() => new Subject());
    const t = await montar();
    vi.useFakeTimers();
    try {
      fireEvent.click(botao('Usar Flecha'));
      vi.advanceTimersByTime(15_000);
    } finally {
      vi.useRealTimers();
    }
    await t.atualizar();
    expect((botao('Usar Flecha') as HTMLButtonElement).disabled).toBe(false);
    expect(textoDe(t.raiz)).toContain('Não foi possível confirmar');
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(acao(1)).toEqual(acao(0));
  });

  it('o motivo da recusa vira a mensagem', async () => {
    api.agir = respondeu(0, 'Acabou: não há mais Flecha.');
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(textoDe(t.raiz)).toContain('Acabou: não há mais Flecha.');
    expect(botao('Desfazer')).toBeUndefined();
  });

  it('a última unidade gasta tira o item da lista e ainda deixa desfazer', async () => {
    api.listarInventario
      .mockReturnValueOnce(of(inventario({ inventario: [flecha({ quantidade: 1 })] })))
      .mockReturnValue(of(inventario({ inventario: [] })));
    api.agir = respondeu(-1, null, 0);
    const t = await montar();
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(botao('Usar Flecha')).toBeUndefined();
    expect(textoDe(t.raiz)).toContain('Acabou e saiu da mochila.');
    expect(botao('Desfazer')).toBeTruthy();
  });

  it('quantidade 0 mostra "Acabou" e não envia', async () => {
    comFlecha({ quantidade: 0 });
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Acabou');
    fireEvent.click(botao('Usar Flecha'));
    await t.atualizar();
    expect(api.agir).not.toHaveBeenCalled();
  });

  it.each([['celular', true], ['computador', false]])(
    '%s: item guardado em quantidade tem "Gastar 1" à vista, com desfazer', async (_tela, ehCelular) => {
      celular.set(ehCelular);
      const racao = (quantidade: number) =>
        of(inventario({ inventario: [flecha({ nome: 'Ração', consumivel: false, quantidade })] }));
      api.listarInventario.mockReturnValueOnce(racao(10)).mockReturnValue(racao(9));
      const t = await montar();
      expect(botao('Equipar Ração')).toBeTruthy();
      fireEvent.click(botao('Gastar 1 Ração'));
      await t.atualizar();
      expect(acao()).toMatchObject({ tipo: 'ITEM', itemId: 1, valor: -1 });
      expect(botao('Desfazer')).toBeTruthy();
    });

  it('consumível de catálogo fica só com "Usar"', async () => {
    await montar();
    expect(botao('Usar Flecha')).toBeTruthy();
    expect(botao('Gastar 1 Flecha')).toBeUndefined();
  });

  it('consumível customizado de uma unidade tem "Gastar 1" na lista', async () => {
    comFlecha({ itemConfigId: null, quantidade: 1 });
    await montar();
    expect(botao('Gastar 1 Flecha')).toBeTruthy();
  });

  it('uma unidade que não é consumível só se gasta pelo detalhe', async () => {
    comFlecha({ consumivel: false, quantidade: 1 });
    await montar();
    expect(botao('Gastar 1 Flecha')).toBeUndefined();
  });

  it.each([
    ['rascunho', { rascunho: true }],
    ['morta ou abandonada', { encerrada: true }],
    ['quem não edita', { podeEditar: false }],
  ])('%s: sem "Gastar 1" na lista', async (_caso, opcoes) => {
    comFlecha({ consumivel: false });
    await montar(opcoes);
    expect(botao('Gastar 1 Flecha')).toBeUndefined();
  });

  it('rascunho: o detalhe diz por que não dá para gastar', async () => {
    const t = await montar({ rascunho: true });
    fireEvent.click(botao('Ver detalhes de Flecha'));
    await t.atualizar();
    expect(textoDe(document.body)).toContain('Finalize a ficha para gastar itens.');
  });

  it('item sem catálogo segue com "Equipar" na lista, ao lado de "Gastar 1"', async () => {
    comFlecha({ itemConfigId: null });
    const t = await montar();
    expect(botao('Equipar Flecha')).toBeTruthy();
    expect(botao('Gastar 1 Flecha')).toBeTruthy();
    expect(botao('Usar Flecha')).toBeUndefined();
    fireEvent.click(botao('Ver detalhes de Flecha'));
    await t.atualizar();
    expect(botao('Gastar 1')).toBeTruthy();
  });

  it('rascunho não usa', async () => {
    await montar({ rascunho: true });
    expect(botao('Usar Flecha')).toBeUndefined();
  });

  it('requisito: "Equipar" desligado com o motivo escrito e ligado ao botão', async () => {
    api.listarInventario.mockReturnValue(of(inventario({
      inventario: [item({ podeEquipar: false, motivos: ['Força 3 ou mais'] })],
    })));
    const t = await montar();
    const equipar = botao('Equipar Corda') as HTMLButtonElement;
    expect(equipar.disabled).toBe(true);
    const id = equipar.getAttribute('aria-describedby')!;
    expect(textoDe(document.getElementById(id)!)).toContain('Força 3 ou mais');
    expect(textoDe(t.raiz)).toContain('Força 3 ou mais');
  });

  it('equipado que deixou de cumprir avisa e ainda deixa tirar', async () => {
    api.listarInventario.mockReturnValue(of(inventario({
      inventario: [], equipados: [item({ equipado: true, podeEquipar: false, motivos: ['Nível 5'] })],
    })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Não cumpre mais: Nível 5');
    expect((botao('Tirar Corda') as HTMLButtonElement).disabled).toBe(false);
  });

  it('jogador não vê "Dar efeito"', async () => {
    const t = await montar();
    fireEvent.click(botao('Ver detalhes de Flecha'));
    await t.atualizar();
    expect(botao('Dar efeito')).toBeUndefined();
  });

  async function abrirEfeito() {
    const t = await montar({ isMestre: true });
    fireEvent.click(botao('Ver detalhes de Flecha'));
    await t.atualizar();
    fireEvent.click(botao('Dar efeito'));
    await t.atualizar();
    const dialogo = t.fixture.debugElement.query(By.directive(FichaItemEfeitoDialogComponent))
      .componentInstance as any;
    dialogo.mudar({ alvo: 'BONUS' });
    dialogo.mudar({ alvoConfigId: 4, valor: 1, nome: ' Espada afiada ' });
    await t.atualizar();
    return { ...t, dialogo };
  }

  it('o Mestre dá "+1 B.B.A" e a ficha é relida', async () => {
    const t = await abrirEfeito();
    fireEvent.click(botao('Salvar efeito'));
    await t.atualizar();
    expect(api.criarEfeito).toHaveBeenCalledWith(10, 1, { alvo: 'BONUS', alvoConfigId: 4, valor: 1, nome: 'Espada afiada' });
    expect(t.alterado).toHaveBeenCalled();
    expect(api.listarInventario).toHaveBeenCalledTimes(2);
  });

  it('o erro fica no diálogo, com o que foi digitado', async () => {
    api.criarEfeito.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Escolha um alvo que exista neste jogo.' } })));
    const t = await abrirEfeito();
    fireEvent.click(botao('Salvar efeito'));
    await t.atualizar();
    expect(textoDe(document.body)).toContain('Escolha um alvo que exista neste jogo.');
    expect(t.dialogo.form().nome).toBe(' Espada afiada ');
  });

  it('remover item com efeito próprio avisa que os efeitos vão junto', async () => {
    comFlecha({ efeitosProprios: [{ id: 1, alvo: 'BONUS', alvoConfigId: 4, alvoNome: 'B.B.A', valor: 1, nome: 'Afiada' }] });
    const t = await montar();
    const confirmar = vi.spyOn(t.fixture.componentRef.injector.get(ConfirmationService), 'confirm');
    fireEvent.click(botao('Ver detalhes de Flecha'));
    await t.atualizar();
    expect(textoDe(document.body)).toContain('Só neste personagem');
    expect(textoDe(document.body)).toContain('Só vale equipado.');
    fireEvent.click(botao('Remover'));
    expect(confirmar.mock.calls[0][0].message).toContain('Os efeitos dados a ele vão junto.');
  });

  it('(FE-225) para o Mestre o requisito fala do personagem, não de "você"', async () => {
    const motivos = ['Precisa do nível 20. Você está no 15.', 'Precisa de Força 42. Você tem 30.'];
    api.listarInventario.mockReturnValue(of(inventario({
      inventario: [item({ podeEquipar: false, motivos })],
    })));
    const t = await montar({ isMestre: true });
    expect(textoDe(t.raiz)).toContain('Precisa do nível 20. O personagem está no 15.');
    expect(textoDe(t.raiz)).toContain('Precisa de Força 42. O personagem tem 30.');
    expect(textoDe(t.raiz)).not.toContain('Você');
  });

  it('(FE-225) o que não se veste não mostra "Equipar" nem o que falta para equipar', async () => {
    api.listarInventario.mockReturnValue(of(inventario({
      inventario: [item({ categoria: 'AVENTURA', podeEquipar: false, motivos: ['Força 3 ou mais'] })],
    })));
    const t = await montar();
    expect(botao('Equipar Corda')).toBeUndefined();
    expect(textoDe(t.raiz)).not.toContain('Para equipar');
  });

  it('(FE-189) item de aventura com efeito dado só a ele pode ser equipado', async () => {
    api.listarInventario.mockReturnValue(of(inventario({
      inventario: [item({ categoria: 'AVENTURA', dadivas: [{ id: 9, tipo: 'DA_VANTAGEM', texto: 'Dá a vantagem Faro, nível 1' }] })],
    })));
    await montar();
    expect(botao('Equipar Corda')).toBeTruthy();
  });
});
