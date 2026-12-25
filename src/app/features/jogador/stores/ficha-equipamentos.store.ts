import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { computed, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  signalStore,
  withState,
  withComputed,
  withMethods,
  patchState,
} from '@ngrx/signals';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import {
  FichaItemResponse,
  FichaItemViewModel,
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
  AlterarDurabilidadeRequest,
} from '@core/models/ficha-item.model';
import { Carga } from '@core/models/carga.model';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface FichaEquipamentosState {
  equipados: FichaItemResponse[];
  inventario: FichaItemResponse[];
  /** `null` com peso e carga desligados */
  pesoTotal: number | null;
  capacidadeCarga: number | null;
  sobrecarregado: boolean;
  carga: Carga | null;
  loading: boolean;
  erro: string | null;
  itemDetalhado: FichaItemResponse | null;
  drawerDetalheAberto: boolean;
  dialogAdicionarAberto: boolean;
  /** Muda a cada abertura e fechamento: resposta atrasada não mexe no diálogo seguinte */
  abertura: number;
  salvando: boolean;
  /** Itens com um pedido em andamento */
  ocupados: number[];
}

const initialState: FichaEquipamentosState = {
  equipados: [],
  inventario: [],
  pesoTotal: 0,
  capacidadeCarga: 0,
  sobrecarregado: false,
  carga: null,
  loading: false,
  erro: null,
  itemDetalhado: null,
  drawerDetalheAberto: false,
  dialogAdicionarAberto: false,
  abertura: 0,
  salvando: false,
  ocupados: [],
};

// ---------------------------------------------------------------------------
// Utilitario: transforma FichaItemResponse em FichaItemViewModel
// ---------------------------------------------------------------------------

