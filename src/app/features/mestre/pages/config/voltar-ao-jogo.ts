import { Router } from '@angular/router';
import { lerUltimaTela } from '@core/services/ultima-tela';

/** A última tela do jogo nesta aba ou, sem ela, o Painel. Sem jogo, a lista de jogos. */
export function voltarAoJogo(router: Router, jogoId: number | null): void {
  if (jogoId === null) {
    router.navigate(['/mestre/jogos']);
    return;
  }
  const tela = lerUltimaTela();
  router.navigateByUrl(tela?.jogoId === jogoId ? tela.url : '/mestre/dashboard');
}
