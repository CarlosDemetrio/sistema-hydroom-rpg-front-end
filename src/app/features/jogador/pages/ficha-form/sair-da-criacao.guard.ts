import { CanDeactivateFn } from '@angular/router';

/**
 * Menu, troca de jogo e "voltar" para fora: a criação grava o que falta ou pergunta.
 * A ida para o login passa direto: sem sessão, gravar de novo leva outro 401 sem fim.
 */
export const sairDaCriacaoGuard: CanDeactivateFn<{
  podeSair(): boolean | Promise<boolean>;
}> = (criacao, _rota, _atual, destino) => destino.url.startsWith('/login') || criacao.podeSair();
