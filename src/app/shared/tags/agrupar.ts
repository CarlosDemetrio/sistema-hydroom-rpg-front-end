import { computed, linkedSignal, Signal, signal, WritableSignal } from '@angular/core';
import { comparavel } from '@core/calculo/aparencia';
import { ComTags } from './tags';

export const SEM_TAG = 'Sem tag';

export interface Grupo<T> {
  chave: string;
  nome: string;
  itens: T[];
}

/** Linha de cabeçalho no meio da lista. */
export interface CabecalhoDeGrupo {
  grupoTag: string;
  chave: string;
  chaveDaLinha: string;
  quantidade: number;
  aberto: boolean;
}

export const ehGrupo = (linha: unknown): linha is CabecalhoDeGrupo =>
  typeof linha === 'object' && linha !== null && 'grupoTag' in linha;

/**
 * `rowTrackBy` das tabelas: agrupada, a linha é refeita a cada toque e tem de seguir a mesma na tela,
 * senão o foco do teclado cai. Desagrupada, vale o próprio registro, como no padrão do PrimeNG.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const trilhaDaLinha = (_: number, linha: any): unknown => linha?.chaveDaLinha ?? linha;

/**
 * O que a lista agrupada mostra, para o detalhe: sem cabeçalhos, sem o que está em grupo fechado e
 * cada registro uma vez, onde aparece primeiro.
 */
export function registrosNaTela<T extends { id?: number }>(linhas: readonly (T | CabecalhoDeGrupo)[]): T[] {
  const vistos = new Map<number | undefined, T>();
  for (const linha of linhas) {
    if (!ehGrupo(linha) && !vistos.has(linha.id)) vistos.set(linha.id, linha);
  }
  return [...vistos.values()];
}

/**
 * Um grupo por tag, em ordem alfabética sem caixa nem acento, e "Sem tag" por último.
 * Quem tem duas tags entra nos dois; dentro do grupo fica a ordem recebida.
 */
export function agruparPorTag<T extends ComTags>(registros: readonly T[]): Grupo<T>[] {
  const grupos = new Map<string, Grupo<T>>();
  const semTag: T[] = [];
  for (const registro of registros) {
    if (!registro.tags?.length) semTag.push(registro);
    for (const tag of registro.tags ?? []) {
      const chave = comparavel(tag);
      if (!grupos.has(chave)) grupos.set(chave, { chave, nome: tag, itens: [] });
      grupos.get(chave)!.itens.push(registro);
    }
  }
  const emOrdem = [...grupos.values()].sort((a, b) => a.chave.localeCompare(b.chave, 'pt-BR'));
  return semTag.length ? [...emOrdem, { chave: '', nome: SEM_TAG, itens: semTag }] : emOrdem;
}

/** O armazenamento pode estar bloqueado, e uma preferência não derruba a tela */
function lerEscolha(chave: string): boolean {
  try {
    return localStorage.getItem(chave) === '1';
  } catch {
    return false;
  }
}

/**
 * Ligado fica lembrado no aparelho, por lista, conta e jogo; grupo fechado, só enquanto a tela
 * está aberta.
 */
export class Agrupamento {
  readonly ligado: WritableSignal<boolean>;
  private readonly fechados = signal<ReadonlySet<string>>(new Set());
  private readonly guardado: Signal<string>;

  /** @param dono conta e jogo, lidos na hora: os dois chegam depois da tela */
  constructor(lista: string, dono: () => string) {
    this.guardado = computed(() => `agrupar-por-tag:${lista}:${dono()}`);
    this.ligado = linkedSignal(() => lerEscolha(this.guardado()));
  }

  ligar(ligado: boolean): void {
    this.ligado.set(ligado);
    try {
      localStorage.setItem(this.guardado(), ligado ? '1' : '0');
    } catch {
      // Sem onde guardar, a escolha vale só nesta tela
    }
  }

  alternar(chave: string): void {
    this.fechados.update((antes) => {
      const depois = new Set(antes);
      if (!depois.delete(chave)) depois.add(chave);
      return depois;
    });
  }

  /** A lista pronta para desenhar: cabeçalho e, se o grupo está aberto, os registros dele. */
  linhas<T extends ComTags & { id?: number }>(registros: readonly T[]): (T | CabecalhoDeGrupo)[] {
    const fechados = this.fechados();
    return agruparPorTag(registros).flatMap((g) => {
      const aberto = !fechados.has(g.chave);
      const chaveDaLinha = `grupo:${g.chave}`;
      const cabecalho = { grupoTag: g.nome, chave: g.chave, chaveDaLinha, quantidade: g.itens.length, aberto };
      if (!aberto) return [cabecalho];
      // O registro se repete entre os grupos: a chave leva o grupo
      return [cabecalho, ...g.itens.map((r) => ({ ...r, chaveDaLinha: `${g.chave}/${r.id}` }))];
    });
  }
}
