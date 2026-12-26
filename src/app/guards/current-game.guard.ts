import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRouteSnapshot, CanActivateFn, GuardResult, Router } from '@angular/router';
import { catchError, map, of, raceWith, switchMap, timer } from 'rxjs';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { roleGuard } from './role.guard';

/** Com o jogo já carregado, quanto a navegação espera pela releitura antes de seguir com ele. */
const ESPERA_MS = 1000;

/** A tela que vai abrir: é nela que ficam o :id e as opções da rota. */
function tela(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? tela(route.firstChild) : route;
}

/**
 * Único lugar que resolve usuário e jogo atual, e só então confere o papel (roleGuard).
 * Fica no grupo de rotas (`mestre`, `jogador`, `mestre/config`) e vale para todas as filhas.
 *
 * Sem jogo atual, leva à lista de jogos do papel, a não ser que a tela tenha `data.semJogo`.
 */
export const currentGameGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const contextService = inject(ContextService);
  const currentGameService = inject(CurrentGameService);
  const jogoBusinessService = inject(JogoBusinessService);
  const router = inject(Router);
  const injector = inject(EnvironmentInjector);
  const { data, params } = tela(route);
  /** A home acabou de ler os jogos e só está encaminhando: vale a leitura dela. */
  const vindoDaHome = router.currentNavigation?.()?.extras.info === 'mesmos-jogos';
  /** Jogo do endereço, nas telas com `data.jogoDoEndereco`; `null` nas outras. */
  const jogoDoEndereco = data['jogoDoEndereco'] ? Number(params['id']) : null;
  /** A ficha diz o jogo e o papel: a tela acerta o seletor depois de lê-la. */
  const jogoDaFicha = !!data['jogoDaFicha'];
  const dispensaJogo = jogoDoEndereco !== null || jogoDaFicha || data['semJogo'];

  const listaDeJogos = () =>
    router.createUrlTree([contextService.ehJogadorAtivo() ? '/jogador/jogos' : '/mestre/jogos']);

  const conferirPapel = () => {
    // Vale o papel no jogo do endereço, que passa a ser o atual. Jogo inativo só abre.
    const opcao = contextService.contextOptions().find(o => o.jogoId === jogoDoEndereco && o.type === 'MESTRE');
    if (opcao) {
      if (currentGameService.availableGames().some(j => j.id === jogoDoEndereco)) contextService.selecionar(opcao);
      return true;
    }
    if (jogoDoEndereco !== null && authService.currentUser()?.tipoUsuario !== 'ADMIN') {
      return router.createUrlTree(['/unauthorized']);
    }
    if (jogoDaFicha) {
      const opcoes = contextService.contextOptions();
      const papeis = data['roles'] as string[];
      if (opcoes.some(o => papeis.includes(o.type))) return true;
      // Sem nenhum jogo aprovado não há ficha para abrir (o ADMIN tem a opção dele, sem jogo)
      if (!opcoes.length) return listaDeJogos();
      // Link no papel errado: a mesma ficha na área do papel que a pessoa tem
      const outra = papeis.includes('MESTRE') ? 'jogador' : 'mestre';
      if (authService.currentUser()?.tipoUsuario !== 'ADMIN' && opcoes.some(o => o.type === outra.toUpperCase())) {
        return router.parseUrl(state.url.replace(/^\/(mestre|jogador)\//, `/${outra}/`));
      }
    }
    return runInInjectionContext(injector, () => roleGuard(route, state)) as GuardResult;
  };

  const decidir = () => currentGameService.hasCurrentGame() || dispensaJogo ? conferirPapel() : listaDeJogos();

  // Quem acabou de ser aprovado escolhe um jogo que ainda não consta entre os aprovados
  // da sessão: recarrega o usuário antes de concluir que o jogo não vale.
  const desejado = jogoDoEndereco ?? currentGameService.currentGameId();
  const participacoes = authService.currentUser()?.jogos ?? [];
  const aprovado = participacoes.some(j => j.jogoId === desejado && j.statusParticipacao === 'APROVADO');
  // Na ficha sem jogo nenhum aprovado, a aprovação pode ter acabado de sair
  const semAprovacao = jogoDaFicha && !participacoes.some(j => j.statusParticipacao === 'APROVADO');
  const usuarioEmDia = !semAprovacao && (desejado === null || aprovado)
    ? of(null)
    : authService.getUserInfo().pipe(catchError(() => of(null)));

  const jaCarregado = desejado !== null && currentGameService.availableGames().some(j => j.id === desejado);

  return usuarioEmDia.pipe(
    switchMap(() => {
      const leitura = jogoBusinessService.loadJogos(
        vindoDaHome ? { reaproveitar: true, daAnterior: true } : undefined,
      );
      // A tela lê os dados dela depois daqui: sem resposta, os dois prazos se somavam.
      // A releitura continua e atualiza os jogos quando chegar.
      return jaCarregado ? leitura.pipe(raceWith(timer(ESPERA_MS))) : leitura;
    }),
    map(() => {
      currentGameService.reconcileSelection();
      if (desejado !== null && jogoDoEndereco === null
        && !currentGameService.availableGames().some(j => j.id === desejado)) {
        currentGameService.jogoPerdido.set(desejado);
      }
      return decidir();
    }),
    // O aviso do erro já saiu pelo interceptor, que também leva ao login no 401.
    // Com o jogo atual já carregado, uma falha de rede não tira a pessoa do caminho.
    catchError((erro: HttpErrorResponse) => of(erro.status === 401 ? false : decidir()))
  );
};
