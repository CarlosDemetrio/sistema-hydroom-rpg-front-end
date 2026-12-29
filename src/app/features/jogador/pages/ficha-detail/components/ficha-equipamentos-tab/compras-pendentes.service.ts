import { Injectable } from '@angular/core';
import { novoId } from '../ficha-sessao-tab/fila-sessao.service';

/**
 * Compras pedidas e ainda sem resposta certa: repetir o mesmo pedido manda o mesmo `compraId`, e o
 * servidor não cobra duas vezes, mesmo que a janela tenha sido fechada no meio.
 */
@Injectable({ providedIn: 'root' })
export class ComprasPendentes {
  private readonly pedidos = new Map<string, { id: string; aviso: string }>();

  /** `chave` diz o que se compra (ficha, item ou kit, quantidade); `aviso`, o que dizer quando der certo */
  id(chave: string, aviso: string): string {
    const id = this.pedidos.get(chave)?.id ?? novoId();
    this.pedidos.set(chave, { id, aviso });
    return id;
  }

  /** Comprado: a próxima compra igual é outra. Devolve o aviso. */
  concluir(id: string): string | undefined {
    for (const [chave, pedido] of this.pedidos) {
      if (pedido.id === id) {
        this.pedidos.delete(chave);
        return pedido.aviso;
      }
    }
    return undefined;
  }
}
