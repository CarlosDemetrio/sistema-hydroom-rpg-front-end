import { Cena, GrupoNpc } from '@core/models/cena.model';
import { Ficha } from '@core/models/ficha.model';

export const npc = (id: number, nome: string, tags: string[] = []): Ficha =>
  ({ id, jogoId: 10, nome, nivel: 2, isNpc: true, status: 'ATIVA', tags }) as unknown as Ficha;

export const grupo = (id: number, nome: string, fichaIds: number[], extra: Partial<GrupoNpc> = {}): GrupoNpc =>
  ({ id, nome, cor: '#D32F2F', emCena: false, fichaIds, ...extra });

export const cena = (emCena: number[] = [], grupos: GrupoNpc[] = []): Cena => ({
  npcs: emCena.map((fichaId) => ({ fichaId, nome: `${fichaId}`, vidaAtual: 1, vidaTotal: 1, dePe: true })),
  grupos,
});

/** Vitest (JIT) não liga input() pelo template: o valor vai direto no sinal */
export function por(componente: unknown, nome: string, valor: unknown, sinal: symbol): void {
  const no = (componente as Record<string, Record<symbol, any>>)[nome][sinal];
  no.applyValueToInputSignal(no, valor);
}
