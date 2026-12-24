import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationError, Router } from '@angular/router';

export const CHAVE_RECARGA = 'recarga-por-versao';

/** Carrega a página inteira no endereço dado. Separado para o teste. */
export const RECARREGAR = new InjectionToken<(url: string) => void>('recarregar', {
  providedIn: 'root',
  factory: () => (url: string) => window.location.assign(url),
});

/** Sem rede, recarregar troca o app pela página de erro do navegador: antes, confirmar. */
export const SERVIDOR_RESPONDE = new InjectionToken<() => Promise<boolean>>('servidor-responde', {
  providedIn: 'root',
  factory: () => () =>
    fetch(new URL('index.html', document.baseURI), { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      .then((r) => r.ok, () => false),
});

/** Cada navegador descreve de um jeito o pedaço do app que não veio */
const FALTOU_PEDACO =
  /dynamically imported module|Importing a module script failed|is not a valid JavaScript MIME type|ChunkLoadError|Loading chunk \S+ failed/i;

const CAMPO = 'input, textarea, [contenteditable="true"]';

/** Estas telas gravam sozinhas o que se digita nelas, antes de recarregar */
const GRAVA_SOZINHA = 'app-ficha-wizard';

/** `false` quando não deu para gravar; `'recusada'` quando o servidor não vai aceitar */
type Gravacao = () => Promise<boolean | 'recusada'>;

/**
 * - `digitado`: há campo mexido, a pessoa decide quando atualizar
 * - `perder`: atualizar agora apaga o que não está gravado
 * - `recusada`: o servidor recusou uma mudança da Sessão
 * - `sem-conexao`: o servidor não respondeu
 * - `pedaco`: já recarregou e a tela continua sem abrir
 */
export type ErroDeVersao = 'digitado' | 'perder' | 'recusada' | 'sem-conexao' | 'pedaco';

/**
 * Versão nova publicada com o site aberto: a aba antiga pede um pedaço que não existe mais.
 * Só recarrega sozinho, e uma vez só, sem nenhum campo mexido e com o servidor respondendo.
 */
@Injectable({ providedIn: 'root' })
export class VersaoNovaService {
  private readonly recarregar = inject(RECARREGAR);
  private readonly responde = inject(SERVIDOR_RESPONDE);
  private readonly router = inject(Router, { optional: true });
  private readonly gravacoes = new Set<Gravacao>();
  private readonly mexidos = new Set<Element>();
  private destino = '';
  private caminho = '';

  /** O que impediu a tela de abrir; `null` não mostra nada */
  readonly erro = signal<ErroDeVersao | null>(null);

  /** Na abertura do app: passa a notar campo mexido e tela que abre. */
  iniciar(): void {
    // Um lugar só para o app todo, em vez de cada tela se apresentar
    const mexeu = (evento: Event) => {
      const campo = evento.target;
      if (!(campo instanceof Element)) return;
      if (evento instanceof KeyboardEvent) {
        // O campo de número do PrimeNG escreve sozinho e não dispara "input"
        const escreve = evento.key.length === 1 || evento.key === 'Backspace' || evento.key === 'Delete';
        if (!escreve || !campo.matches(CAMPO)) return;
      }
      this.mexidos.add(campo);
    };
    for (const tipo of ['input', 'change', 'keydown']) document.addEventListener(tipo, mexeu, true);

    this.router?.events.subscribe((evento) => {
      if (!(evento instanceof NavigationEnd)) return;
      // Trocar só a aba (a query) não é sair da tela: o que foi digitado continua lá
      const caminho = evento.urlAfterRedirects.split(/[?#]/)[0];
      if (caminho !== this.caminho) {
        this.caminho = caminho;
        this.erro.set(null);
        this.mexidos.clear();
      }
      try {
        sessionStorage.removeItem(CHAVE_RECARGA);
      } catch {
        // Bloqueado: também não houve marca
      }
    });
  }

  /** Quem grava sozinho se apresenta; a função devolvida retira */
  antesDeSair(gravar: Gravacao): () => void {
    this.gravacoes.add(gravar);
    return () => this.gravacoes.delete(gravar);
  }

  async aoFalhar(falha: NavigationError): Promise<void> {
    if (!FALTOU_PEDACO.test(String(falha.error))) return;
    this.destino = falha.url;
    if (!(await this.responde())) this.erro.set('sem-conexao');
    else if (this.haCampoMexido()) this.erro.set('digitado');
    else if (this.marca() !== null || !this.marcar()) this.erro.set('pedaco');
    else await this.gravarERecarregar(false);
  }

  /** "Atualizar" e "Tentar novamente": grava o que der e só então recarrega. */
  async atualizar(): Promise<void> {
    this.erro.set(null);
    if (!(await this.responde())) this.erro.set('sem-conexao');
    else await this.gravarERecarregar(true);
  }

  /** A pessoa confirmou que pode perder o que digitou */
  async recarregarPerdendo(): Promise<void> {
    this.erro.set(null);
    if (!(await this.responde())) {
      this.erro.set('sem-conexao');
      return;
    }
    this.marcar();
    this.recarregar(this.destino);
  }

  agoraNao(): void {
    this.erro.set(null);
  }

  /** `pedido` pela pessoa: o que é das telas que gravam sozinhas não conta como perda */
  private async gravarERecarregar(pedido: boolean): Promise<void> {
    const gravadas: (boolean | 'recusada')[] =
      await Promise.all([...this.gravacoes].map((gravar) => gravar())).catch(() => [false]);
    if (gravadas.includes('recusada')) this.erro.set('recusada');
    else if (gravadas.includes(false)) this.erro.set('perder');
    // De novo: dá para digitar enquanto a gravação vai
    else if (this.haCampoMexido(pedido ? GRAVA_SOZINHA : undefined)) this.erro.set(pedido ? 'perder' : 'digitado');
    else {
      this.marcar();
      this.recarregar(this.destino);
    }
  }

  /** Campo mexido que ainda está na tela. Diálogo fechado leva os seus junto. */
  private haCampoMexido(fora?: string): boolean {
    // `ng-dirty` pega o que não dispara evento de campo: listas, seletores e chaves
    return [...this.mexidos, ...document.querySelectorAll('.ng-dirty')].some(
      (campo) => campo.isConnected && !(fora && campo.closest(fora)),
    );
  }

  private marca(): string | null {
    try {
      return sessionStorage.getItem(CHAVE_RECARGA);
    } catch {
      return null;
    }
  }

  /** Sem onde marcar, não recarrega sozinho: viraria laço */
  private marcar(): boolean {
    try {
      sessionStorage.setItem(CHAVE_RECARGA, this.destino);
      return true;
    } catch {
      return false;
    }
  }
}
