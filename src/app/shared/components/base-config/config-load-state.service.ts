import { Injectable, computed, signal } from '@angular/core';

/** O que a tela carrega: a lista principal e os dados de apoio dos formulários */
export type ParteDaCarga = 'itens' | 'apoio';

/**
 * Situação da carga da tela de configuração aberta.
 *
 * A base escreve e a tabela lê, sem cada tela precisar repassar inputs.
 * Só existe uma tela de configuração visível por vez.
 */
@Injectable({ providedIn: 'root' })
export class ConfigLoadState {
  /** O que falhou, com o jeito de pedir de novo */
  private readonly falhas = signal<Partial<Record<ParteDaCarga, () => void>>>({});

  readonly erro = computed(() => Object.keys(this.falhas()).length > 0);
  /** Só a lista principal troca a tabela por esqueleto */
  readonly carregando = signal(false);

  iniciou(parte: ParteDaCarga = 'itens'): void {
    this.esquecer(parte);
    if (parte === 'itens') this.carregando.set(true);
  }

  terminou(parte: ParteDaCarga = 'itens'): void {
    this.esquecer(parte);
    if (parte === 'itens') this.carregando.set(false);
  }

  falhou(repetir: () => void, parte: ParteDaCarga = 'itens'): void {
    this.terminou(parte);
    this.falhas.update((falhas) => ({ ...falhas, [parte]: repetir }));
  }

  limpar(): void {
    this.falhas.set({});
    this.carregando.set(false);
  }

  /** Repete só o que falhou */
  tentarNovamente(): void {
    const repetir = Object.values(this.falhas());
    this.falhas.set({});
    repetir.forEach((pedir) => pedir());
  }

  private esquecer(parte: ParteDaCarga): void {
    this.falhas.update(({ [parte]: _, ...resto }) => resto);
  }
}