export function toViewModel(item: FichaItemResponse): FichaItemViewModel {
  return {
    ...item,
    raridadeCorEfetiva: item.raridadeCor ?? '#9d9d9d',
    estaQuebrado: item.duracaoPadrao != null && item.duracaoAtual === 0,
    isCustomizado: item.itemConfigId == null,
  };
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const FichaEquipamentosStore = signalStore(
  withState(initialState),

  withComputed((store) => ({
    equipadosViewModel: computed(() => store.equipados().map(toViewModel)),
    inventarioViewModel: computed(() => store.inventario().map(toViewModel)),
    totalItens: computed(
      () => store.equipados().length + store.inventario().length,
    ),
  })),

  withMethods((store, service = inject(FichaItemService)) => {
    // Só a leitura mais nova vale
    let leitura = 0;

    function ler(fichaId: number, silenciosa: boolean): void {
      const esta = ++leitura;
      patchState(store, silenciosa ? {} : { loading: true, erro: null });
      service.listarInventario(fichaId).pipe(emSilencio(silenciosa)).subscribe({
        next: (resp) => {
          if (esta !== leitura) return;
          const aberto = store.itemDetalhado();
          const itemDetalhado = aberto
            ? ([...resp.equipados, ...resp.inventario].find((i) => i.id === aberto.id) ?? null)
            : null;
          patchState(store, {
            equipados: resp.equipados,
            inventario: resp.inventario,
            pesoTotal: resp.pesoTotal === null ? null : Number(resp.pesoTotal),
            capacidadeCarga: resp.capacidadeCarga === null ? null : Number(resp.capacidadeCarga),
            sobrecarregado: resp.sobrecarregado,
            carga: resp.carga ?? null,
            loading: false,
            erro: null,
            itemDetalhado,
            drawerDetalheAberto: store.drawerDetalheAberto() && itemDetalhado !== null,
          });
        },
        error: () => {
          // Na releitura a lista que já está na tela continua valendo
          if (esta !== leitura || (silenciosa && !store.loading())) return;
          patchState(store, { loading: false, erro: 'Não foi possível carregar a mochila.' });
        },
      });
    }

    /** Um pedido por item; depois de gravar, relê peso e capacidade. */
    function gravar<T>(
      fichaId: number,
      itemId: number,
      pedido: () => Observable<T>,
      aplicar: (resposta: T) => void,
      onSuccess?: () => void,
    ): void {
      if (store.ocupados().includes(itemId)) return;
      patchState(store, { ocupados: [...store.ocupados(), itemId] });
      const liberar = () =>
        patchState(store, { ocupados: store.ocupados().filter((id) => id !== itemId) });
      pedido().subscribe({
        next: (resposta) => {
          liberar();
          aplicar(resposta);
          onSuccess?.();
          ler(fichaId, true);
        },
        // O aviso do erro é do interceptor. Relê: o Mestre pode ter removido o item
        error: () => {
          liberar();
          ler(fichaId, true);
        },
      });
    }

    const semItem = (lista: FichaItemResponse[], itemId: number) =>
      lista.filter((i) => i.id !== itemId);

    /** Item novo do catálogo ou próprio: o diálogo só fecha quando a gravação dá certo. */
    function incluir(
      fichaId: number,
      pedido: () => Observable<FichaItemResponse>,
      onSuccess: () => void,
    ): void {
      if (store.salvando()) return;
      const abertura = store.abertura();
      patchState(store, { salvando: true });
      pedido().subscribe({
        next: (novoItem) => {
          patchState(store, {
            inventario: [...store.inventario(), novoItem],
            ...(store.abertura() === abertura
              ? { dialogAdicionarAberto: false, salvando: false }
              : {}),
          });
          onSuccess();
          ler(fichaId, true);
        },
        error: () => {
          if (store.abertura() === abertura) patchState(store, { salvando: false });
        },
      });
    }

    return {
      carregar(fichaId: number): void {
        ler(fichaId, false);
      },

      /** Outra pessoa mexeu: relê sem mostrar carregamento. */
      reler(fichaId: number): void {
        ler(fichaId, true);
      },

      equipar(fichaId: number, itemId: number, onSuccess?: () => void): void {
        gravar(
          fichaId,
          itemId,
          () => service.equipar(fichaId, itemId),
          (item) =>
            patchState(store, {
              inventario: semItem(store.inventario(), itemId),
              equipados: [...semItem(store.equipados(), itemId), item],
            }),
          onSuccess,
        );
      },

      desequipar(fichaId: number, itemId: number, onSuccess?: () => void): void {
        gravar(
          fichaId,
          itemId,
          () => service.desequipar(fichaId, itemId),
          (item) =>
            patchState(store, {
              equipados: semItem(store.equipados(), itemId),
              inventario: [...semItem(store.inventario(), itemId), item],
            }),
          onSuccess,
        );
      },

      remover(fichaId: number, itemId: number, onSuccess?: () => void): void {
        gravar(
          fichaId,
          itemId,
          () => service.remover(fichaId, itemId),
          () => {
            const eraOAberto = store.itemDetalhado()?.id === itemId;
            patchState(store, {
              equipados: semItem(store.equipados(), itemId),
              inventario: semItem(store.inventario(), itemId),
              ...(eraOAberto ? { drawerDetalheAberto: false, itemDetalhado: null } : {}),
            });
          },
          onSuccess,
        );
      },

      alterarDurabilidade(
        fichaId: number,
        itemId: number,
        request: AlterarDurabilidadeRequest,
        onSuccess?: () => void,
      ): void {
        gravar(
          fichaId,
          itemId,
          () => service.alterarDurabilidade(fichaId, itemId, request),
          (item) => {
            const trocar = (i: FichaItemResponse) => (i.id === itemId ? item : i);
            patchState(store, {
              equipados: store.equipados().map(trocar),
              inventario: store.inventario().map(trocar),
              itemDetalhado:
                store.itemDetalhado()?.id === itemId ? item : store.itemDetalhado(),
            });
          },
          onSuccess,
        );
      },

      adicionar(fichaId: number, request: AdicionarFichaItemRequest, onSuccess: () => void): void {
        incluir(fichaId, () => service.adicionar(fichaId, request), onSuccess);
      },

      adicionarCustomizado(
        fichaId: number,
        request: AdicionarFichaItemCustomizadoRequest,
        onSuccess: () => void,
      ): void {
        incluir(fichaId, () => service.adicionarCustomizado(fichaId, request), onSuccess);
      },

      abrirDetalhe(item: FichaItemResponse): void {
        patchState(store, { itemDetalhado: item, drawerDetalheAberto: true });
      },

      fecharDetalhe(): void {
        patchState(store, { drawerDetalheAberto: false, itemDetalhado: null });
      },

      abrirDialogAdicionar(): void {
        patchState(store, {
          dialogAdicionarAberto: true,
          salvando: false,
          abertura: store.abertura() + 1,
        });
      },

      fecharDialogAdicionar(): void {
        patchState(store, {
          dialogAdicionarAberto: false,
          salvando: false,
          abertura: store.abertura() + 1,
        });
      },
    };
  }),
);
