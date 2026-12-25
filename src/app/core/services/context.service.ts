import { Injectable, inject, computed, effect, signal } from '@angular/core';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs/operators';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { CurrentGameService } from './current-game.service';
import { CONTA_TROCADA } from './dono-da-aba';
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
  tagSeverity: 'secondary';
  tagIcon: string;
}

const CHAVE_PAPEL = 'papelPreferido';

/**
 * Contexto ativo: "onde estou e quem sou".
 *
 * Não guarda jogo nenhum: tudo é derivado do jogo atual (CurrentGameService), do papel
 * preferido e do modo administrador. Por isso cabeçalho, guards e telas nunca divergem.
 */
@Injectable({ providedIn: 'root' })
export class ContextService {
  private auth = inject(AuthService);
  private router = inject(Router);
  private currentGameService = inject(CurrentGameService);
  private jogoContextoApi = inject(JogoContextoApiService);

  private toast = inject(ToastService);

  /** Papel a usar quando a pessoa é Mestre e Jogador no mesmo jogo. */
  private _papelPreferido = signal<string | null>(sessionStorage.getItem(CHAVE_PAPEL));

  private readonly contaTrocada = inject(CONTA_TROCADA);

  constructor() {
    effect(() => {
      if (this.contaTrocada() > 0) this._papelPreferido.set(null);
    });
    effect(() => {
      if (this.auth.saiu()) {
        this._papelPreferido.set(null);
        sessionStorage.removeItem(CHAVE_PAPEL);
      }
    });
  }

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
        tagSeverity: 'secondary',
        tagIcon: 'pi pi-shield'
      });
    }

    // Jogos em que o usuário participa (via campo jogos do /usuarios/me)
    // Pedido pendente, recusado ou banido não dá acesso ao jogo.
    const jogos = (user.jogos ?? []).filter(j => j.statusParticipacao === 'APROVADO');
    for (const jogo of jogos) {
      const roles = jogo.roles?.length ? jogo.roles : [];
      for (const role of roles) {
        options.push({
          key: `${jogo.jogoId}-${role}`,
          type: role as ContextType,
          jogoId: jogo.jogoId,
          label: jogo.jogoNome,
          tagLabel: role === 'MESTRE' ? 'Mestre' : 'Jogador',
          tagSeverity: 'secondary',
          tagIcon: role === 'MESTRE' ? 'pi pi-crown' : 'pi pi-user'
        });
      }
    }

    return options;
  });

  /** Jogo atual com o papel que a pessoa usa nele, também durante o modo administrador. */
  private contextoDoJogo = computed<ContextOption | null>(() => {
    const jogoId = this.currentGameService.currentGameId();
    const doJogo = this.contextOptions().filter(o => o.jogoId !== undefined && o.jogoId === jogoId);
    return doJogo.find(o => o.type === this._papelPreferido())
      ?? doJogo.find(o => o.type === this.auth.currentUser()?.role)
      ?? doJogo[0]
      ?? null;
  });

  /** Há um jogo para onde voltar ao deixar a administração. */
  temJogoParaVoltar = computed(() => this.contextoDoJogo() !== null);

  /**
   * Contexto do jogo atual. `null` quando não há jogo atual.
   * O ADMIN fica no contexto de administrador até escolher um jogo.
   */
  activeContext = computed<ContextOption | null>(() => {
    const admin = this.contextOptions().find(o => o.type === 'ADMIN') ?? null;
    if (admin && this.currentGameService.modoAdmin() !== false) return admin;
    return this.contextoDoJogo() ?? admin;
  });

  /**
   * Papel ativo. Sem jogo atual vale o papel do cadastro, para o Mestre poder criar o
   * primeiro jogo e o Jogador poder procurar um.
   */
  activeRole = computed<ContextType | null>(() =>
    this.activeContext()?.type ?? this.auth.currentUser()?.role ?? null
  );

  /**
   * Age como Mestre no jogo atual (o ADMIN tem os mesmos acessos do Mestre).
   * Use este, e não `AuthService.isMestre()`, que é o papel do cadastro.
   */
  ehMestreAtivo = computed(() => ['MESTRE', 'ADMIN'].includes(this.activeRole() ?? ''));

  /** Age como Jogador no jogo atual. */
  ehJogadorAtivo = computed(() => this.activeRole() === 'JOGADOR');

  /** Tela inicial do papel ativo. */
  inicioDoPapel = computed(() => this.ehMestreAtivo() ? '/mestre/dashboard' : '/jogador/fichas');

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
   * Troca o jogo atual e o papel, e navega para o painel do papel.
   *
   * Caso especial: se o key termina em '-JOGADOR' e a opção não existe ainda
   * (Mestre sem participação de Jogador), entra como jogador primeiro.
   */
  switchContext(key: string): void {
    const opt = this.contextOptions().find(o => o.key === key);

    if (opt) {
      this.ativar(opt);
      return;
    }

    if (key.endsWith('-JOGADOR')) {
      const jogoId = parseInt(key.split('-')[0], 10);
      if (!isNaN(jogoId)) {
        this.entrarComoJogador(jogoId, key);
      }
    }
  }

  /** Troca o jogo atual e o papel sem sair da tela (ex.: nas configurações). */
  selecionar(opt: ContextOption): void {
    if (opt.jogoId === undefined) return;
    this._papelPreferido.set(opt.type);
    sessionStorage.setItem(CHAVE_PAPEL, opt.type);
    this.currentGameService.selectGame(opt.jogoId);
  }

  /** Deixa a administração: volta ao jogo atual ou, sem nenhum, à lista de jogos. */
  voltarAoJogo(): void {
    const opt = this.contextoDoJogo();
    if (opt) {
      this.ativar(opt);
    } else {
      this.router.navigate(['/mestre/jogos']);
    }
  }

  private ativar(opt: ContextOption): void {
    if (opt.type === 'ADMIN') {
      this.currentGameService.entrarModoAdmin();
      this.router.navigate(['/admin/usuarios']);
      return;
    }

    this.selecionar(opt);
    this.router.navigate([this.inicioDoPapel()]);
  }

  /** Uma tentativa só: se algo falhar, avisa e para. */
  private entrarComoJogador(jogoId: number, key: string): void {
    const falhou = (mensagem?: string) =>
      this.toast.error(mensagem ?? 'Não foi possível entrar como jogador neste jogo.');

    this.jogoContextoApi.entrarComoJogador(jogoId).pipe(
      switchMap(() => this.auth.getUserInfo())
    ).subscribe({
      next: () => {
        const opt = this.contextOptions().find(o => o.key === key);
        if (opt) {
          this.ativar(opt);
        } else {
          falhou();
        }
      },
      error: (err: { error?: { message?: string } }) => falhou(err?.error?.message),
    });
  }
}
