import { Injectable, inject } from '@angular/core';

import { AuthService } from '@services/auth.service';

interface Uso {
  id: number;
  em: number;
}

/** O máximo que se guarda; a tela pode mostrar menos */
const GUARDADAS = 4;

const ehUso = (u: unknown): u is Uso =>
  typeof (u as Uso | null)?.id === 'number' && typeof (u as Uso).em === 'number';

/**
 * As aptidões testadas há pouco, por pessoa e ficha, neste aparelho. Os lugares são fixos
 * (quatro, ou dois no celular): a nova ocupa o da mais antiga, e o dedo acha as outras onde estavam.
 *
 * `porTotal` são as aptidões que existem, da maior para a menor: completa os lugares vagos.
 */
@Injectable({ providedIn: 'root' })
export class UltimasAptidoesService {
  private readonly auth = inject(AuthService);
  /** Vale quando o armazenamento está bloqueado */
  private readonly memoria = new Map<string, Uso[]>();

  /** `primeiro` (as favoritas) abre a lista; o que sobra de lugar fica com as usadas há menos tempo */
  ids(fichaId: number, porTotal: number[], quantos = GUARDADAS, primeiro: number[] = []): number[] {
    const fixas = [...new Set(primeiro)].filter((id) => porTotal.includes(id)).slice(0, quantos);
    const lugares = this.lugares(this.lidos(this.chave(fichaId), porTotal), porTotal, quantos)
      .filter((u) => !fixas.includes(u.id));
    const ficam = new Set([...lugares].sort((a, b) => b.em - a.em).slice(0, quantos - fixas.length));
    return [...fixas, ...lugares.filter((u) => ficam.has(u)).map((u) => u.id)];
  }

  usar(fichaId: number, id: number, porTotal: number[], quantos = GUARDADAS): void {
    const chave = this.chave(fichaId);
    const lidos = this.lidos(chave, porTotal);
    const lugares = this.lugares(lidos, porTotal, quantos);
    const uso = { id, em: Date.now() };
    let onde = lugares.findIndex((u) => u.id === id);
    if (onde < 0 && lugares.length < quantos) onde = lugares.length;
    // Empatadas sem uso, sai a de menor total
    if (onde < 0) onde = lugares.reduce((velha, u, i) => (u.em <= lugares[velha].em ? i : velha), 0);
    lugares[onde] = uso;
    // O que não está à vista nesta largura continua guardado
    const guardar = [...lugares, ...lidos.slice(quantos).filter((u) => !lugares.some((l) => l.id === u.id))]
      .slice(0, GUARDADAS);
    this.memoria.set(chave, guardar);
    try {
      localStorage.setItem(chave, JSON.stringify(guardar));
    } catch {
      // Fica na memória
    }
  }

  private chave(fichaId: number): string {
    return `testes:${this.auth.currentUser()?.id ?? 0}:${fichaId}`;
  }

  private lidos(chave: string, porTotal: number[]): Uso[] {
    return (this.memoria.get(chave) ?? this.guardados(chave)).filter((u) => porTotal.includes(u.id));
  }

  private lugares(lidos: Uso[], porTotal: number[], quantos: number): Uso[] {
    const lugares = lidos.slice(0, quantos);
    for (const id of porTotal) {
      if (lugares.length >= quantos) break;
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
