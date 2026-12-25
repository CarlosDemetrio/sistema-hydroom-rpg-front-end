import { Injectable, effect, inject, signal, untracked } from '@angular/core';

import type { Mao, Rolagem } from '@core/calculo/sorteio';
import { AuthService } from '@services/auth.service';

export interface Entrada { texto: string; rolagem: Rolagem }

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

  private dono?: number;

  constructor() {
    effect(() => {
      const saiu = this.auth.saiu();
      const id = this.auth.currentUser()?.id;
      untracked(() => {
        // Sessão vencida (sem usuário e sem saída) não apaga nada
        if (saiu || (id !== undefined && this.dono !== undefined && id !== this.dono)) this.limpar();
        if (id !== undefined) this.dono = id;
      });
    });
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
  }
}
