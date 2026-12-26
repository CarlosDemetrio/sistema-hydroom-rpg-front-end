import { Injectable, effect, inject, untracked } from '@angular/core';

import { TelaCelular } from '../barra-acoes/tela-celular.service';

/** Recado da lista ao detalhe: o que abriu sozinho não leva o foco */
@Injectable({ providedIn: 'root' })
export class AberturaDoDetalhe {
  semFoco = false;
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
    },
    excluindo(id: number | null | undefined): void {
      excluido = id ?? null;
    },
  };
}
