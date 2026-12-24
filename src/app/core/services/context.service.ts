import { Injectable, inject, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '@services/auth.service';
import { CurrentGameService } from './current-game.service';
import { JogoContextoApiService } from './api/jogo-contexto-api.service';

export type ContextType = 'ADMIN' | 'MESTRE' | 'JOGADOR';

export interface ContextState {
  type: ContextType;
  jogoId?: number;
  jogoNome?: string;
  isViewingAsJogador?: boolean;
}

export interface ContextOption {
  /** 'admin' | `${jogoId}-MESTRE` | `${jogoId}-JOGADOR` */
  key: string;
  type: ContextType;
  jogoId?: number;
  label: string;
  tagLabel: string;
  tagSeverity: 'danger' | 'warn' | 'info';
  tagIcon: string;
}

@Injectable({ providedIn: 'root' })
export class ContextService {
  private auth = inject(AuthService);
  private router = inject(Router);
  private currentGameService = inject(CurrentGameService);
  private jogoContextoApi = inject(JogoContextoApiService);

  private _forceAdminContext = signal(false);
  private _contextKey = signal<string | null>(
    sessionStorage.getItem('contextKey')
  );

  /** Lista de todos os contextos disponíveis para o usuário atual. */
  contextOptions = computed<ContextOption[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];

    const options: ContextOption[] = [];

    // ADMIN sempre tem a opção de contexto ADMIN
    if (user.tipoUsuario === 'ADMIN') {
      options.push({
        key: 'admin',
        type: 'ADMIN',
        label: 'Administrador',
        tagLabel: 'ADMIN',
        tagSeverity: 'danger',
        tagIcon: 'pi pi-shield'
      });
    }

    // Jogos em que o usuário participa (via campo jogos do /usuarios/me)
    const jogos = user.jogos ?? [];
    for (const jogo of jogos) {
      const roles = jogo.roles?.length ? jogo.roles : [];
      for (const role of roles) {
        options.push({
          key: `${jogo.jogoId}-${role}`,
          type: role as ContextType,
          jogoId: jogo.jogoId,
          label: jogo.jogoNome,
          tagLabel: role === 'MESTRE' ? 'Mestre' : 'Jogador',
          tagSeverity: role === 'MESTRE' ? 'warn' : 'info',
          tagIcon: role === 'MESTRE' ? 'pi pi-crown' : 'pi pi-user'
        });
      }
    }

    return options;
  });

  /** Contexto atualmente ativo. Fallback para o primeiro da lista. */
  activeContext = computed<ContextOption | null>(() => {
    const key = this._contextKey();
    const opts = this.contextOptions();
    if (!opts.length) return null;
    return opts.find(o => o.key === key) ?? opts[0];
  });

  /** Role do contexto ativo. */
  activeRole = computed<ContextType | null>(() =>
    this.activeContext()?.type ?? null
  );

  /** Verdadeiro quando o contexto ativo é ADMIN. */
  isAdminMode = computed(() => this.activeContext()?.type === 'ADMIN');

  /**
   * Verdadeiro quando o usuário (ADMIN ou Mestre no mesmo jogo)
   * está visualizando como Jogador.
   */
  isSimulatingJogador = computed(() => {
    const ctx = this.activeContext();
    if (!ctx || ctx.type !== 'JOGADOR') return false;
    const user = this.auth.currentUser();
    return (
      user?.tipoUsuario === 'ADMIN' ||
      this.contextOptions().some(
        o => o.jogoId === ctx.jogoId && o.type === 'MESTRE'
      )
    );
  });

  /** Verdadeiro quando o usuário tem mais de um contexto disponível. */
  hasMultipleContexts = computed(() => this.contextOptions().length > 1);

  /**
   * Verdadeiro quando o usuário é ADMIN mas está operando
   * em um contexto alternativo (Mestre ou Jogador).
   */
  isAdminInAlternateContext = computed(() =>
    this.auth.currentUser()?.tipoUsuario === 'ADMIN' && !this.isAdminMode()
  );

  /**
   * Troca o contexto ativo e navega para a rota correspondente.
   * Persiste a chave no sessionStorage.
   *
   * Caso especial: se o key termina em '-JOGADOR' e a opção não existe ainda
   * (Mestre ainda não tem JP de Jogador criado), chama entrarComoJogador()
   * primeiro e recarrega as opções antes de trocar.
   */
  switchContext(key: string): void {
    const opt = this.contextOptions().find(o => o.key === key);

    if (!opt && key.endsWith('-JOGADOR')) {
      const jogoId = parseInt(key.split('-')[0], 10);
      if (!isNaN(jogoId)) {
        this._entrarComoJogador(jogoId, key);
        return;
      }
    }

    if (!opt) return;

    this._contextKey.set(key);
    sessionStorage.setItem('contextKey', key);

    if (opt.jogoId) {
      this.currentGameService.selectGame(opt.jogoId);
    }

    if (opt.type === 'ADMIN') {
      this._forceAdminContext.set(true);
      this.router.navigate(['/admin/usuarios']);
    } else if (opt.type === 'MESTRE') {
      this._forceAdminContext.set(false);
      this.router.navigate(['/mestre/dashboard']);
    } else {
      this._forceAdminContext.set(false);
      this.router.navigate(['/jogador/fichas']);
    }
  }

  /**
   * Cria o JP(JOGADOR) para o Mestre no jogo via API e, ao concluir,
   * recarrega o userInfo para atualizar contextOptions antes de re-tentar switchContext.
   * Em caso de erro 409 (JP já existe mas não está em contextOptions ainda),
   * tenta o switchContext diretamente — o getUserInfo deve ter resolvido o estado.
   */
  private _entrarComoJogador(jogoId: number, targetKey: string): void {
    this.jogoContextoApi.entrarComoJogador(jogoId).subscribe({
      next: () => {
        this.auth.getUserInfo().subscribe(() => {
          this.switchContext(targetKey);
        });
      },
      error: () => {
        // 409 = JP já existe — recarregar userInfo e tentar de novo
        this.auth.getUserInfo().subscribe(() => {
          this.switchContext(targetKey);
        });
      },
    });
  }
}
