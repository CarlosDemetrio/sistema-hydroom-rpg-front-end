import { Injectable, inject } from '@angular/core';

import { AuthService } from '@services/auth.service';

interface Uso {
  id: number;
  em: number;
}

const LUGARES = 4;

const ehUso = (u: unknown): u is Uso =>
  typeof (u as Uso | null)?.id === 'number' && typeof (u as Uso).em === 'number';

/**
 * As aptidões testadas há pouco, por pessoa e ficha, neste aparelho. São quatro lugares
 * fixos: a nova ocupa o da mais antiga, e o dedo acha as outras onde estavam.
 *
 * `porTotal` são as aptidões que existem, da maior para a menor: completa os lugares vagos.
 */
@Injectable({ providedIn: 'root' })
export class UltimasAptidoesService {
  private readonly auth = inject(AuthService);
  /** Vale quando o armazenamento está bloqueado */
  private readonly memoria = new Map<string, Uso[]>();

  ids(fichaId: number, porTotal: number[]): number[] {
    return this.lugares(this.chave(fichaId), porTotal).map((u) => u.id);
  }

  usar(fichaId: number, id: number, porTotal: number[]): void {
    const chave = this.chave(fichaId);
    const lugares = this.lugares(chave, porTotal);
    const uso = { id, em: Date.now() };
    let onde = lugares.findIndex((u) => u.id === id);
    if (onde < 0 && lugares.length < LUGARES) onde = lugares.length;
    // Empatadas sem uso, sai a de menor total
    if (onde < 0) onde = lugares.reduce((velha, u, i) => (u.em <= lugares[velha].em ? i : velha), 0);
    lugares[onde] = uso;
    this.memoria.set(chave, lugares);
    try {
      localStorage.setItem(chave, JSON.stringify(lugares));
    } catch {
      // Fica na memória
    }
  }

  private chave(fichaId: number): string {
    return `testes:${this.auth.currentUser()?.id ?? 0}:${fichaId}`;
  }

  private lugares(chave: string, porTotal: number[]): Uso[] {
    const lugares = (this.memoria.get(chave) ?? this.guardados(chave))
      .filter((u) => porTotal.includes(u.id))
      .slice(0, LUGARES);
    for (const id of porTotal) {
      if (lugares.length >= LUGARES) break;
      if (!lugares.some((u) => u.id === id)) lugares.push({ id, em: 0 });
    }
    return lugares;
  }

  private guardados(chave: string): Uso[] {
    try {
      const lido: unknown = JSON.parse(localStorage.getItem(chave) ?? '[]');
      return Array.isArray(lido) ? lido.filter(ehUso) : [];
    } catch {
      return [];
    }
  }
}
