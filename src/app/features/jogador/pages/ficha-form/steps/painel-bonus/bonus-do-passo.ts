/** Os bônus da ficha enquanto a pessoa mexe num passo: o total de quando entrou e o que acabou de mudar */
import { computed, DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';
import { FichaPreview } from '@core/models/ficha.model';
import { parcelasDe } from '@shared/components/parcelas/parcelas';
import { alimenta } from '../step-atributos/bonus-ao-vivo';

export interface LinhaBonus {
  id: number;
  nome: string;
  atributos: number;
  classe: number;
  vantagens: number;
  itens: number;
  outros: number;
  total: number;
  /** Total de quando a pessoa entrou no passo */
  antes: number;
}

const COLUNAS = [
  { campo: 'atributos', titulo: 'Atributos' },
  { campo: 'classe', titulo: 'Classe' },
  { campo: 'vantagens', titulo: 'Vantagens' },
  { campo: 'itens', titulo: 'Equipamentos' },
  { campo: 'outros', titulo: 'Outros' },
] as const;

export type ColunaBonus = (typeof COLUNAS)[number];

/** Chamar no contexto de injeção do passo: vale enquanto ele estiver aberto */
export function bonusDoPasso(calculo: Signal<FichaPreview | null>) {
  /** Bônus que mudaram com o último toque */
  const destaque = signal<ReadonlySet<number>>(new Set());
  const aoEntrar = signal<ReadonlyMap<number, number> | null>(null);
  let anteriores: ReadonlyMap<number, number> | null = null;
  let apagarDestaque: ReturnType<typeof setTimeout> | undefined;

  const linhas = computed<LinhaBonus[]>(() =>
    (calculo()?.bonus ?? []).map((b) => ({
      id: b.bonusConfigId,
      nome: b.nome,
      atributos: b.base,
      classe: b.classe,
      vantagens: b.vantagens,
      itens: b.itens,
      outros: b.gloria + b.outros,
      total: b.total,
      antes: aoEntrar()?.get(b.bonusConfigId) ?? b.total,
    })),
  );

  const colunas = computed(() => COLUNAS.filter((c) => linhas().some((linha) => linha[c.campo] !== 0)));

  /** No celular só cabem dois: primeiro os do último toque */
  const mudaram = computed(() => {
    const recentes = destaque();
    return linhas()
      .filter((l) => l.total !== l.antes)
      .sort((a, b) => Number(recentes.has(b.id)) - Number(recentes.has(a.id)))
      .slice(0, 2);
  });

  effect(() => {
    const totais = new Map(linhas().map((b) => [b.id, b.total]));
    if (!totais.size) return;
    untracked(() => {
      if (!aoEntrar()) aoEntrar.set(totais);
      const mudou = [...totais].filter(([id, total]) => anteriores && anteriores.get(id) !== total);
      anteriores = totais;
      if (!mudou.length) return;
      clearTimeout(apagarDestaque);
      destaque.set(new Set(mudou.map(([id]) => id)));
      apagarDestaque = setTimeout(() => destaque.set(new Set()), 2000);
    });
  });
  inject(DestroyRef).onDestroy(() => clearTimeout(apagarDestaque));

  return { linhas, colunas, mudaram, destaque };
}

/** A conta de um bônus, para quem toca no número */
export function contaDoBonus(
  calculo: FichaPreview | null,
  formulas: Record<number, string | null>,
  id: number,
) {
  const b = calculo?.bonus.find((x) => x.bonusConfigId === id);
  if (!b) return null;
  const valores = Object.fromEntries(
    (calculo?.atributos ?? [])
      .filter((a) => alimenta(formulas[b.bonusConfigId], a.abreviacao))
      .map((a) => [a.abreviacao, a.total]),
  );
  return {
    nome: b.nome,
    total: b.total,
    parcelas: parcelasDe({ origens: b.origens, total: b.total, formula: { base: b.base, valores } }),
  };
}
