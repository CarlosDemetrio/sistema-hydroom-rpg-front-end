import { DestroyRef, Injectable, InjectionToken, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, filter, map } from 'rxjs';

import { AuthService } from '@services/auth.service';
import { environment } from '@env/environment';
import { CLIENTE_ID } from './cliente-id.interceptor';

/** jsdom não tem EventSource: os testes trocam a fábrica. */
export const FABRICA_EVENT_SOURCE = new InjectionToken<(url: string) => EventSource | null>('FabricaEventSource', {
  providedIn: 'root',
  factory: () => (url) =>
    typeof EventSource === 'undefined' ? null : new EventSource(url, { withCredentials: true }),
});

export type ParteFicha = 'ficha' | 'estado' | 'vantagens' | 'itens' | 'prospeccao' | 'anotacoes' | 'imagens';
export type TipoDoJogo = 'fichas' | 'participantes' | 'jogo' | 'regras' | 'mesa';

export interface Evento {
  tipo: 'ficha' | 'pulso' | TipoDoJogo;
  jogoId?: number;
  fichaId?: number;
  /** Da ficha; no tipo `jogo`, só `mural`. */
  parte?: ParteFicha | 'mural';
  v?: number;
  origem?: string;
}

const AGRUPAR_MS = 300;
/** Escondido por mais que isto, fecha: poupa bateria e conexão. */
const OCULTO_MS = 30_000;
const SEM_PULSO_MS = 60_000;
const ESPERAS_MS = [2_000, 5_000, 15_000, 30_000];
/** Só uma conexão que durou isto zera a espera: abrir e cair em seguida não vira laço. */
const ESTAVEL_MS = 30_000;

/** Junta o que chega em 300 ms e emite cada valor uma vez; 'tudo' engole o resto. */
function agrupar<T>() {
  return (fonte: Observable<T>) =>
    new Observable<T>((destino) => {
      const juntos = new Set<T>();
      let relogio: ReturnType<typeof setTimeout> | undefined;
      const assinatura = fonte.subscribe((valor) => {
        juntos.add(valor);
        relogio ??= setTimeout(() => {
          relogio = undefined;
          const lote = juntos.has('tudo' as T) ? ['tudo' as T] : [...juntos];
          juntos.clear();
          lote.forEach((v) => destino.next(v));
        }, AGRUPAR_MS);
      });
      return () => {
        clearTimeout(relogio);
        assinatura.unsubscribe();
      };
    });
}

/**
 * Canal de eventos do aparelho. O evento não leva dado: quem escuta relê pela API,
 * sem mostrar carregamento.
 */
