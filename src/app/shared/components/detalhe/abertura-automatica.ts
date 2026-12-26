import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';

import { TelaCelular } from '../barra-acoes/tela-celular.service';

/** Recados da lista ao detalhe */
@Injectable({ providedIn: 'root' })
export class AberturaDoDetalhe {
  /** O que abriu sozinho não leva o foco */
  semFoco = false;
  /** O aberto foi a lista que abriu: não vira gaveta */
  readonly sozinho = signal(false);
  /** Cada toque num nome, mesmo no já aberto */
  readonly toques = signal(0);
}

interface Lista {
  /** A tela liga o nome ao detalhe */
  temDetalhe: () => boolean;
  /** Carregando ou com erro, nada abre */
  pronta: () => boolean;
  /** Os registros como estão na tela, já filtrados e na ordem */
  registros: () => { id?: number | null }[];
  abertoId: () => number | null;
  /** Vazio em `linhas` fecha o detalhe */
  abrir: (detalhe: { linhas: any[]; indice: number }) => void;
}

/**
 * De 1600 px em diante a lista já abre com o primeiro registro ao lado, e nunca fica sem um enquanto houver
 * o que mostrar. Chamar no construtor.
 */
export function detalheAutomatico(lista: Lista) {
  const tela = inject(TelaCelular);
  const abertura = inject(AberturaDoDetalhe);
  let sozinho = false;
  let ultimo: number | null = null;
  let posicao = 0;
  let mostrados = '';
  let excluido: number | null = null;
  inject(DestroyRef).onDestroy(() => abertura.sozinho.set(false));

  effect(() => {
    if (!lista.temDetalhe()) return;
    const larga = tela.larga();
    const muitoLarga = larga && tela.muitoLarga();
    const pronta = lista.pronta();
    const registros = lista.registros();
    const aberto = lista.abertoId();
    untracked(() => {
      const fechar = () => aberto !== null && lista.abrir({ linhas: [], indice: 0 });
      // A janela encolheu: o que ninguém pediu não vira gaveta
      if (!larga) {
        if (sozinho) fechar();
        sozinho = false;
        // Fechado: daqui em diante a gaveta volta a valer
        if (aberto === null) abertura.sozinho.set(false);
        return;
      }
      if (!muitoLarga || !pronta) return;
      if (!registros.length) {
        fechar();
        return;
      }
      let indice = registros.findIndex((r) => r.id === aberto);
      const agora = registros.map((r) => r.id).join();
      if (indice >= 0 && agora === mostrados) {
        ultimo = aberto;
        posicao = indice;
        return;
      }
      if (indice < 0) {
        // Excluído: o seguinte, que ficou no lugar dele; fora do filtro: o primeiro
        indice = ultimo !== null && ultimo === excluido ? Math.min(posicao, registros.length - 1) : 0;
        sozinho = true;
        abertura.semFoco = true;
        abertura.sozinho.set(true);
      }
      mostrados = agora;
      posicao = indice;
      ultimo = registros[indice].id ?? null;
      // A lista mudou com o mesmo aberto: o "1 de N" e o "próximo" seguem a de agora
      lista.abrir({ linhas: [...registros], indice });
    });
  });

  return {
    /** A pessoa tocou num nome: vale o foco de sempre, e não fecha ao encolher */
    tocou(): void {
      sozinho = false;
      abertura.semFoco = false;
      abertura.sozinho.set(false);
      abertura.toques.update((n) => n + 1);
    },
    /** Com o detalhe ao lado, trocar de página leva o painel ao primeiro da nova */
    mudouDePagina(primeira: number, porPagina: number): void {
      const aberto = lista.abertoId();
      if (!tela.larga() || aberto === null) return;
      const registros = lista.registros();
      const posicao = registros.findIndex((r) => r.id === aberto);
      if (posicao >= primeira && posicao < primeira + porPagina) return;
      // O foco fica na paginação
      abertura.semFoco = true;
      lista.abrir({ linhas: [...registros], indice: primeira });
    },
    excluindo(id: number | null | undefined): void {
      excluido = id ?? null;
    },
  };
}
