import { describe, expect, it } from 'vitest';

import { detalheCompanheiroModelo } from './detalhe-companheiro-modelo';

describe('detalheCompanheiroModelo', () => {
  it('atributos na ordem do jogo, com o que cresce por nível', () => {
    const modelo = {
      id: 1, jogoId: 1, nome: 'Lobo', descricao: 'Caça em bando', ordemExibicao: 1,
      valoresAtributo: [
        { atributoId: 2, atributoNome: 'Vigor', atributoAbreviacao: 'VIG', valorBase: 5, porNivel: 0 },
        { atributoId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', valorBase: 6, porNivel: 2 },
      ],
    };
    const tela = { atributos: [{ id: 1, nome: 'Força' }, { id: 2, nome: 'Vigor' }] };

    const detalhe = detalheCompanheiroModelo(modelo, { tela } as never);

    expect(JSON.stringify(detalhe)).toContain('Caça em bando');
    expect(JSON.stringify(detalhe)).toMatch(/Força: 6 \(\+2 por nível\).*Vigor: 5"/);
  });
});
