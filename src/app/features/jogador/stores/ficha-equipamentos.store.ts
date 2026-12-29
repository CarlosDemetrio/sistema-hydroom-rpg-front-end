import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { Injector, computed, inject } from '@angular/core';
import { Observable, map, timeout } from 'rxjs';
import {
  signalStore,
  withState,
  withComputed,
  withMethods,
  patchState,
} from '@ngrx/signals';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import {
  FichaInventarioResponse,
  FichaItemResponse,
  FichaItemViewModel,
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
  AlterarDurabilidadeRequest,
  Compra,
} from '@core/models/ficha-item.model';
import { Carga } from '@core/models/carga.model';
import { AcaoSessao } from '@core/models/ficha.model';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from '@services/toast.service';
import { servidorFora } from '../../../interceptors/servidor-fora';
import { novoId } from '../pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';

/** O último usar ou repor: o que aconteceu, para desfazer ou mandar de novo */
export interface UsoItem {
  itemId: number;
  nome: string;
  /** A ação enviada; "Tentar de novo" manda a mesma, com o mesmo id */
  acao: AcaoSessao;
  situacao: 'feito' | 'recusado' | 'falhou';
  texto: string;
  /** Quantidade que o aviso diz; mudando por fora, ele fica velho */
  restam?: number;
  /** Só no gasto feito: é por ele que se desfaz */
  movimentoId?: number;
}

/** A mesma intenção: usar ou repor a mesma quantia do mesmo item */
const intencao = (itemId: number, valor: number) => `${itemId}:${valor}`;

function textoDoUso(acao: AcaoSessao, nome: string, delta: number, restam: number): string {
  const sobrou = `${restam === 1 ? 'Resta' : 'Restam'} ${restam}.`;
  if (acao.tipo === 'DESFAZER') return `Desfeito. ${sobrou}`;
  const fim = delta < 0 && restam === 0 ? 'Acabou e saiu da mochila.' : sobrou;
  return `${delta < 0 ? 'Usou' : 'Repôs'} ${Math.abs(delta)} ${nome}. ${fim}`;
}

/** O que volta do gasto ou da ação da sessão */
interface Resultado {
  motivo?: string;
  delta: number;
  restam: number;
  movimentoId?: number;
}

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
  uso: UsoItem | null;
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
  uso: null,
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

/** A frase do servidor para um `compraId` que já entrou */
const COMPRA_REPETIDA = 'Esta compra já foi registrada.';

