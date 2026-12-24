import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { GuiaPapel } from './guia.textos';

export type { GuiaPapel };

@Injectable({ providedIn: 'root' })
export class GuiaService {
  private auth = inject(AuthService);
  private router = inject(Router);

  private _visivel = signal(false);
  private _papel = signal<GuiaPapel>('jogador');

  readonly visivel = this._visivel.asReadonly();
  readonly papel = this._papel.asReadonly();

  /** Reabrir a pedido do usuário: sempre permitido */
  abrir(papel: GuiaPapel): void {
    this.marcarVisto(papel);
    this.mostrar(papel);
  }

  /** Abertura automática: no máximo uma vez, só no /dashboard e nunca no meio da sessão */
  abrirSeForAPrimeiraVez(papel: GuiaPapel): void {
    const [rota, consulta = ''] = this.router.url.split('#')[0].split('?');
    if (rota !== '/dashboard' || new URLSearchParams(consulta).get('aba') === 'sessao') return;

    // Sem conseguir lembrar, não abre: senão voltaria a cada F5
    if (this.visto(papel) !== false || !this.marcarVisto(papel)) return;
    this.mostrar(papel);
  }

  fechar(): void {
    this._visivel.set(false);
  }

  private mostrar(papel: GuiaPapel): void {
    this._papel.set(papel);
    this._visivel.set(true);
  }

  private chave(papel: GuiaPapel): string | null {
    const id = this.auth.currentUser()?.id;
    return id ? `guia-visto-${id}-${papel}` : null;
  }

  /** `null` quando não dá para saber: sem usuário ou sem armazenamento */
  private visto(papel: GuiaPapel): boolean | null {
    const chave = this.chave(papel);
    if (!chave) return null;
    try {
      return localStorage.getItem(chave) !== null;
    } catch {
      return null;
    }
  }

  private marcarVisto(papel: GuiaPapel): boolean {
    const chave = this.chave(papel);
    if (!chave) return false;
    try {
      localStorage.setItem(chave, '1');
      return true;
    } catch {
      return false;
    }
  }
}
