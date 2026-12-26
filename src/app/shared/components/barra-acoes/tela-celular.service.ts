import { Injectable, Signal, signal } from '@angular/core';

/** Sem matchMedia (jsdom) vale computador. */
function consulta(media: string): Signal<boolean> {
  const lista = typeof matchMedia === 'function' ? matchMedia(media) : null;
  const vale = signal(!!lista?.matches);
  lista?.addEventListener?.('change', (evento) => vale.set(evento.matches));
  return vale.asReadonly();
}

/** Um sinal só para "é celular", para barra e abas nunca divergirem. */
@Injectable({ providedIn: 'root' })
export class TelaCelular {
  /** Tela estreita, ou celular deitado */
  readonly celular = consulta('(max-width: 767.98px), (pointer: coarse) and (max-height: 500px)');
  readonly deitado = consulta('(pointer: coarse) and (max-height: 500px)');
  /** Largura em que a ficha põe o painel ao lado do conteúdo (o mesmo corte do CSS) */
  readonly painelAoLado = consulta('(min-width: 992px)');
  /** Largura em que a aba Ficha mostra duas colunas */
  readonly fichaEmColunas = consulta('(min-width: 1200px)');
  /** Cabem a lista e o detalhe lado a lado */
  readonly larga = consulta('(min-width: 1440px)');
  /** A lista já abre com o detalhe ao lado */
  readonly muitoLarga = consulta('(min-width: 1600px)');
  /** Cabem duas listas lado a lado */
  readonly duasListas = consulta('(min-width: 1280px)');
}
