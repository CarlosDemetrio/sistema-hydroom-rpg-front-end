import { DestroyRef, Injectable, inject } from '@angular/core';
import {
  NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, NavigationStart, Router,
} from '@angular/router';
import { MARCA, profundidade } from './estrategia-de-rota';

export interface Sobreposicao {
  aberta(): boolean;
  /** Fecha como o X; pode recusar (ocupado) ou perguntar antes. */
  fechar(): void;
  /** Menu ou lista suspensa: fecha quando a tela muda. */
  lista?: boolean;
}

/**
 * Cada diálogo, gaveta ou confirmação aberta ganha uma entrada no histórico, com o mesmo
 * endereço da tela. O "voltar" consome a entrada e fecha a de cima; fechar por outro caminho
 * devolve a entrada.
 *
 * Depois de um "voltar", sem toque novo, não se cria entrada: o navegador do celular pula as
 * criadas assim, e o "voltar" seguinte sairia da tela. O que precisa continuar aberto recupera a
 * entrada com `history.forward()`.
 */
@Injectable({ providedIn: 'root' })
export class VoltarFechaService {
  private readonly router = inject(Router);
  private readonly pilha: Sobreposicao[] = [];
  private agendado: ReturnType<typeof setTimeout> | undefined;
  /** O `history.go` pedido aqui ainda não chegou. */
  private devolvendo = false;
  /** Houve um "voltar" e a pessoa ainda não tocou em nada. */
  private semGesto = false;
  /** Quantas entradas havia antes do "voltar" que fechou a de cima. */
  private repor = 0;

  constructor() {
    const aoVoltar = () => this.aoNavegarNoHistorico();
    const aoTocar = () => (this.semGesto = false);
    window.addEventListener('popstate', aoVoltar);
    window.addEventListener('pointerdown', aoTocar, true);
    window.addEventListener('keydown', aoTocar, true);
    const eventos = this.router.events?.subscribe((e) => {
      if (e instanceof NavigationStart) this.fecharListas(e.url);
      else if (
        e instanceof NavigationEnd || e instanceof NavigationCancel ||
        e instanceof NavigationError || e instanceof NavigationSkipped
      ) this.agendar();
    });
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('popstate', aoVoltar);
      window.removeEventListener('pointerdown', aoTocar, true);
      window.removeEventListener('keydown', aoTocar, true);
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

  private fecharListas(destino: string): void {
    const caminho = (url: string) => url.split('?')[0];
    if (caminho(destino) === caminho(this.router.url)) return;
    this.pilha.filter((item) => item.lista).forEach((item) => item.fechar());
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
    if (this.semGesto) {
      if (marcadas < Math.min(this.repor, this.pilha.length)) {
        this.repor = 0;
        this.devolvendo = true;
        window.history.forward();
      }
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
    this.semGesto = true;
    this.repor = 0;
    // Pergunta de um guard aberta durante um "voltar": quem responde é o próprio guard
    if (this.router.currentNavigation?.()?.trigger === 'popstate') return;
    const topo = this.pilha.at(-1);
    if (!topo || profundidade() >= this.pilha.length) return;
    this.repor = profundidade() + 1;
    if (topo.aberta()) topo.fechar();
    if (!topo.aberta()) this.fechou(topo);
    // Quem recusou ou perguntou segue aberto e recupera a entrada
    this.agendar();
  }
}
