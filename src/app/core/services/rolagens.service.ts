import { Injectable, effect, inject, signal, untracked } from '@angular/core';

import type { Mao, Rolagem } from '@core/calculo/sorteio';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import type { DadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';

export interface Entrada { texto: string; rolagem: Rolagem }
/** O personagem que a aba Dados oferece rolar, gravado pela ficha aberta */
export interface Atalho { fichaId: number; nome: string; dado: number; daFicha: DadoDaFicha }

const VAZIA: Mao = { grupos: [], soma: 0, vale: 'todos' };
const GUARDADAS = 10;

/** A combinação montada e as últimas rolagens. Só na memória: sair ou trocar de usuário limpa. */
@Injectable({ providedIn: 'root' })
export class RolagensService {
  private readonly auth = inject(AuthService);

  readonly mao = signal<Mao>(VAZIA);
  /** A rolagem que está na tela; mudar a combinação apaga */
  readonly ultima = signal<Entrada | null>(null);
  readonly ultimas = signal<Entrada[]>([]);

  private readonly jogo = inject(CurrentGameService);
  private readonly _atalho = signal<(Atalho & { noJogo: number | null }) | null>(null);
  readonly atalho = this._atalho.asReadonly();

  private dono?: number;

  constructor() {
    effect(() => {
      const saiu = this.auth.saiu?.();
      const id = this.auth.currentUser()?.id;
      untracked(() => {
        // Sessão vencida (sem usuário e sem saída) não apaga nada
        if (saiu || (id !== undefined && this.dono !== undefined && id !== this.dono)) this.limpar();
        if (id !== undefined) this.dono = id;
      });
    });
    effect(() => {
      const jogoId = this.jogo.currentGameId();
      untracked(() => {
        const atalho = this._atalho();
        if (atalho && atalho.noJogo !== jogoId) this._atalho.set(null);
      });
    });
  }

  guardarAtalho(atalho: Atalho): void {
    this._atalho.set({ ...atalho, noJogo: this.jogo.currentGameId() });
  }

  /** A própria ficha perdeu o dado; o que outra gravou fica */
  soltarAtalho(fichaId: number): void {
    if (this._atalho()?.fichaId === fichaId) this._atalho.set(null);
  }

  registrar(texto: string, rolagem: Rolagem): void {
    const entrada = { texto, rolagem };
    this.ultima.set(entrada);
    this.ultimas.update((antes) => [entrada, ...antes].slice(0, GUARDADAS));
  }

  private limpar(): void {
    this.mao.set(VAZIA);
    this.ultima.set(null);
    this.ultimas.set([]);
    this._atalho.set(null);
  }
}
