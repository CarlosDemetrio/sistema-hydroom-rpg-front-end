import { computed, effect, Injectable, signal } from '@angular/core';
import { usePreset } from '@primeng/themes';

import { desenhos } from '@shared/components/tema/desenhos';
import { temaPorId, TemaId } from '../theme/temas';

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

/**
 * Duas escolhas separadas, guardadas no aparelho: a aparência (claro, escuro ou igual ao
 * aparelho) e o tema.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly aparencia = signal<Aparencia>(aparenciaGuardada());
  readonly temaId = signal<TemaId>('escama');

  private readonly doAparelho = signal(aparelhoEscuro());
  readonly isDarkMode = computed(() =>
    this.aparencia() === 'aparelho' ? this.doAparelho() : this.aparencia() === 'escuro');

  private pedido = 0;

  constructor() {
    window.matchMedia?.('(prefers-color-scheme: dark)')
      .addEventListener?.('change', (e) => this.doAparelho.set(e.matches));

    effect(() => {
      const escuro = this.isDarkMode();
      document.documentElement.classList.toggle(CLASSE_ESCURA, escuro);
      const { fundo } = temaPorId(this.temaId());
      document.querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) => meta.setAttribute('content', escuro ? fundo.escuro : fundo.claro));
    });
  }

  /** Aplica o tema guardado antes de a primeira tela ser desenhada. */
  async iniciar(): Promise<void> {
    const guardado = temaPorId(localStorage.getItem(CHAVE_TEMA)).id;
    if (guardado !== this.temaId()) await this.aplicar(guardado);
  }

  async escolherTema(id: TemaId): Promise<void> {
    if (await this.aplicar(id)) localStorage.setItem(CHAVE_TEMA, id);
  }

  escolherAparencia(aparencia: Aparencia): void {
    this.doAparelho.set(aparelhoEscuro());
    this.aparencia.set(aparencia);
    localStorage.setItem(CHAVE_APARENCIA, GUARDADO[aparencia]);
  }

  toggleTheme(): void {
    this.escolherAparencia(this.isDarkMode() ? 'claro' : 'escuro');
  }

  /** Sem rede para baixar o tema, fica o que está na tela. */
  private async aplicar(id: TemaId): Promise<boolean> {
    const pedido = ++this.pedido;
    try {
      const tema = await temaPorId(id).carregar();
      if (pedido !== this.pedido) return false;
      usePreset(tema.preset);
      desenhos.set(tema.desenhos);
      this.temaId.set(id);
      return true;
    } catch {
      return false;
    }
  }
}
