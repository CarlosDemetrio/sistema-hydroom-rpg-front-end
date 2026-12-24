import { CanDeactivateFn } from '@angular/router';

/** Menu, troca de jogo e "voltar" para fora: a criação grava o que falta ou pergunta */
export const sairDaCriacaoGuard: CanDeactivateFn<{
  podeSair(): boolean | Promise<boolean>;
}> = (criacao) => criacao.podeSair();
