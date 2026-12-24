import { Injectable, signal } from '@angular/core';

/**
 * Situação da carga da tela de configuração aberta.
 *
 * A base escreve e a tabela lê, sem cada tela precisar repassar inputs.
 * Só existe uma tela de configuração visível por vez.
 */
@Injectable({ providedIn: 'root' })
export class ConfigLoadState {
  readonly erro = signal(false);
  private repetir: () => void = () => undefined;

  falhou(repetir: () => void): void {
    this.repetir = repetir;
    this.erro.set(true);
  }

  limpar(): void {
    this.erro.set(false);
  }

  tentarNovamente(): void {
    this.limpar();
    this.repetir();
  }
}
