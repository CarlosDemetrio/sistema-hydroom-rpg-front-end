/**
 * FichaEquipamentosStore — Spec
 *
 * Cenarios cobertos:
 * 1.  Estado inicial: arrays vazios, loading=false, erro=null
 * 2.  carregar: popula equipados, inventario, pesoTotal, capacidadeCarga
 * 3.  carregar: define erro quando service falha
 * 4.  equipar: move item de inventario para equipados localmente
 * 5.  desequipar: move item de equipados para inventario localmente
 * 6.  remover: remove item das duas listas
 * 7.  remover: fecha drawer se item detalhado era o removido
 * 8.  adicionar: adiciona item ao inventario e fecha dialog
 * 9.  abrirDetalhe: define itemDetalhado e drawerDetalheAberto=true
 * 10. fecharDetalhe: limpa itemDetalhado e drawerDetalheAberto=false
 * 11. abrirDialogAdicionar: define dialogAdicionarAberto=true
 * 12. equipadosViewModel: calcula raridadeCorEfetiva corretamente
 * 13. inventarioViewModel: marca estaQuebrado quando duracaoAtual=0
 */

import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { FichaEquipamentosStore, toViewModel } from './ficha-equipamentos.store';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from '@services/toast.service';
import {
  FichaInventarioResponse,
  FichaItemResponse,
} from '@core/models/ficha-item.model';

// ---------------------------------------------------------------------------
// Dados de teste
// ---------------------------------------------------------------------------

function makeItem(overrides: Partial<FichaItemResponse> = {}): FichaItemResponse {
  return {
    id: 1,
    fichaId: 10,
    itemConfigId: 5,
    nome: 'Espada Curta',
    equipado: false,
    duracaoAtual: 80,
    duracaoPadrao: 100,
    quantidade: 1,
    peso: 2.0,
    pesoEfetivo: 2.0,
    notas: null,
    adicionadoPor: 'Mestre',
    raridadeId: 1,
    raridadeNome: 'Comum',
    raridadeCor: '#ff0000',
    dataCriacao: '2024-01-01T00:00:00',
    ...overrides,
  };
}

