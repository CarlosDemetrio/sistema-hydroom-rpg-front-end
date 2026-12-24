import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationError, Router } from '@angular/router';

export const CHAVE_RECARGA = 'recarga-por-versao';

/** Carrega a página inteira no endereço dado. Separado para o teste. */
export const RECARREGAR = new InjectionToken<(url: string) => void>('recarregar', {
  providedIn: 'root',
  factory: () => (url: string) => window.location.assign(url),
});

/** Cada navegador descreve de um jeito o pedaço do app que não veio */
const FALTOU_PEDACO =
  /dynamically imported module|Importing a module script failed|is not a valid JavaScript MIME type|ChunkLoadError|Loading chunk \S+ failed/i;

/** Devolve `false` quando não deu para gravar */
type Gravacao = () => Promise<boolean>;

/**
 * Versão nova publicada com o site aberto: a aba antiga pede um pedaço que não existe mais.
 * Recarrega no destino, uma vez só, depois de gravar o que está na tela ou na fila.
 */
@Injectable({ providedIn: 'root' })
export class VersaoNovaService {
  private readonly recarregar = inject(RECARREGAR);
  private readonly gravacoes = new Set<Gravacao>();
  private destino = '';

  /** O que impediu a tela de abrir; `null` não mostra nada */
  readonly erro = signal<'pedaco' | 'gravacao' | null>(null);

  private readonly router = inject(Router, { optional: true });

  /** Na abertura do app: tela que abre limpa a marca e o aviso. */
  iniciar(): void {
    this.router?.events.subscribe((evento) => {
      if (!(evento instanceof NavigationEnd)) return;
      this.erro.set(null);
      try {
        sessionStorage.removeItem(CHAVE_RECARGA);
      } catch {
        // Bloqueado: também não houve marca
      }
    });
  }

  /** Quem tem o que gravar se apresenta; a função devolvida retira */
  antesDeSair(gravar: Gravacao): () => void {
    this.gravacoes.add(gravar);
    return () => this.gravacoes.delete(gravar);
  }

  async aoFalhar(falha: NavigationError): Promise<void> {
    if (!FALTOU_PEDACO.test(String(falha.error))) return;
    this.destino = falha.url;
    if (this.jaRecarregou()) this.erro.set('pedaco');
    else await this.gravarERecarregar();
  }

  tentarNovamente(): Promise<void> {
    this.erro.set(null);
    return this.gravarERecarregar();
  }

  /** Sem onde marcar, conta como já feito: recarregar sem marca viraria laço */
  private jaRecarregou(): boolean {
    try {
      if (sessionStorage.getItem(CHAVE_RECARGA) !== null) return true;
      sessionStorage.setItem(CHAVE_RECARGA, this.destino);
      return false;
    } catch {
      return true;
    }
  }

  private async gravarERecarregar(): Promise<void> {
    const gravou = await Promise.all([...this.gravacoes].map((gravar) => gravar())).then(
      (todas) => todas.every(Boolean),
      () => false,
    );
    if (gravou) {
      this.recarregar(this.destino);
      return;
    }
    // Não recarregou: a marca não vale
    try {
      sessionStorage.removeItem(CHAVE_RECARGA);
    } catch {
      // Bloqueado: também não houve marca
    }
    this.erro.set('gravacao');
  }
}
