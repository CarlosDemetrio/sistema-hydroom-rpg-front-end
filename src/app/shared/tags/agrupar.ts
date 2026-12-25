import { signal } from '@angular/core';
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
  quantidade: number;
  aberto: boolean;
}

export const ehGrupo = (linha: unknown): linha is CabecalhoDeGrupo =>
  typeof linha === 'object' && linha !== null && 'grupoTag' in linha;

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

/** Ligado fica lembrado no aparelho, por lista; grupo fechado, só enquanto a tela está aberta. */
export class Agrupamento {
  readonly ligado;
  private readonly fechados = signal<ReadonlySet<string>>(new Set());
  private readonly guardado: string;

  constructor(lista: string) {
    this.guardado = `agrupar-por-tag:${lista}`;
    this.ligado = signal(localStorage.getItem(this.guardado) === '1');
  }

  ligar(ligado: boolean): void {
    this.ligado.set(ligado);
    localStorage.setItem(this.guardado, ligado ? '1' : '0');
  }

  alternar(chave: string): void {
    this.fechados.update((antes) => {
      const depois = new Set(antes);
      if (!depois.delete(chave)) depois.add(chave);
      return depois;
    });
  }

  /** A lista pronta para desenhar: cabeçalho e, se o grupo está aberto, os registros dele. */
  linhas<T extends ComTags>(registros: readonly T[]): (T | CabecalhoDeGrupo)[] {
    const fechados = this.fechados();
    return agruparPorTag(registros).flatMap((g) => {
      const aberto = !fechados.has(g.chave);
      const cabecalho = { grupoTag: g.nome, chave: g.chave, quantidade: g.itens.length, aberto };
      return aberto ? [cabecalho, ...g.itens] : [cabecalho];
    });
  }
}
