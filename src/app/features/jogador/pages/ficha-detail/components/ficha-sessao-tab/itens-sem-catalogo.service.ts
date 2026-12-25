/**
 * O estado de combate não diz se o item é do catálogo: a resposta vem da mochila e fica
 * no aparelho (`itens-sem-catalogo:<fichaId>`), para a Sessão valer sem sinal.
 */
import { Injectable, inject, signal } from '@angular/core';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';

/** `true` = sem catálogo */
type PorItem = Record<number, boolean>;

@Injectable({ providedIn: 'root' })
export class ItensSemCatalogo {
  private readonly api = inject(FichaItemService);
  private readonly fichas = signal<Record<number, PorItem>>({});
  private readonly lendo = new Set<number>();

  da(fichaId: number): PorItem {
    return this.fichas()[fichaId] ?? guardado(fichaId);
  }

  conferir(fichaId: number, ids: number[]): void {
    const conhecidos = this.da(fichaId);
    if (this.lendo.has(fichaId) || ids.every((id) => id in conhecidos)) return;
    this.lendo.add(fichaId);
    this.api.listarInventario(fichaId).pipe(emSilencio(true)).subscribe({
      next: ({ equipados, inventario }) => {
        this.lendo.delete(fichaId);
        const itens = Object.fromEntries([...equipados, ...inventario].map((i) => [i.id, i.itemConfigId == null]));
        this.fichas.update((f) => ({ ...f, [fichaId]: itens }));
        try {
          localStorage.setItem(chave(fichaId), JSON.stringify(itens));
        } catch {
          // Sem espaço: vale a memória
        }
      },
      error: () => this.lendo.delete(fichaId),
    });
  }
}

const chave = (fichaId: number) => `itens-sem-catalogo:${fichaId}`;

function guardado(fichaId: number): PorItem {
  try {
    return JSON.parse(localStorage.getItem(chave(fichaId)) ?? '{}') as PorItem;
  } catch {
    return {};
  }
}
