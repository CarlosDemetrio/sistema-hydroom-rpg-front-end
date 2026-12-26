/** O que a pessoa lê sai do antes e depois do servidor: só o que mudou, sem inventar mudança. */
import { describe, expect, it } from 'vitest';
import { PropostaIa, RegistroProposta } from '@core/models/proposta-ia.model';
import { agrupar, frase } from './comparar-proposta';

const reg = (tipo: string, nome: string, dados: Record<string, unknown> | null): RegistroProposta => ({ tipo, nome, dados });
const comparar = (tipo: string, antes: Record<string, unknown> | null, depois: Record<string, unknown>) =>
  agrupar({ antes: [reg(tipo, 'X', antes)], depois: [reg(tipo, 'X', depois)] })[0].mudancas[0];

describe('comparar proposta', () => {
  it('mostra só os campos alterados, com o valor em português', () => {
    const m = comparar('VANTAGEM',
      { nome: 'X', nivelMaximo: 3, tipoVantagem: 'VANTAGEM', permiteEscolhaJogador: false, descricao: null, ordemExibicao: 1 },
      { nome: 'X', nivelMaximo: 5, tipoVantagem: 'INSOLITUS', permiteEscolhaJogador: true, descricao: 'Voa', ordemExibicao: 1 });

    expect(m.campos.map((c) => [c.rotulo, c.antes, c.depois])).toEqual([
      ['Nível máximo', '3', '5'], ['Tipo', 'Vantagem', 'Insólitus'], ['Jogador pode escolher', 'Não', 'Sim'], ['Descrição', 'vazio', 'Voa'],
    ]);
  });

  it('lista diz só o que sai e o que entra; ordem trocada não é mudança', () => {
    const forca = { tipoEfeito: 'BONUS_ATRIBUTO', atributoNome: 'Força', valorFixo: 2, formula: null };
    const vida = { tipoEfeito: 'BONUS_VIDA', atributoNome: null, valorFixo: 10, formula: null };
    expect(comparar('ITEM', { efeitos: [forca, vida] }, { efeitos: [vida, forca] }).campos).toEqual([]);

    const [efeitos] = comparar('ITEM', { efeitos: [forca, vida] }, { efeitos: [vida, { ...forca, valorFixo: 3 }] }).campos;
    expect(efeitos.lista).toEqual({
      sai: ['Bônus em atributo, Força, valor fixo 2'], entra: ['Bônus em atributo, Força, valor fixo 3'],
    });
  });

  it('efeito de carga máxima sai com o rótulo da tela', () => {
    const carga = { tipoEfeito: 'BONUS_CARGA', valorFixo: 20 };
    const [efeitos] = comparar('ITEM', { efeitos: [] }, { efeitos: [carga] }).campos;
    expect(efeitos.lista?.entra).toEqual(['Carga máxima (kg), valor fixo 20']);
  });

  it('texto do Mestre igual a um código não é traduzido', () => {
    const [nome] = comparar('ITEM', { descricao: 'a' }, { descricao: 'ARMA' }).campos;
    expect(nome.depois).toBe('ARMA');
  });

  it('registro novo mostra o preenchido; renomeado diz o nome antigo; excluído fica de fora', () => {
    const grupos = agrupar({
      antes: [reg('RACA', 'Elfo', null), reg('ATRIBUTO', 'Força', { nome: 'Força' }), reg('ITEM', 'Faca', { nome: 'Faca' })],
      depois: [reg('RACA', 'Elfo', { nome: 'Elfo', descricao: 'Alto', classesPermitidas: [], aparencia: { idadeMax: 900, idadeMin: null } }),
        reg('ATRIBUTO', 'Vigor', { nome: 'Vigor' }), reg('ITEM', 'Faca', null)],
    });
    expect(grupos.map((g) => g.titulo)).toEqual(['Atributos', 'Raças']);
    expect(grupos[0].mudancas[0]).toMatchObject({ nome: 'Vigor', nomeAntes: 'Força', novo: false });
    expect(grupos[1].mudancas[0].campos.map((c) => [c.rotulo, c.depois])).toEqual([['Descrição', 'Alto'], ['Idade máxima', '900']]);
  });

  it('tipo e campo que o servidor criar depois ainda se leem', () => {
    const [grupo] = agrupar({ antes: [reg('NOVIDADE', 'X', { algoNovo: 1 })], depois: [reg('NOVIDADE', 'X', { algoNovo: 2 })] });
    expect(grupo.titulo).toBe('Outros cadastros');
    expect(grupo.mudancas[0].campos[0].rotulo).toBe('Algo novo');
  });

  const dizer = (p: Partial<PropostaIa>) => {
    const inteira = { antes: [], depois: [], exclusoes: [], fichasAfetadas: 0, status: 'PENDENTE', ...p } as unknown as PropostaIa;
    return frase(inteira, agrupar(inteira));
  };
  const vezes = (n: number, tipo: string, novo = false) => ({
    antes: Array.from({ length: n }, () => reg(tipo, 'X', novo ? null : { a: 1 })),
    depois: Array.from({ length: n }, () => reg(tipo, 'X', { a: 2 })),
  });

  it('a frase usa os números do servidor e acompanha a situação', () => {
    expect(dizer({ ...vezes(12, 'VANTAGEM'), fichasAfetadas: 4 })).toBe('Vai mudar 12 vantagens e recalcular 4 fichas');
    expect(dizer({ ...vezes(1, 'RACA', true), status: 'APLICADA', fichasAfetadas: 1 })).toBe('Criou 1 raça e recalculou 1 ficha');
    expect(dizer({ exclusoes: [{ tipo: 'ITEM', nome: 'a' }, { tipo: 'ITEM', nome: 'b' }], status: 'RECUSADA' })).toBe('Ia excluir 2 itens');
  });
});
