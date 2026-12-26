import { Injectable, computed, signal } from '@angular/core';
import { Subject } from 'rxjs';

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
  /** A lista não veio: a tabela não pode aparecer */
  readonly erroItens = computed(() => !!this.falhas().itens);
  /** Só os dados dos formulários falharam: a lista continua valendo */
  readonly erroApoio = computed(() => !!this.falhas().apoio);
  /** Só a lista principal troca a tabela por esqueleto */
  readonly carregando = signal(false);

  private readonly pendentes = new Map<number, number>();
  private readonly comFalha = new Set<number>();
  /** Jogo cuja ordem o servidor recusou */
  readonly recusas$ = new Subject<number>();
  /** Muda quando a tabela deve largar a ordem feita na tela */
  readonly ordensDescartadas = signal(0);

  reordenacaoIniciou(jogoId: number): void {
    this.pendentes.set(jogoId, (this.pendentes.get(jogoId) ?? 0) + 1);
  }

  /** Só avisa quando não resta pedido em voo: antes disso o servidor ainda pode mudar */
  reordenacaoTerminou(jogoId: number, falhou: boolean): void {
    const restam = (this.pendentes.get(jogoId) ?? 1) - 1;
    this.pendentes.set(jogoId, restam);
    if (falhou) this.comFalha.add(jogoId);
    if (restam === 0 && this.comFalha.delete(jogoId)) this.recusas$.next(jogoId);
  }

  descartarOrdem(): void {
    this.ordensDescartadas.update((n) => n + 1);
  }

  /** Conta as trocas de jogo com a tela aberta: a lista passa a ser outra */
  readonly trocasDeJogo = signal(0);

  jogoTrocou(): void {
    this.trocasDeJogo.update((n) => n + 1);
  }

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
