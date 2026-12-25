import { DestroyRef, Injectable, inject } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router } from '@angular/router';
import { MARCA, profundidade } from './estrategia-de-rota';

export interface Sobreposicao {
  aberta(): boolean;
  /** Fecha como o X; pode recusar (ocupado) ou perguntar antes. */
  fechar(): void;
}

/**
 * Cada diálogo, gaveta ou confirmação aberta ganha uma entrada no histórico, com o mesmo
 * endereço da tela. O "voltar" consome a entrada e fecha a de cima; fechar por outro caminho
 * devolve a entrada.
 */
@Injectable({ providedIn: 'root' })
export class VoltarFechaService {
  private readonly router = inject(Router);
  private readonly pilha: Sobreposicao[] = [];
  private agendado: ReturnType<typeof setTimeout> | undefined;
  /** O `history.go` pedido aqui ainda não chegou. */
  private devolvendo = false;

  constructor() {
    const aoVoltar = () => this.aoNavegarNoHistorico();
    window.addEventListener('popstate', aoVoltar);
    const eventos = this.router.events?.subscribe((e) => {
      if (
        e instanceof NavigationEnd || e instanceof NavigationCancel ||
        e instanceof NavigationError || e instanceof NavigationSkipped
      ) this.agendar();
    });
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('popstate', aoVoltar);
      eventos?.unsubscribe();
      clearTimeout(this.agendado);
    });
    // Recarregar com algo aberto deixa a marca sem dono
    this.agendar();
  }

  abriu(item: Sobreposicao): void {
    if (this.pilha.includes(item)) return;
    this.pilha.push(item);
    this.agendar();
  }

  fechou(item: Sobreposicao): void {
    const i = this.pilha.indexOf(item);
    if (i < 0) return;
    this.pilha.splice(i, 1);
    this.agendar();
  }

  /** Depois que a tela assentou: salvar e navegar logo em seguida não pode cruzar com o `go`. */
  private agendar(): void {
    clearTimeout(this.agendado);
    this.agendado = setTimeout(() => this.acertar());
  }

  private acertar(): void {
    // Com a navegação em curso o endereço ainda vai mudar; o fim dela chama de novo
    if (this.devolvendo || this.router.currentNavigation?.()) return;
    const marcadas = profundidade();
    if (marcadas > this.pilha.length) {
      this.devolvendo = true;
      window.history.go(this.pilha.length - marcadas);
      return;
    }
    for (let n = marcadas + 1; n <= this.pilha.length; n++) {
      window.history.pushState({ ...window.history.state, [MARCA]: n }, '');
    }
  }

  private aoNavegarNoHistorico(): void {
    if (this.devolvendo) {
      this.devolvendo = false;
      this.agendar();
      return;
    }
    // Pergunta de um guard aberta durante um "voltar": quem responde é o próprio guard
    if (this.router.currentNavigation?.()?.trigger === 'popstate') return;
    const topo = this.pilha.at(-1);
    if (!topo || profundidade() >= this.pilha.length) return;
    if (topo.aberta()) topo.fechar();
    if (!topo.aberta()) this.fechou(topo);
    // Quem recusou ou perguntou segue aberto e ganha a entrada de volta
    this.agendar();
  }
}
