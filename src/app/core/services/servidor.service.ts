import { HttpClient, HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

/** Fora do app por mais que isto, o servidor é lido de novo na volta. */
const RELER_APOS_MS = 15 * 60 * 1000;

/** Sabe se o servidor está demorando para responder e faz a leitura leve de saúde. Nunca em intervalo. */
@Injectable({ providedIn: 'root' })
export class ServidorService {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly esperas = signal(0);
  private readonly _estado = signal<'aguardando' | 'pronto' | 'falhou'>('aguardando');
  private lendo = false;

  /** Há pedido parado esperando o servidor responder. */
  readonly acordando = computed(() => this.esperas() > 0);
  /** Resposta da última leitura feita por `acordar`. */
  readonly estado = this._estado.asReadonly();

  /** Marca um pedido como em espera. Devolve como desmarcar. */
  esperar(): () => void {
    this.esperas.update((n) => n + 1);
    return () => this.esperas.update((n) => n - 1);
  }

  /** Ao abrir o app, e ao voltar a ele depois de um bom tempo fora. */
  iniciar(): void {
    let saiuEm: number | null = null;
    const aoMudar = () => {
      if (document.visibilityState === 'hidden') {
        saiuEm = Date.now();
      } else if (saiuEm !== null && Date.now() - saiuEm >= RELER_APOS_MS) {
        saiuEm = null;
        this.acordar();
      }
    };
    document.addEventListener('visibilitychange', aoMudar);
    this.destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', aoMudar));
    this.acordar();
  }

  acordar(): void {
    if (this.lendo) return;
    this.lendo = true;
    this._estado.set('aguardando');
    const url = `${environment.apiUrl.replace(/\/v1$/, '')}/public/health`;
    this.http
      .get(url, { context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.concluir('pronto'),
        error: () => this.concluir('falhou'),
      });
  }

  private concluir(estado: 'pronto' | 'falhou'): void {
    this.lendo = false;
    this._estado.set(estado);
  }
}