export const FichaEquipamentosStore = signalStore(
  withState(initialState),

  withComputed((store) => ({
    equipadosViewModel: computed(() => store.equipados().map(toViewModel)),
    inventarioViewModel: computed(() => store.inventario().map(toViewModel)),
    totalItens: computed(
      () => store.equipados().length + store.inventario().length,
    ),
  })),

  withMethods((store, service = inject(FichaItemService), injector = inject(Injector)) => {
    // Só a leitura mais nova vale
    let leitura = 0;
    // Enviados sem resposta: o servidor pode ter gravado, então repetir usa o mesmo id
    const semResposta = new Map<string, AcaoSessao>();

    function ler(
      fichaId: number,
      silenciosa: boolean,
      aoLer?: (resp: FichaInventarioResponse | null) => void,
    ): void {
      const esta = ++leitura;
      patchState(store, silenciosa ? {} : { loading: true, erro: null });
      service.listarInventario(fichaId).pipe(emSilencio(silenciosa)).subscribe({
        next: (resp) => {
          aoLer?.(resp);
          if (esta !== leitura) return;
          const aberto = store.itemDetalhado();
          const itemDetalhado = aberto
            ? ([...resp.equipados, ...resp.inventario].find((i) => i.id === aberto.id) ?? null)
            : null;
          const uso = store.uso();
          // Linha que saiu da mochila tem zero
          const agora = uso && ([...resp.equipados, ...resp.inventario].find((i) => i.id === uso.itemId)?.quantidade ?? 0);
          patchState(store, {
            ...(uso?.situacao === 'feito' && agora !== uso.restam ? { uso: null } : {}),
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
          aoLer?.(null);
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
      aoFalhar?: (erro: unknown) => void,
    ): void {
      if (store.ocupados().includes(itemId)) return;
      patchState(store, { ocupados: [...store.ocupados(), itemId], uso: null });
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
        error: (erro: unknown) => {
          liberar();
          if (aoFalhar) aoFalhar(erro);
          else ler(fichaId, true);
        },
      });
    }

    /**
     * Desgaste sem resposta pode ter sido gravado: o aviso só sai depois de reler, para não
     * dizer "Sem conexão" com o valor novo na tela e a pessoa gastar de novo.
     */
    function conferirDesgaste(fichaId: number, itemId: number, antes: number | null | undefined, erro: unknown): void {
      const status = erro instanceof HttpErrorResponse ? erro.status : -1;
      // Os outros erros o interceptor já avisou
      if (status !== 0 && !servidorFora(status)) return ler(fichaId, true);
      ler(fichaId, true, (resp) => {
        const agora = resp && [...resp.equipados, ...resp.inventario].find((i) => i.id === itemId)?.duracaoAtual;
        const toast = injector.get(ToastService);
        if (agora != null && agora !== antes) {
          toast.warning(`A resposta não chegou, mas a durabilidade mudou: agora é ${agora}. Não repita.`);
        } else if (status === 0) {
          toast.error('', 'Sem conexão', 4000, 'rodape');
        } else {
          toast.error('O servidor não respondeu. Confira antes de repetir.');
        }
      });
    }

    function enviarUso(
      fichaId: number,
      itemId: number,
      nome: string,
      acao: AcaoSessao,
      onSuccess: () => void,
    ): void {
      if (store.ocupados().includes(itemId)) return;
      patchState(store, { ocupados: [...store.ocupados(), itemId], uso: null });
      const antes = [...store.equipados(), ...store.inventario()].find((i) => i.id === itemId)?.quantidade ?? 0;
      const terminar = (situacao: UsoItem['situacao'], texto: string, restam?: number, movimentoId?: number) =>
        patchState(store, {
          ocupados: store.ocupados().filter((id) => id !== itemId),
          uso: { itemId, nome, acao, situacao, texto, restam, movimentoId },
        });
      // Usar é gasto (a linha sai ao zerar); repor e desfazer a reposição seguem na ação da sessão
      const gasta = acao.tipo === 'ITEM' && acao.valor! < 0;
      const pedido: Observable<Resultado> = gasta
        ? service.gastar(fichaId, itemId, -acao.valor!, acao.id).pipe(
          map((g) => ({ delta: acao.valor!, restam: g.restante, movimentoId: g.movimentoId })))
        : service.agir(fichaId, acao).pipe(map((resposta) => {
          const resultado = resposta.resultados[0];
          const delta = resultado?.item ?? 0;
          const restam = resposta.estado.itens?.find((i) => i.id === itemId)?.quantidade ?? antes + delta;
          return { motivo: resultado?.motivo ?? undefined, delta, restam };
        }));
      const chave = acao.tipo === 'ITEM' ? intencao(itemId, acao.valor!) : null;
      // Pendurado vira "sem resposta": libera o botão e guarda o id
      pedido.pipe(timeout(15_000)).subscribe({
        next: ({ motivo, delta, restam, movimentoId }) => {
          // Qualquer resposta do item encerra o que ficou pendente: o próximo toque é outro
          for (const k of semResposta.keys()) if (k.startsWith(`${itemId}:`)) semResposta.delete(k);
          if (motivo) {
            terminar('recusado', motivo);
          } else {
            const saiu = gasta && restam === 0;
            const trocar = (i: FichaItemResponse) => (i.id === itemId ? { ...i, quantidade: restam } : i);
            const aplicar = (lista: FichaItemResponse[]) => saiu ? semItem(lista, itemId) : lista.map(trocar);
            patchState(store, {
              equipados: aplicar(store.equipados()),
              inventario: aplicar(store.inventario()),
              ...(saiu && store.itemDetalhado()?.id === itemId
                ? { drawerDetalheAberto: false, itemDetalhado: null } : {}),
            });
            terminar('feito', textoDoUso(acao, nome, delta, restam), restam, movimentoId);
            onSuccess();
          }
          ler(fichaId, true);
        },
        error: (erro: unknown) => {
          const recusa = erro instanceof HttpErrorResponse && erro.status >= 400 && erro.status < 500
            ? (erro.error?.message as string | undefined) : undefined;
          // O gasto recusado não volta a ser tentado
          if (gasta && recusa) {
            terminar('recusado', recusa);
          } else {
            if (chave) semResposta.set(chave, acao);
            terminar('falhou', recusa ?? `Não foi possível confirmar (${nome}). Confira a conexão.`);
          }
          ler(fichaId, true);
        },
      });
    }

    function desfazerGasto(fichaId: number, uso: UsoItem, movimentoId: number, onSuccess: () => void): void {
      const { itemId, nome } = uso;
      if (store.ocupados().includes(itemId)) return;
      patchState(store, { ocupados: [...store.ocupados(), itemId], uso: null });
      const liberar = () => store.ocupados().filter((id) => id !== itemId);
      service.desfazerGasto(fichaId, movimentoId).pipe(timeout(15_000)).subscribe({
        next: ({ restante }) => {
          const acao: AcaoSessao = { id: novoId(), tipo: 'DESFAZER', alvo: uso.acao.id };
          patchState(store, {
            ocupados: liberar(),
            uso: { itemId, nome, acao, situacao: 'feito', restam: restante,
              texto: textoDoUso(acao, nome, 0, restante) },
          });
          onSuccess();
          ler(fichaId, true);
        },
        error: (erro: unknown) => {
          const recusa = erro instanceof HttpErrorResponse && erro.status >= 400 && erro.status < 500
            ? (erro.error?.message as string | undefined) : undefined;
          // Volta o aviso com o "Desfazer": o servidor recusa o segundo desfazer
          patchState(store, {
            ocupados: liberar(),
            uso: recusa ? { ...uso, situacao: 'recusado', texto: recusa } : uso,
          });
          if (!recusa) injector.get(ToastService).warning('Não foi possível desfazer. Confira a conexão.');
          ler(fichaId, true);
        },
      });
    }

    const semItem = (lista: FichaItemResponse[], itemId: number) =>
      lista.filter((i) => i.id !== itemId);

    /** Item novo do catálogo, próprio ou kit: o diálogo só fecha quando a gravação dá certo. */
    function incluir(
      fichaId: number,
      /** O item novo; o kit devolve vários, alguns somados, e a releitura é que mostra */
      pedido: () => Observable<FichaItemResponse | FichaItemResponse[]>,
      onSuccess: () => void,
      /** A compra sai sem o aviso do interceptor: quem fala é daqui */
      compra = false,
      aoFalhar?: () => void,
    ): void {
      if (store.salvando()) return;
      const abertura = store.abertura();
      patchState(store, { salvando: true });
      // Lido antes de enviar: sem conexão agora, o pedido não sai do aparelho
      const semConexao = navigator.onLine === false;
      const feito = (novoItem?: FichaItemResponse | FichaItemResponse[]) => {
        patchState(store, {
          salvando: false,
          ...(!novoItem || Array.isArray(novoItem) ? {} : { inventario: [...store.inventario(), novoItem] }),
          ...(store.abertura() === abertura ? { dialogAdicionarAberto: false } : {}),
        });
        onSuccess();
        ler(fichaId, true);
      };
      pedido().subscribe({
        next: feito,
        error: (erro: unknown) => {
          const status = (erro as { status?: number }).status ?? -1;
          const liberar = () => {
            patchState(store, { salvando: false });
            aoFalhar?.();
          };
          // Repetição de uma compra que já entrou; o outro 409 é choque de gravação, e nada foi comprado
          if (compra && status === 409 && (erro as HttpErrorResponse).error?.message === COMPRA_REPETIDA) return feito();
          // Os outros erros o interceptor já avisou, e nada foi gravado
          if (status !== 0 && !servidorFora(status)) {
            // O da sessão vencida (401) ele avisa mesmo na compra
            if (compra && status !== 401) {
              const frase = (erro as HttpErrorResponse).error?.message as string | undefined;
              injector.get(ToastService).error(frase ?? 'O servidor não aceitou.');
            }
            return liberar();
          }
          if (semConexao && status === 0) {
            liberar();
            injector.get(ToastService).warning('Sem conexão. Nada foi adicionado.');
            return;
          }
          // Pode ter sido gravado: relê antes de liberar, para ninguém repetir sem ver
          ler(fichaId, true, () => {
            liberar();
            injector.get(ToastService).warning('A resposta não chegou. Confira a mochila antes de repetir.');
          });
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
        const antes = [...store.equipados(), ...store.inventario()].find((x) => x.id === itemId)?.duracaoAtual;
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
          (erro) => conferirDesgaste(fichaId, itemId, antes, erro),
        );
      },

      adicionar(fichaId: number, request: AdicionarFichaItemRequest, onSuccess: () => void, aoFalhar?: () => void): void {
        incluir(fichaId, () => service.adicionar(fichaId, request), onSuccess, !!request.compraId, aoFalhar);
      },

      adicionarKit(fichaId: number, kitId: number, onSuccess: () => void, compra?: Compra, aoFalhar?: () => void): void {
        incluir(fichaId, () => service.adicionarKit(fichaId, kitId, compra), onSuccess, !!compra, aoFalhar);
      },

      adicionarCustomizado(
        fichaId: number,
        request: AdicionarFichaItemCustomizadoRequest,
        onSuccess: () => void,
      ): void {
        incluir(fichaId, () => service.adicionarCustomizado(fichaId, request), onSuccess);
      },

      /** `valor` negativo usa, positivo repõe. Id novo por toque, salvo o que ficou sem resposta. */
      usar(fichaId: number, itemId: number, valor: number, onSuccess: () => void): void {
        const item = [...store.equipados(), ...store.inventario()].find((i) => i.id === itemId);
        const pendente = semResposta.get(intencao(itemId, valor));
        if (!item || !valor || (!pendente && valor < 0 && item.quantidade <= 0)) return;
        enviarUso(fichaId, itemId, item.nome, pendente ?? { id: novoId(), tipo: 'ITEM', itemId, valor }, onSuccess);
      },

      repetirUso(fichaId: number, onSuccess: () => void): void {
        const uso = store.uso();
        if (uso) enviarUso(fichaId, uso.itemId, uso.nome, uso.acao, onSuccess);
      },

      desfazerUso(fichaId: number, onSuccess: () => void): void {
        const uso = store.uso();
        if (!uso) return;
        if (uso.movimentoId) return desfazerGasto(fichaId, uso, uso.movimentoId, onSuccess);
        const desfazer: AcaoSessao = { id: novoId(), tipo: 'DESFAZER', alvo: uso.acao.id };
        enviarUso(fichaId, uso.itemId, uso.nome, desfazer, onSuccess);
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
          abertura: store.abertura() + 1,
        });
      },

      /** A janela segue aberta, noutra tela: o envio no ar já não pode fechá-la */
      deixarEnvio(): void {
        patchState(store, { abertura: store.abertura() + 1 });
      },

      fecharDialogAdicionar(): void {
        patchState(store, {
          dialogAdicionarAberto: false,
          abertura: store.abertura() + 1,
        });
      },
    };
  }),
);
