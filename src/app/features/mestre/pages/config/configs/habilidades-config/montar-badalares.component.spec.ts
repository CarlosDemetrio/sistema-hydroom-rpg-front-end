import { montagem } from './montar-badalares.component';

const ferro = { nome: 'Ferro', custoAtivacao: 2, custoTurno: 1, bonusConcedido: '+1 de defesa', contramedida: 'fogo' };
const vento = { nome: 'Vento', custoAtivacao: 3, custoTurno: null, descricao: 'Empurra.' };

describe('montagem com Badalares', () => {
  it('soma os custos e junta os efeitos', () => {
    expect(montagem([ferro, vento] as never, true)).toEqual({
      nomes: ['Ferro', 'Vento'], custo: 5, porTurno: 1,
      texto: 'Ferro: +1 de defesa · Contramedida: fogo\nVento: Empurra.\nEssência por turno: 1.',
    });
  });

  it('sem essência no jogo o texto não fala dela', () => {
    expect(montagem([ferro] as never, false).texto).toBe('Ferro: +1 de defesa · Contramedida: fogo');
  });
});
