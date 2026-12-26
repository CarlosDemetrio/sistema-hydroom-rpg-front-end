// Cor e material dos dados de quem está usando. Sem nada do 3D: só dados e o que fica guardado no aparelho.
import { Injectable, computed, inject, signal } from '@angular/core';

import { AuthService } from '@services/auth.service';

export type ModeloId = 'osso' | 'pedra' | 'metal' | 'madeira' | 'sangue' | 'noite' | 'esmeralda' | 'minha';
export interface Aparencia { modelo: ModeloId; corDado: string; corNumero: string }

/** O que a mesa precisa para pintar o dado */
export interface Desenho {
  corDado: string;
  corNumero: string;
  corBorda: string;
  /** Arquivo de public/dados-3d/textures, ou nenhum: a face sai lisa, na cor escolhida */
  textura: 'osso' | '';
  mistura: 'source-over' | 'multiply' | 'soft-light';
  /** Define a aspereza, de public/dados/roughness-map */
  material: 'wood' | 'stone' | 'metal';
  luz: number;
}

export interface Modelo extends Desenho {
  id: Exclude<ModeloId, 'minha'>;
  nome: string;
  /** A cor que se vê no dado, para a bolinha da lista */
  amostra: string;
}

export const MODELOS: Modelo[] = [
  { id: 'osso', nome: 'Osso', amostra: '#d8c8a8', corDado: '#a88652', corNumero: '#1c0f06', corBorda: '#b8965e', textura: 'osso', mistura: 'source-over', material: 'wood', luz: 1 },
  { id: 'pedra', nome: 'Pedra', amostra: '#8d9095', corDado: '#50555c', corNumero: '#14161a', corBorda: '#6b7077', textura: '', mistura: 'source-over', material: 'stone', luz: 0.6 },
  { id: 'metal', nome: 'Metal', amostra: '#b9bec6', corDado: '#b9bec6', corNumero: '#141518', corBorda: '#d5d9df', textura: '', mistura: 'source-over', material: 'metal', luz: 2 },
  { id: 'madeira', nome: 'Madeira', amostra: '#6b431f', corDado: '#a9703a', corNumero: '#fff3da', corBorda: '#8a5a2b', textura: 'osso', mistura: 'multiply', material: 'wood', luz: 1 },
  { id: 'sangue', nome: 'Sangue', amostra: '#7a1019', corDado: '#7a1019', corNumero: '#ffe9c7', corBorda: '#96303a', textura: 'osso', mistura: 'soft-light', material: 'stone', luz: 0.6 },
  { id: 'noite', nome: 'Noite', amostra: '#151a3a', corDado: '#151a3a', corNumero: '#cfe0ff', corBorda: '#2e3560', textura: '', mistura: 'source-over', material: 'stone', luz: 0.6 },
  { id: 'esmeralda', nome: 'Esmeralda', amostra: '#0f6b4b', corDado: '#0f6b4b', corNumero: '#fff2c2', corBorda: '#2f8a6a', textura: 'osso', mistura: 'soft-light', material: 'stone', luz: 0.6 },
];

export const PADRAO: Aparencia = { modelo: 'osso', corDado: '#a88652', corNumero: '#1c0f06' };

const COR = /^#[0-9a-f]{6}$/i;
const CLARO = '#fff8e7';
const ESCURO = '#0d0a07';

const canais = (cor: string) => [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
function luminancia(cor: string): number {
  const [r, g, b] = canais(cor).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste da WCAG, de 1 a 21 */
export function contraste(a: string, b: string): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
}

/** Claro ou escuro, o que aparecer mais nesta cor */
export const numeroLegivel = (corDado: string) =>
  (contraste(corDado, CLARO) >= contraste(corDado, ESCURO) ? CLARO : ESCURO);

const clarear = (cor: string) =>
  '#' + canais(cor).map((c) => Math.round(c + (255 - c) * 0.18).toString(16).padStart(2, '0')).join('');

export function desenhoDe({ modelo, corDado, corNumero }: Aparencia): Desenho {
  const pronto = MODELOS.find((m) => m.id === modelo);
  if (!pronto) {
    return { corDado, corNumero, corBorda: clarear(corDado), textura: '', mistura: 'source-over', material: 'stone', luz: 0.6 };
  }
  const { textura, mistura, material, luz } = pronto;
  return { corDado: pronto.corDado, corNumero: pronto.corNumero, corBorda: pronto.corBorda, textura, mistura, material, luz };
}

/** Só as cores de "Minha cor" vêm do que foi guardado; as dos modelos vêm da lista */
function ler(chave: string): Aparencia {
  try {
    const g = JSON.parse(localStorage.getItem(chave) ?? 'null') as Partial<Aparencia> | null;
    const pronto = MODELOS.find((m) => m.id === g?.modelo);
    if (pronto) return { modelo: pronto.id, corDado: pronto.corDado, corNumero: pronto.corNumero };
    if (g?.modelo === 'minha' && COR.test(g.corDado ?? '') && COR.test(g.corNumero ?? '')) {
      return { modelo: 'minha', corDado: g.corDado!, corNumero: g.corNumero! };
    }
  } catch {
    // bloqueado ou estragado
  }
  return PADRAO;
}

/** A escolha, guardada no aparelho por conta */
@Injectable({ providedIn: 'root' })
export class AparenciaDoDado {
  private readonly auth = inject(AuthService);
  /** Vale mesmo com o armazenamento bloqueado */
  private readonly daSessao = signal<{ chave: string; aparencia: Aparencia } | null>(null);

  readonly escolha = computed<Aparencia>(() => {
    const chave = this.chave();
    const sessao = this.daSessao();
    return sessao?.chave === chave ? sessao.aparencia : ler(chave);
  }, { equal: (a, b) => a.modelo === b.modelo && a.corDado === b.corDado && a.corNumero === b.corNumero });

  escolher(aparencia: Aparencia): void {
    const chave = this.chave();
    this.daSessao.set({ chave, aparencia });
    try {
      localStorage.setItem(chave, JSON.stringify(aparencia));
    } catch {
      // bloqueado
    }
  }

  voltarAoPadrao(): void {
    this.escolher(PADRAO);
  }

  private chave(): string {
    return `dados-aparencia:${this.auth.currentUser()?.id ?? ''}`;
  }
}
