import { describe, expect, it } from 'vitest';

import { preencher } from './ajuda.component';
import { AJUDA, AjudaTexto } from './ajuda.textos';

const itens = Object.entries(AJUDA) as [string, AjudaTexto][];

describe('AJUDA', () => {
  it('cada texto tem no máximo 3 frases', () => {
    const longos = itens.filter(([, item]) => item.texto.split(/[.!?](?=\s|$)/).filter(Boolean).length > 3);

    expect(longos.map(([chave]) => chave)).toEqual([]);
  });

  it('sem nenhum valor do jogo, título e texto continuam inteiros', () => {
    const furados = itens.filter(([, item]) =>
      [item.titulo, item.texto].some((modelo) => /\{(?!\w+\|)/.test(modelo)),
    );

    expect(furados.map(([chave]) => chave)).toEqual([]);
    for (const [, item] of itens) {
      expect(preencher(item.texto, {})).not.toMatch(/[{}]|undefined|null|[⚠⏳]/);
    }
  });
});
