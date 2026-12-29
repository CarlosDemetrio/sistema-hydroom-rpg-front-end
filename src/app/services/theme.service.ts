import { computed, effect, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { usePreset } from '@primeng/themes';
import { Subject } from 'rxjs';

import type { PreferenciasDaConta } from '@core/services/preferencias-da-conta.service';
import { desenhos } from '@shared/components/tema/desenhos';
import { TEMA_PADRAO, TemaCarregado, temaPorId, TemaId } from '../theme/temas';

export type Aparencia = 'claro' | 'escuro' | 'aparelho';

const CHAVE_APARENCIA = 'app-theme';
const CHAVE_TEMA = 'app-tema';
const CLASSE_ESCURA = 'app-dark';

/** Os valores já guardados ("dark" e "light") continuam valendo; sem nada, o app é escuro. */
const GUARDADO: Record<Aparencia, string> = { claro: 'light', escuro: 'dark', aparelho: 'system' };

function aparelhoEscuro(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
}

export function aparenciaGuardada(): Aparencia {
  const valor = localStorage.getItem(CHAVE_APARENCIA);
  return valor === 'light' ? 'claro' : valor === 'system' ? 'aparelho' : 'escuro';
}

export function escuroGuardado(): boolean {
  const aparencia = aparenciaGuardada();
  return aparencia === 'aparelho' ? aparelhoEscuro() : aparencia === 'escuro';
}

const PRAZO_DA_ABERTURA_MS = 2000;

export interface TemaDeAbertura {
  id: TemaId;
  preset: TemaCarregado['preset'];
}

/** O tema com que o app subiu; o main.ts o baixa antes do bootstrap. */
export const TEMA_ABERTURA = new InjectionToken<TemaId>('TEMA_ABERTURA', {
  providedIn: 'root',
  factory: () => TEMA_PADRAO.id,
});

/**
 * Baixa o tema guardado. Se falhar ou passar do prazo, o app abre em Escama,
 * sem apagar a escolha: na próxima abertura tenta de novo.
 */
export async function temaDaAbertura(prazoMs = PRAZO_DA_ABERTURA_MS): Promise<TemaDeAbertura> {
  const { id, carregar } = temaPorId(localStorage.getItem(CHAVE_TEMA));
  let prazo: ReturnType<typeof setTimeout> | undefined;
  try {
    const tema = await Promise.race([
      carregar(),
      new Promise<never>((_, desistir) => { prazo = setTimeout(desistir, prazoMs); }),
    ]);
    desenhos.set(tema.desenhos);
    return { id, preset: tema.preset };
  } catch {
    return TEMA_PADRAO;
  } finally {
    clearTimeout(prazo);
  }
}

/**
 * Duas escolhas separadas, guardadas no aparelho: a aparência (claro, escuro ou igual ao
 * aparelho) e o tema.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly aparencia = signal<Aparencia>(aparenciaGuardada());
  readonly temaId = signal<TemaId>(inject(TEMA_ABERTURA));

  private readonly doAparelho = signal(aparelhoEscuro());
  readonly isDarkMode = computed(() =>
    this.aparencia() === 'aparelho' ? this.doAparelho() : this.aparencia() === 'escuro');

  private pedido = 0;

  /** O que a pessoa escolheu aqui; aplicar o que veio da conta não passa por aqui */
  readonly escolhida = new Subject<PreferenciasDaConta>();

  constructor() {
    window.matchMedia?.('(prefers-color-scheme: dark)')
      .addEventListener?.('change', (e) => this.doAparelho.set(e.matches));

    effect(() => {
      const escuro = this.isDarkMode();
      document.documentElement.classList.toggle(CLASSE_ESCURA, escuro);
      const { barra } = temaPorId(this.temaId());
      document.querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) => meta.setAttribute('content', barra));
    });
  }

  /** `false` só quando o tema não baixou. */
  async escolherTema(id: TemaId, daConta = false): Promise<boolean> {
    const pedido = ++this.pedido;
    try {
      const tema = await temaPorId(id).carregar();
      // outro toque veio depois: vale o último
      if (pedido !== this.pedido) return true;
      usePreset(tema.preset);
      desenhos.set(tema.desenhos);
      this.temaId.set(id);
      localStorage.setItem(CHAVE_TEMA, id);
      if (!daConta) this.escolhida.next({ tema: id });
      return true;
    } catch {
      return pedido !== this.pedido;
    }
  }

  escolherAparencia(aparencia: Aparencia, daConta = false): void {
    this.doAparelho.set(aparelhoEscuro());
    this.aparencia.set(aparencia);
    localStorage.setItem(CHAVE_APARENCIA, GUARDADO[aparencia]);
    if (!daConta) this.escolhida.next({ aparencia });
  }

  toggleTheme(): void {
    this.escolherAparencia(this.isDarkMode() ? 'claro' : 'escuro');
  }
}
