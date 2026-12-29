// Cor e material dos dados de quem está usando. Sem nada do 3D: só dados e o que fica guardado no aparelho.
import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';

import type { PreferenciasDaConta } from '@core/services/preferencias-da-conta.service';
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
  /** Define a aspereza, de public/dados-3d/roughness-map. A de madeira é a mais fosca */
  material: 'wood' | 'metal';
  luz: number;
}

export interface Modelo extends Desenho {
  id: Exclude<ModeloId, 'minha'>;
  nome: string;
  /** A cor que se vê no dado, para a bolinha da lista */
  amostra: string;
}

/** As cores de cada um foram medidas no d20 desenhado (número com 4,5:1 ou mais); a amostra é como se vê */
export const MODELOS: Modelo[] = [
  { id: 'osso', nome: 'Osso', amostra: '#d1c6ae', corDado: '#a88652', corNumero: '#000000', corBorda: '#b8965e', textura: 'osso', mistura: 'source-over', material: 'wood', luz: 1 },
  { id: 'pedra', nome: 'Pedra', amostra: '#a7a9ac', corDado: '#50555c', corNumero: '#000000', corBorda: '#6b7077', textura: '', mistura: 'source-over', material: 'wood', luz: 0.6 },
  { id: 'metal', nome: 'Metal', amostra: '#b9bec6', corDado: '#b9bec6', corNumero: '#141518', corBorda: '#d5d9df', textura: '', mistura: 'source-over', material: 'metal', luz: 2 },
  { id: 'madeira', nome: 'Madeira', amostra: '#755946', corDado: '#2c1604', corNumero: '#ffffff', corBorda: '#4a2b10', textura: 'osso', mistura: 'multiply', material: 'wood', luz: 1 },
  { id: 'sangue', nome: 'Sangue', amostra: '#953d3d', corDado: '#2a0204', corNumero: '#ffffff', corBorda: '#4a0c10', textura: 'osso', mistura: 'soft-light', material: 'wood', luz: 0.6 },
  { id: 'noite', nome: 'Noite', amostra: '#555b7a', corDado: '#0c1026', corNumero: '#ffffff', corBorda: '#222848', textura: '', mistura: 'source-over', material: 'wood', luz: 0.6 },
  { id: 'esmeralda', nome: 'Esmeralda', amostra: '#7cb593', corDado: '#0f6b4b', corNumero: '#000000', corBorda: '#2f8a6a', textura: 'osso', mistura: 'soft-light', material: 'wood', luz: 0.6 },
];

export const PADRAO: Aparencia = { modelo: 'osso', corDado: '#a88652', corNumero: '#000000' };

const COR = /^#[0-9a-f]{6}$/i;
const CLARO = '#ffffff';
const ESCURO = '#000000';

/** Como a luz da mesa mostra cada canal (aspereza de madeira, luz 0,6): medido no d20 desenhado */
const NA_LUZ = [[0, 57], [32, 118], [64, 154], [96, 177], [128, 192], [160, 203], [192, 211], [224, 217], [255, 221]];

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

const clarearPelaLuz = (v: number) => {
  const i = Math.max(1, NA_LUZ.findIndex(([x]) => x >= v));
  const [[x0, y0], [x1, y1]] = [NA_LUZ[i - 1], NA_LUZ[i]];
  return Math.round(y0 + ((v - x0) * (y1 - y0)) / (x1 - x0));
};
const paraHex = (v: number[]) => '#' + v.map((c) => c.toString(16).padStart(2, '0')).join('');

/** A cor como se vê no dado, e não como foi pedida */
export const naTela = (cor: string) => paraHex(canais(cor).map(clarearPelaLuz));
export const contrasteNaTela = (a: string, b: string) => contraste(naTela(a), naTela(b));

/** Claro ou escuro, o que aparecer mais no dado */
export const numeroLegivel = (corDado: string) =>
  (contrasteNaTela(corDado, CLARO) >= contrasteNaTela(corDado, ESCURO) ? CLARO : ESCURO);

const clarear = (cor: string) => paraHex(canais(cor).map((c) => Math.round(c + (255 - c) * 0.18)));

export function desenhoDe({ modelo, corDado, corNumero }: Aparencia): Desenho {
  const pronto = MODELOS.find((m) => m.id === modelo);
  if (!pronto) {
    return { corDado, corNumero, corBorda: clarear(corDado), textura: '', mistura: 'source-over', material: 'wood', luz: 0.6 };
  }
  const { textura, mistura, material, luz } = pronto;
  return { corDado: pronto.corDado, corNumero: pronto.corNumero, corBorda: pronto.corBorda, textura, mistura, material, luz };
}

/** Só as cores de "Minha cor" vêm do que foi guardado; as dos modelos vêm da lista */
export function deDado(valor: unknown): Aparencia | null {
  const g = valor as Partial<Aparencia> | null | undefined;
  const pronto = MODELOS.find((m) => m.id === g?.modelo);
  if (pronto) return { modelo: pronto.id, corDado: pronto.corDado, corNumero: pronto.corNumero };
  const cor = (v: unknown): v is string => typeof v === 'string' && COR.test(v);
  if (g?.modelo === 'minha' && cor(g.corDado) && cor(g.corNumero)) {
    return { modelo: 'minha', corDado: g.corDado, corNumero: g.corNumero };
  }
  return null;
}

function ler(chave: string): Aparencia {
  try {
    return deDado(JSON.parse(localStorage.getItem(chave) ?? 'null')) ?? PADRAO;
  } catch {
    // bloqueado ou estragado
    return PADRAO;
  }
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

  /** O que a pessoa escolheu aqui; aplicar o que veio da conta não passa por aqui */
  readonly escolhida = new Subject<PreferenciasDaConta>();

  escolher(aparencia: Aparencia, daConta = false): void {
    const chave = this.chave();
    this.daSessao.set({ chave, aparencia });
    try {
      localStorage.setItem(chave, JSON.stringify(aparencia));
    } catch {
      // bloqueado
    }
    if (!daConta) this.escolhida.next({ dado: aparencia });
  }

  voltarAoPadrao(): void {
    this.escolher(PADRAO);
  }

  private chave(): string {
    return `dados-aparencia:${this.auth.currentUser()?.id ?? ''}`;
  }
}
