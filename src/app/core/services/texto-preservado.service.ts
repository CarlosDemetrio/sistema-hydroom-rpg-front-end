import { Injectable, signal } from '@angular/core';

/**
 * O que estava sendo escrito quando a conta caiu (bloqueio ou sessão vencida), para a tela de
 * entrada mostrar. Só na memória: não sobra no aparelho para a próxima pessoa.
 */
@Injectable({ providedIn: 'root' })
export class TextoPreservadoService {
  readonly texto = signal<string | null>(null);
}
