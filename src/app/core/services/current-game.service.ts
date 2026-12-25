import { Injectable, inject, signal, computed, effect, untracked } from '@angular/core';
import { JogosStore } from '@core/stores/jogos.store';
import { AuthService } from '@services/auth.service';
import { esquecerUltimaTela } from './ultima-tela';
import { CONTA_TROCADA } from './dono-da-aba';

const CHAVE_JOGO = 'currentGameId';
const CHAVE_MODO_ADMIN = 'modoAdmin';

/**
 * Current Game Service
 *
 * Única fonte do "jogo atual" do sistema.
 *
 * - O jogo escolhido é da aba (sessionStorage): outra aba trocar não muda esta, nem ao recarregar.
 *   O localStorage guarda a última escolha, só como ponto de partida de uma aba nova.
 * - O papel e o contexto do cabeçalho são derivados daqui pelo ContextService:
 *   trocar o jogo em qualquer lugar troca também o contexto.
 * - Só entram os jogos em que a participação do usuário está APROVADA.
 * - Com um único jogo aprovado, ele é o atual sem precisar escolher.
 * - Ao sair de propósito, a escolha é apagada; sessão expirada a mantém.
 */
@Injectable({
  providedIn: 'root'
})
export class CurrentGameService {
  private jogosStore = inject(JogosStore);
  private auth = inject(AuthService);
  private readonly contaTrocada = inject(CONTA_TROCADA);

  /** Jogo escolhido, antes de conferir se ainda é válido. */
  private _currentGameId = signal<number | null>(this.loadFromStorage());

  /** ADMIN operando fora de qualquer jogo. `null`: ainda não escolheu nesta sessão. */
  private _modoAdmin = signal<boolean | null>(this.loadModoAdmin());

  /** Ids dos jogos com participação aprovada; `null` enquanto o usuário não foi carregado. */
  private jogosAprovados = computed<Set<number> | null>(() => {
    const participacoes = this.auth.currentUser()?.jogos;
    if (!participacoes) return null;
    return new Set(
      participacoes.filter(p => p.statusParticipacao === 'APROVADO').map(p => p.jogoId)
    );
  });

  // Jogos disponíveis para seleção (ativos e com participação aprovada)
  availableGames = computed(() => {
    const aprovados = this.jogosAprovados();
    return this.jogosStore.jogos().filter(j => j.ativo && (!aprovados || aprovados.has(j.id)));
  });

  // ID do jogo atual (read-only)
  currentGameId = computed(() => {
    const escolhido = this._currentGameId();
    if (escolhido !== null) return escolhido;
    const aprovados = this.jogosAprovados();
    return aprovados?.size === 1 ? [...aprovados][0] : null;
  });

  // Jogo atual completo (computed)
  currentGame = computed(() => {
    const id = this.currentGameId();
    if (!id) return null;
    return this.availableGames().find(j => j.id === id) || null;
  });

  // Verifica se há jogo selecionado
  hasCurrentGame = computed(() => this.currentGame() !== null);

  modoAdmin = this._modoAdmin.asReadonly();

  /** Jogo que estava escolhido e deixou de valer: a tela Jogos explica por quê */
  readonly jogoPerdido = signal<number | null>(null);

  constructor() {
    // Mantém a seleção alinhada com a lista de jogos disponíveis.
    // Se houver apenas um jogo ativo, seleciona automaticamente.
    // Se houver vários e a seleção for inválida, limpa para o usuário escolher explicitamente.
    // Só a lista dispara a conferência: quem acabou de ser aprovado escolhe o jogo antes de
    // a lista ser recarregada pelo currentGameGuard.
    effect(() => {
      if (this.availableGames().length > 0) {
        untracked(() => this.syncSelection(false));
      }
    });

    // Guarda na aba o jogo que ela mostra
    effect(() => {
      const id = this._currentGameId();
      if (id !== null) {
        sessionStorage.setItem(CHAVE_JOGO, id.toString());
      } else {
        sessionStorage.removeItem(CHAVE_JOGO);
      }
    });

    // A aba passou para outra conta: o que veio da anterior na memória não vale
    effect(() => {
      if (this.contaTrocada() > 0) {
        untracked(() => {
          this._currentGameId.set(this.loadFromStorage());
          this.setModoAdmin(null);
        });
      }
    });

    // Quem entrar depois no mesmo navegador não herda o jogo de quem saiu.
    // Sessão expirada não passa por aqui: depois do login a pessoa segue no mesmo jogo.
    effect(() => {
      if (this.auth.saiu()) {
        untracked(() => {
          this.clearGame();
          this.setModoAdmin(null);
          esquecerUltimaTela();
        });
      }
    });
  }

  // ============================================
  // ACTIONS
  // ============================================

  /**
   * Seleciona um jogo como atual. Sai do modo administrador.
   */
  selectGame(gameId: number) {
    this._currentGameId.set(gameId);
    localStorage.setItem(CHAVE_JOGO, gameId.toString());
    this.setModoAdmin(false);
  }

  /**
   * Limpa seleção de jogo
   */
  clearGame() {
    this._currentGameId.set(null);
    sessionStorage.removeItem(CHAVE_JOGO);
    localStorage.removeItem(CHAVE_JOGO);
  }

  /** Passa a operar como administrador, fora de qualquer jogo. */
  entrarModoAdmin() {
    this.setModoAdmin(true);
  }

  /**
   * Revalida a seleção atual contra os jogos disponíveis já carregados.
   * Útil após um refresh explícito da lista de jogos (guards/header).
   */
  reconcileSelection() {
    this.syncSelection(true);
  }

  // ============================================
  // PERSISTENCE
  // ============================================

  private loadFromStorage(): number | null {
    const stored = sessionStorage.getItem(CHAVE_JOGO) ?? localStorage.getItem(CHAVE_JOGO);
    return stored ? parseInt(stored, 10) : null;
  }

  private loadModoAdmin(): boolean | null {
    const stored = sessionStorage.getItem(CHAVE_MODO_ADMIN);
    return stored === null ? null : stored === 'true';
  }

  private setModoAdmin(valor: boolean | null) {
    this._modoAdmin.set(valor);
    if (valor === null) {
      sessionStorage.removeItem(CHAVE_MODO_ADMIN);
    } else {
      sessionStorage.setItem(CHAVE_MODO_ADMIN, String(valor));
    }
  }

  private syncSelection(clearWhenNoGames: boolean) {
    const games = this.availableGames();
    const selectedId = this._currentGameId();

    if (games.length === 0) {
      if (clearWhenNoGames && selectedId !== null) {
        this.clearGame();
      }
      return;
    }

    if (selectedId !== null && games.some(game => game.id === selectedId)) {
      return;
    }

    if (games.length === 1) {
      this._currentGameId.set(games[0].id);
      localStorage.setItem(CHAVE_JOGO, games[0].id.toString());
      return;
    }

    if (selectedId !== null) {
      this.clearGame();
    }
  }
}