const inventarioMock: FichaInventarioResponse = {
  equipados: [makeItem({ id: 2, equipado: true })],
  inventario: [makeItem({ id: 1, equipado: false })],
  pesoTotal: 4.0,
  capacidadeCarga: 18.0,
  sobrecarregado: false,
};

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('FichaEquipamentosStore', () => {
  let store: InstanceType<typeof FichaEquipamentosStore>;
  let mockService: {
    listarInventario: ReturnType<typeof vi.fn>;
    equipar: ReturnType<typeof vi.fn>;
    desequipar: ReturnType<typeof vi.fn>;
    remover: ReturnType<typeof vi.fn>;
    adicionar: ReturnType<typeof vi.fn>;
    adicionarCustomizado: ReturnType<typeof vi.fn>;
    adicionarKit: ReturnType<typeof vi.fn>;
    alterarDurabilidade: ReturnType<typeof vi.fn>;
  };

  const toast = { error: vi.fn(), warning: vi.fn() };

  beforeEach(() => {
    toast.error.mockClear();
    toast.warning.mockClear();
    mockService = {
      listarInventario: vi.fn(),
      equipar: vi.fn(),
      desequipar: vi.fn(),
      remover: vi.fn(),
      adicionar: vi.fn(),
      adicionarCustomizado: vi.fn(),
      adicionarKit: vi.fn(),
      alterarDurabilidade: vi.fn(),
    };
    // Toda gravação relê o inventário; aqui a releitura não responde.
    mockService.listarInventario.mockReturnValue(NEVER);

    TestBed.configureTestingModule({
      providers: [
        FichaEquipamentosStore,
        { provide: FichaItemService, useValue: mockService },
        { provide: ToastService, useValue: toast },
      ],
    });
    store = TestBed.inject(FichaEquipamentosStore);
  });

  // --- 1. Estado inicial ---
  it('inicia com arrays vazios e loading=false', () => {
    expect(store.equipados()).toEqual([]);
    expect(store.inventario()).toEqual([]);
    expect(store.loading()).toBe(false);
    expect(store.erro()).toBeNull();
  });

  // --- 2. carregar: sucesso ---
  it('popula inventario ao carregar com sucesso', () => {
    const subject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(subject.asObservable());

    store.carregar(10);
    expect(store.loading()).toBe(true);

    subject.next(inventarioMock);
    subject.complete();

    expect(store.loading()).toBe(false);
    expect(store.equipados()).toHaveLength(1);
    expect(store.inventario()).toHaveLength(1);
    expect(store.pesoTotal()).toBe(4.0);
    expect(store.capacidadeCarga()).toBe(18.0);
  });

  // --- 3. carregar: erro ---
  it('define erro quando service falha', () => {
    const subject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(subject.asObservable());

    store.carregar(10);
    subject.error(new Error('Network error'));

    expect(store.loading()).toBe(false);
    expect(store.erro()).toBeTruthy();
  });

  // --- 4. equipar: move item ---
  it('erro ao gravar rele a mochila: o item pode ja nao existir', () => {
    mockService.equipar.mockReturnValue(throwError(() => ({ status: 404 })));
    store.equipar(10, 1);
    expect(mockService.listarInventario).toHaveBeenCalledWith(10);
    expect(store.ocupados()).toEqual([]);
  });

  it('move item de inventario para equipados ao equipar', () => {
    const itemInv = makeItem({ id: 1, equipado: false });
    const itemEq = makeItem({ id: 1, equipado: true });
    const subject = new Subject<FichaItemResponse>();
    mockService.equipar.mockReturnValue(subject.asObservable());

    // Setup inicial: item no inventario
    const loadSubject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(loadSubject.asObservable());
    store.carregar(10);
    loadSubject.next({ ...inventarioMock, inventario: [itemInv], equipados: [] });
    loadSubject.complete();

    store.equipar(10, 1);
    subject.next(itemEq);
    subject.complete();

    expect(store.inventario().find((i) => i.id === 1)).toBeUndefined();
    expect(store.equipados().find((i) => i.id === 1)).toBeTruthy();
  });

  // --- 5. desequipar: move item ---
  it('move item de equipados para inventario ao desequipar', () => {
    const itemEq = makeItem({ id: 2, equipado: true });
    const itemInv = makeItem({ id: 2, equipado: false });
    const subject = new Subject<FichaItemResponse>();
    mockService.desequipar.mockReturnValue(subject.asObservable());

    const loadSubject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(loadSubject.asObservable());
    store.carregar(10);
    loadSubject.next({ ...inventarioMock, equipados: [itemEq], inventario: [] });
    loadSubject.complete();

    store.desequipar(10, 2);
    subject.next(itemInv);
    subject.complete();

    expect(store.equipados().find((i) => i.id === 2)).toBeUndefined();
    expect(store.inventario().find((i) => i.id === 2)).toBeTruthy();
  });

  // --- 6. remover: remove das listas ---
  it('remove item das listas ao remover', () => {
    const subject = new Subject<void>();
    mockService.remover.mockReturnValue(subject.asObservable());

    const loadSubject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(loadSubject.asObservable());
    store.carregar(10);
    loadSubject.next(inventarioMock);
    loadSubject.complete();

    store.remover(10, 1);
    subject.next();
    subject.complete();

    expect(store.inventario().find((i) => i.id === 1)).toBeUndefined();
  });

  // --- 7. remover: fecha drawer do item removido ---
  it('fecha drawer quando o item detalhado e removido', () => {
    const item = makeItem({ id: 1 });
    const subject = new Subject<void>();
    mockService.remover.mockReturnValue(subject.asObservable());

    const loadSubject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(loadSubject.asObservable());
    store.carregar(10);
    loadSubject.next({ ...inventarioMock, inventario: [item], equipados: [] });
    loadSubject.complete();

    store.abrirDetalhe(item);
    expect(store.drawerDetalheAberto()).toBe(true);

    store.remover(10, 1);
    subject.next();
    subject.complete();

    expect(store.drawerDetalheAberto()).toBe(false);
    expect(store.itemDetalhado()).toBeNull();
  });

  // --- 8. adicionar: adiciona ao inventario ---
  it('adiciona item ao inventario ao chamar adicionar', () => {
    const novoItem = makeItem({ id: 99, nome: 'Arco Curto' });
    const subject = new Subject<FichaItemResponse>();
    mockService.adicionar.mockReturnValue(subject.asObservable());

    const onSuccess = vi.fn();
    store.adicionar(
      10,
      { itemConfigId: 3, quantidade: 1, forcarAdicao: false },
      onSuccess,
    );
    subject.next(novoItem);
    subject.complete();

    expect(store.inventario().find((i) => i.id === 99)).toBeTruthy();
    expect(store.dialogAdicionarAberto()).toBe(false);
    expect(onSuccess).toHaveBeenCalled();
  });

  // --- 9. abrirDetalhe ---
  it('define itemDetalhado e abre drawer ao abrirDetalhe', () => {
    const item = makeItem({ id: 5 });
    store.abrirDetalhe(item);
    expect(store.itemDetalhado()).toEqual(item);
    expect(store.drawerDetalheAberto()).toBe(true);
  });

  // --- 10. fecharDetalhe ---
  it('limpa itemDetalhado e fecha drawer ao fecharDetalhe', () => {
    const item = makeItem();
    store.abrirDetalhe(item);
    store.fecharDetalhe();
    expect(store.itemDetalhado()).toBeNull();
    expect(store.drawerDetalheAberto()).toBe(false);
  });

  // --- 11. abrirDialogAdicionar ---
  it('define dialogAdicionarAberto=true ao abrirDialogAdicionar', () => {
    store.abrirDialogAdicionar();
    expect(store.dialogAdicionarAberto()).toBe(true);
  });

  // --- 12. equipadosViewModel: raridadeCorEfetiva ---
  it('calcula raridadeCorEfetiva como cor da raridade quando definida', () => {
    const loadSubject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(loadSubject.asObservable());
    store.carregar(10);
    loadSubject.next({
      ...inventarioMock,
      equipados: [makeItem({ id: 2, equipado: true, raridadeCor: '#ff0000' })],
      inventario: [],
    });
    loadSubject.complete();

    const vm = store.equipadosViewModel()[0];
    expect(vm.raridadeCorEfetiva).toBe('#ff0000');
  });

  // --- 13. inventarioViewModel: estaQuebrado quando duracaoAtual=0 ---
  it('marca estaQuebrado=true quando duracaoAtual=0 e duracaoPadrao definido', () => {
    const loadSubject = new Subject<FichaInventarioResponse>();
    mockService.listarInventario.mockReturnValue(loadSubject.asObservable());
    store.carregar(10);
    loadSubject.next({
      ...inventarioMock,
      inventario: [makeItem({ id: 1, duracaoAtual: 0, duracaoPadrao: 100 })],
      equipados: [],
    });
    loadSubject.complete();

    const vm = store.inventarioViewModel()[0];
    expect(vm.estaQuebrado).toBe(true);
  });

  describe('compra', () => {
    const pedido = { itemConfigId: 1, quantidade: 1, forcarAdicao: false, forma: 'COMPREI' as const, compraId: 'c1' };

    it('409 quer dizer que já foi: fecha, avisa e relê', () => {
      mockService.adicionar.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Esta compra já foi registrada.' } })));
      const onSuccess = vi.fn();
      store.abrirDialogAdicionar();
      store.adicionar(10, pedido, onSuccess);
      expect(store.dialogAdicionarAberto()).toBe(false);
      expect(store.salvando()).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(toast.error).not.toHaveBeenCalled();
      expect(mockService.listarInventario).toHaveBeenCalledWith(10);
    });

    it('409 de duas gravações juntas: nada foi comprado, a janela fica e diz para tentar de novo', () => {
      const message = 'Outra mudança aconteceu ao mesmo tempo. Tente de novo.';
      mockService.adicionar.mockReturnValue(throwError(() => ({ status: 409, error: { message } })));
      const onSuccess = vi.fn();
      const aoFalhar = vi.fn();
      store.abrirDialogAdicionar();
      store.adicionar(10, pedido, onSuccess, aoFalhar);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(aoFalhar).toHaveBeenCalledTimes(1);
      expect(store.dialogAdicionarAberto()).toBe(true);
      expect(store.salvando()).toBe(false);
      expect(toast.error).toHaveBeenCalledWith(message);
    });

    it('recusa: a janela fica e a frase do servidor aparece', () => {
      mockService.adicionarKit.mockReturnValue(throwError(() => ({ status: 400, error: { message: 'Faltam 40 de Prata.' } })));
      const aoFalhar = vi.fn();
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn(), { forma: 'COMPREI', compraId: 'c2' }, aoFalhar);
      expect(mockService.adicionarKit).toHaveBeenCalledWith(10, 4, { forma: 'COMPREI', compraId: 'c2' });
      expect(store.dialogAdicionarAberto()).toBe(true);
      expect(toast.error).toHaveBeenCalledWith('Faltam 40 de Prata.');
      expect(aoFalhar).toHaveBeenCalledTimes(1);
    });
  });

  describe('kit', () => {
    it('dois toques mandam um pedido só', () => {
      mockService.adicionarKit.mockReturnValue(NEVER);
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      store.adicionarKit(10, 4, vi.fn());
      expect(mockService.adicionarKit).toHaveBeenCalledTimes(1);
    });

    it('deu certo: fecha, avisa e relê a mochila', () => {
      mockService.adicionarKit.mockReturnValue(of([makeItem({ id: 9 })]));
      const onSuccess = vi.fn();
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, onSuccess);
      expect(store.dialogAdicionarAberto()).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(mockService.listarInventario).toHaveBeenCalledWith(10);
    });

    it('recusado (403): a janela continua aberta e destravada; a mensagem é a do interceptor', () => {
      mockService.adicionarKit.mockReturnValue(throwError(() => ({ status: 403 })));
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      expect(store.dialogAdicionarAberto()).toBe(true);
      expect(store.salvando()).toBe(false);
    });

    it('resposta perdida: relê a mochila antes de liberar o botão', () => {
      const releitura = new Subject<FichaInventarioResponse>();
      mockService.adicionarKit.mockReturnValue(throwError(() => ({ status: 0 })));
      mockService.listarInventario.mockReturnValue(releitura);
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      expect(store.salvando()).toBe(true);
      expect(toast.warning).not.toHaveBeenCalled();

      releitura.next(inventarioMock);

      expect(store.salvando()).toBe(false);
      expect(toast.warning).toHaveBeenCalledWith('A resposta não chegou. Confira a mochila antes de repetir.');
    });

    it('sem conexão antes de enviar: nada saiu, e é isso que diz (FE-175)', () => {
      const rede = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      mockService.adicionarKit.mockReturnValue(throwError(() => ({ status: 0 })));
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      expect(store.salvando()).toBe(false);
      expect(store.dialogAdicionarAberto()).toBe(true);
      expect(toast.warning).toHaveBeenCalledExactlyOnceWith('Sem conexão. Nada foi adicionado.');
      rede.mockRestore();
    });

    it('rede caiu depois de enviar: continua mandando conferir (FE-175)', () => {
      const rede = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
      mockService.adicionarKit.mockImplementation(() => {
        rede.mockReturnValue(false);
        return throwError(() => ({ status: 0 }));
      });
      mockService.listarInventario.mockReturnValue(of(inventarioMock));
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      expect(toast.warning).toHaveBeenCalledExactlyOnceWith('A resposta não chegou. Confira a mochila antes de repetir.');
      rede.mockRestore();
    });

    it('quem saiu da tela do envio não tem a janela fechada pela resposta (FE-175)', () => {
      const resposta = new Subject<FichaItemResponse[]>();
      mockService.adicionarKit.mockReturnValue(resposta);
      const onSuccess = vi.fn();
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, onSuccess);
      (store as any).deixarEnvio?.();
      resposta.next([makeItem({ id: 9 })]);
      expect(store.dialogAdicionarAberto()).toBe(true);
      expect(store.salvando()).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    it('item avulso com o servidor fora: relê e pede para conferir', () => {
      mockService.adicionar.mockReturnValue(throwError(() => ({ status: 503 })));
      mockService.listarInventario.mockReturnValue(of(inventarioMock));
      store.abrirDialogAdicionar();
      store.adicionar(10, { itemConfigId: 1, quantidade: 1, forcarAdicao: false }, vi.fn());
      expect(mockService.listarInventario).toHaveBeenCalledWith(10);
      expect(store.salvando()).toBe(false);
      expect(toast.warning).toHaveBeenCalledWith('A resposta não chegou. Confira a mochila antes de repetir.');
    });

    it('fechar e reabrir com o envio no ar não manda outro', () => {
      mockService.adicionarKit.mockReturnValue(NEVER);
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      store.fecharDialogAdicionar();
      store.abrirDialogAdicionar();
      store.adicionarKit(10, 4, vi.fn());
      expect(mockService.adicionarKit).toHaveBeenCalledTimes(1);
      expect(store.salvando()).toBe(true);
    });
  });

  // --- Releitura depois de gravar (J48) ---
  describe('depois de gravar', () => {
    const relido: FichaInventarioResponse = {
      equipados: [makeItem({ id: 1, equipado: true })],
      inventario: [],
      pesoTotal: 2,
      capacidadeCarga: 30,
      sobrecarregado: true,
    };

    it('equipar relê peso, capacidade e sobrecarga sem esconder a lista, e avisa o sucesso', () => {
      mockService.equipar.mockReturnValue(of(makeItem({ id: 1, equipado: true })));
      mockService.listarInventario.mockReturnValue(of(relido));
      const onSuccess = vi.fn();

      store.equipar(10, 1, onSuccess);

      expect(store.pesoTotal()).toBe(2);
      expect(store.capacidadeCarga()).toBe(30);
      expect(store.sobrecarregado()).toBe(true);
      expect(store.loading()).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(store.ocupados()).toEqual([]);
    });

    it('não repete o pedido enquanto o item está ocupado', () => {
      mockService.equipar.mockReturnValue(NEVER);
      store.equipar(10, 1);
      store.equipar(10, 1);
      expect(mockService.equipar).toHaveBeenCalledTimes(1);
      expect(store.ocupados()).toEqual([1]);
    });

    it('falha ao remover não avisa sucesso e libera o item (J49)', () => {
      mockService.remover.mockReturnValue(throwError(() => new Error('x')));
      const onSuccess = vi.fn();
      store.remover(10, 1, onSuccess);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(store.ocupados()).toEqual([]);
    });

    it('falha ao ajustar durabilidade não avisa sucesso (J49)', () => {
      mockService.alterarDurabilidade.mockReturnValue(throwError(() => new Error('x')));
      const onSuccess = vi.fn();
      store.alterarDurabilidade(10, 1, { decremento: 1, restaurar: false }, onSuccess);
      expect(onSuccess).not.toHaveBeenCalled();
    });

    describe('(FE-73) durabilidade com a resposta perdida', () => {
      const perder = (duracaoRelida: number, status = 0) => {
        toast.error.mockClear();
        toast.warning.mockClear();
        mockService.listarInventario.mockReturnValueOnce(of(inventarioMock));
        store.carregar(10);
        mockService.alterarDurabilidade.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
        mockService.listarInventario.mockReturnValueOnce(of({
          ...inventarioMock,
          equipados: inventarioMock.equipados.map((i) => ({ ...i, duracaoAtual: duracaoRelida })),
          inventario: inventarioMock.inventario.map((i) => ({ ...i, duracaoAtual: duracaoRelida })),
        }));
        store.alterarDurabilidade(10, store.equipados()[0].id, { decremento: 1, restaurar: false });
      };

      it('a releitura mostra que mudou: diz que mudou, e não "Sem conexão"', () => {
        perder(inventarioMock.equipados[0].duracaoAtual! - 1);

        expect(toast.error).not.toHaveBeenCalled();
        expect(toast.warning).toHaveBeenCalledWith(
          `A resposta não chegou, mas a durabilidade mudou: agora é ${inventarioMock.equipados[0].duracaoAtual! - 1}. Não repita.`);
      });

      it('nada mudou: o aviso de sempre', () => {
        perder(inventarioMock.equipados[0].duracaoAtual!);
        expect(toast.error).toHaveBeenCalledWith('', 'Sem conexão', 4000, 'rodape');

        perder(inventarioMock.equipados[0].duracaoAtual!, 502);
        expect(toast.error).toHaveBeenCalledWith('O servidor não respondeu. Confira antes de repetir.');
      });
    });

    it('a releitura atualiza o item aberto no detalhe', () => {
      store.abrirDetalhe(makeItem({ id: 1, equipado: false }));
      mockService.equipar.mockReturnValue(of(makeItem({ id: 1, equipado: true })));
      mockService.listarInventario.mockReturnValue(of(relido));
      store.equipar(10, 1);
      expect(store.itemDetalhado()?.equipado).toBe(true);
    });

    it('releitura atrasada não passa por cima da mais nova', () => {
      const velha = new Subject<FichaInventarioResponse>();
      mockService.listarInventario.mockReturnValueOnce(velha).mockReturnValueOnce(of(relido));
      mockService.equipar.mockReturnValue(of(makeItem({ id: 1, equipado: true })));
      store.equipar(10, 1);
      store.equipar(10, 3);
      velha.next(inventarioMock);
      expect(store.pesoTotal()).toBe(2);
    });

    it('falha ao adicionar mantém o diálogo aberto', () => {
      mockService.adicionar.mockReturnValue(throwError(() => new Error('x')));
      store.abrirDialogAdicionar();
      store.adicionar(10, { itemConfigId: 3, quantidade: 1, forcarAdicao: false }, vi.fn());
      expect(store.dialogAdicionarAberto()).toBe(true);
      expect(store.salvando()).toBe(false);
    });

    it('resposta atrasada não fecha o diálogo aberto depois', () => {
      const resposta = new Subject<FichaItemResponse>();
      mockService.adicionar.mockReturnValue(resposta);
      store.abrirDialogAdicionar();
      store.adicionar(10, { itemConfigId: 3, quantidade: 1, forcarAdicao: false }, vi.fn());
      store.fecharDialogAdicionar();
      store.abrirDialogAdicionar();
      resposta.next(makeItem({ id: 99 }));
      expect(store.dialogAdicionarAberto()).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// toViewModel unit tests
// ---------------------------------------------------------------------------

describe('toViewModel', () => {
  it('usa cor fallback #9d9d9d quando raridadeCor e null', () => {
    const item = {
      id: 1,
      fichaId: 1,
      itemConfigId: null,
      nome: 'Pedra',
      equipado: false,
      duracaoAtual: null,
      duracaoPadrao: null,
      quantidade: 1,
      peso: 0.1,
      pesoEfetivo: 0.1,
      notas: null,
      adicionadoPor: 'Mestre',
      raridadeId: null,
      raridadeNome: null,
      raridadeCor: null,
      dataCriacao: '2024-01-01T00:00:00',
    };
    const vm = toViewModel(item);
    expect(vm.raridadeCorEfetiva).toBe('#9d9d9d');
  });

  it('marca isCustomizado=true quando itemConfigId e null', () => {
    const item = {
      id: 1,
      fichaId: 1,
      itemConfigId: null,
      nome: 'Item custom',
      equipado: false,
      duracaoAtual: null,
      duracaoPadrao: null,
      quantidade: 1,
      peso: 0.0,
      pesoEfetivo: 0.0,
      notas: null,
      adicionadoPor: 'Mestre',
      raridadeId: null,
      raridadeNome: null,
      raridadeCor: null,
      dataCriacao: '2024-01-01T00:00:00',
    };
    expect(toViewModel(item).isCustomizado).toBe(true);
  });

  it('nao marca estaQuebrado quando duracaoPadrao e null', () => {
    const item = {
      id: 1,
      fichaId: 1,
      itemConfigId: 2,
      nome: 'Anel',
      equipado: false,
      duracaoAtual: null,
      duracaoPadrao: null,
      quantidade: 1,
      peso: 0.0,
      pesoEfetivo: 0.0,
      notas: null,
      adicionadoPor: 'Mestre',
      raridadeId: 1,
      raridadeNome: 'Comum',
      raridadeCor: '#9d9d9d',
      dataCriacao: '2024-01-01T00:00:00',
    };
    expect(toViewModel(item).estaQuebrado).toBe(false);
  });
});