@Injectable({ providedIn: 'root' })
export class TempoRealService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fabrica = inject(FABRICA_EVENT_SOURCE);

  private readonly _conectado = signal(false);
  readonly conectado = this._conectado.asReadonly();

  private readonly eventos = new Subject<Evento | 'tudo'>();
  private fonte: EventSource | null = null;
  private ligado = false;
  /** Houve um intervalo sem canal: ao abrir, quem escuta busca tudo. */
  private perdeu = false;
  private tentativas = 0;
  private abertoEm = 0;
  private ocultoEm: number | null = null;
  private espera?: ReturnType<typeof setTimeout>;
  private vigia?: ReturnType<typeof setTimeout>;
  private aoOcultar?: ReturnType<typeof setTimeout>;

  constructor() {
    const visibilidade = () => this.aoMudarVisibilidade();
    const rede = () => {
      if (this.ligado && document.visibilityState !== 'hidden') this.reabrir();
    };
    document.addEventListener('visibilitychange', visibilidade);
    window.addEventListener('online', rede);
    inject(DestroyRef).onDestroy(() => {
      this.desligar();
      document.removeEventListener('visibilitychange', visibilidade);
      window.removeEventListener('online', rede);
    });
  }

  ligar(): void {
    if (this.ligado) return;
    this.ligado = true;
    this.perdeu = false;
    this.tentativas = 0;
    if (document.visibilityState !== 'hidden') this.abrir();
    else this.perdeu = true;
  }

  desligar(): void {
    this.ligado = false;
    this.ocultoEm = null;
    clearTimeout(this.aoOcultar);
    this.fechar();
  }

  /** As partes da ficha que mudaram; 'tudo' ao reconectar. */
  ficha(fichaId: number): Observable<ParteFicha | 'tudo'> {
    return this.eventos.pipe(
      filter((e) => e === 'tudo' || (e.tipo === 'ficha' && e.fichaId === fichaId)),
      map((e) => (e === 'tudo' ? 'tudo' : ((e.parte as ParteFicha | undefined) ?? 'ficha'))),
      agrupar<ParteFicha | 'tudo'>(),
    );
  }

  /** Sem `jogoId`, de qualquer jogo. */
  doJogo(tipo: TipoDoJogo, jogoId?: number): Observable<void> {
    // Aviso no mural não muda nada do jogo: quem quer saber dele usa mural()
    return this.avisos((e) => e.tipo === tipo && e.parte !== 'mural' && (jogoId === undefined || e.jogoId === jogoId));
  }

  /** O mural do jogo mudou. */
  mural(jogoId: number): Observable<void> {
    return this.avisos((e) => e.tipo === 'jogo' && e.parte === 'mural' && e.jogoId === jogoId);
  }

  /** Qualquer ficha do jogo mudou (painel do Mestre). */
  fichasDoJogo(jogoId: number): Observable<void> {
    return this.avisos((e) => (e.tipo === 'ficha' || e.tipo === 'fichas') && e.jogoId === jogoId);
  }

  /** A mesa online do jogo mudou. */
  mesa(jogoId: number): Observable<void> {
    return this.avisos((e) => e.tipo === 'mesa' && e.jogoId === jogoId);
  }

  /** O jogo de cada aviso de mesa. Não reage à volta do canal: aí as regras já são relidas. */
  mesas(): Observable<number> {
    return this.eventos.pipe(
      filter((e): e is Evento => e !== 'tudo' && e.tipo === 'mesa' && e.jogoId !== undefined),
      map((e) => e.jogoId!),
      agrupar<number>(),
    );
  }

  /** O canal voltou depois de um intervalo: o que chegar agora pode ser antigo. */
  voltas(): Observable<void> {
    return this.eventos.pipe(filter((e) => e === 'tudo'), map(() => undefined));
  }

  /** Versão nova das regras de um jogo; 'tudo' ao reconectar. */
  versoesDasRegras(): Observable<Evento | 'tudo'> {
    return this.eventos.pipe(filter((e) => e === 'tudo' || e.tipo === 'regras'));
  }

  /** Vantagem concedida ou tirada de alguma ficha, ou item que muda de mão: muda o que um jogador pode ver nas regras. */
  segredosMudaram(): Observable<Evento> {
    return this.eventos.pipe(
      filter((e): e is Evento => e !== 'tudo' && (e.tipo === 'fichas' || (e.tipo === 'ficha' && (e.parte === 'vantagens' || e.parte === 'itens')))),
    );
  }

  private avisos(serve: (e: Evento) => boolean): Observable<void> {
    return this.eventos.pipe(
      filter((e) => e === 'tudo' || serve(e)),
      map(() => 'aviso'),
      agrupar<string>(),
      map(() => undefined),
    );
  }

  private abrir(): void {
    this.fechar();
    const fonte = this.fabrica(`${environment.apiUrl}/eventos`);
    if (!fonte) return;
    this.fonte = fonte;
    fonte.onopen = () => {
      this.abertoEm = Date.now();
      this._conectado.set(true);
      this.vigiar();
      if (this.perdeu) this.eventos.next('tudo');
      this.perdeu = false;
    };
    fonte.onmessage = (mensagem: MessageEvent<string>) => {
      this.vigiar();
      let evento: Evento;
      try {
        evento = JSON.parse(mensagem.data) as Evento;
      } catch {
        return;
      }
      if (evento.tipo === 'pulso') {
        if (Date.now() - this.abertoEm >= ESTAVEL_MS) this.tentativas = 0;
      } else if (evento.origem !== CLIENTE_ID) {
        this.eventos.next(evento);
      }
    };
    fonte.onerror = () => {
      // Fechado pelo navegador quer dizer resposta recusada (401, 429, 503)
      const recusado = fonte.readyState === 2;
      if (this.abertoEm && Date.now() - this.abertoEm >= ESTAVEL_MS) this.tentativas = 0;
      this.fechar();
      this.agendar();
      if (recusado) this.conferirSessao();
    };
    this.vigiar();
  }

  private fechar(): void {
    clearTimeout(this.espera);
    clearTimeout(this.vigia);
    this.abertoEm = 0;
    if (!this.fonte) return;
    this.fonte.onopen = this.fonte.onmessage = this.fonte.onerror = null;
    this.fonte.close();
    this.fonte = null;
    this.perdeu = true;
    this._conectado.set(false);
  }

  /** O próprio app reabre, com espera crescente: a reconexão do navegador não recua. */
  private agendar(): void {
    const ms = ESPERAS_MS[Math.min(this.tentativas++, ESPERAS_MS.length - 1)];
    this.espera = setTimeout(() => this.abrir(), ms);
  }

  private reabrir(): void {
    this.tentativas = 0;
    this.abrir();
  }

  private vigiar(): void {
    clearTimeout(this.vigia);
    this.vigia = setTimeout(() => this.abrir(), SEM_PULSO_MS);
  }

  private conferirSessao(): void {
    this.auth.getUserInfo().subscribe({
      error: (erro: HttpErrorResponse) => {
        if (erro.status !== 401) return;
        this.desligar();
        // Bloqueado já está na entrada, com o aviso certo
        if (this.auth.bloqueada?.()) return;
        this.auth.expirarSessao(this.router.url);
        this.router.navigate(['/login']);
      },
    });
  }

  private aoMudarVisibilidade(): void {
    if (!this.ligado) return;
    clearTimeout(this.aoOcultar);
    if (document.visibilityState === 'hidden') {
      this.ocultoEm = Date.now();
      this.aoOcultar = setTimeout(() => this.fechar(), OCULTO_MS);
      return;
    }
    // O celular congela o relógio: vale a hora, não o temporizador
    const demorou = this.ocultoEm !== null && Date.now() - this.ocultoEm >= OCULTO_MS;
    this.ocultoEm = null;
    if (demorou || !this.fonte) this.reabrir();
  }
}
