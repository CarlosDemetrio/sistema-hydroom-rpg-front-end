import { afterEach, describe, expect, it } from 'vitest';
import { Agrupamento, agruparPorTag, ehGrupo } from './agrupar';

const porto = { nome: 'A', tags: ['porto', 'Águia'] };
const cais = { nome: 'B', tags: ['Porto'] };
const solto = { nome: 'C', tags: [] as string[] };
const resumo = (lista: ReturnType<Agrupamento['linhas']>) =>
  lista.map((l) => (ehGrupo(l) ? `${l.grupoTag} (${l.quantidade})` : (l as { nome: string }).nome));

describe('agrupar por tag', () => {
  afterEach(() => localStorage.clear());

  it('ordem alfabética sem caixa nem acento, "Sem tag" por último, e quem tem duas aparece nas duas', () => {
    const grupos = agruparPorTag([solto, porto, cais, { nome: 'D', tags: ['zinco'] }]);
    expect(grupos.map((g) => [g.nome, g.itens.map((i) => i.nome)])).toEqual([
      ['Águia', ['A']],
      ['porto', ['A', 'B']],
      ['zinco', ['D']],
      ['Sem tag', ['C']],
    ]);
  });

  it('intercala cabeçalhos e registros; fechar um grupo esconde só os dele', () => {
    const a = new Agrupamento('teste');
    expect(resumo(a.linhas([porto, cais, solto]))).toEqual(['Águia (1)', 'A', 'porto (2)', 'A', 'B', 'Sem tag (1)', 'C']);
    a.alternar('porto');
    expect(resumo(a.linhas([porto, cais, solto]))).toEqual(['Águia (1)', 'A', 'porto (2)', 'Sem tag (1)', 'C']);
  });

  it('a escolha de ligar fica lembrada por lista', () => {
    new Agrupamento('npcs').ligar(true);
    expect(new Agrupamento('npcs').ligado()).toBe(true);
    expect(new Agrupamento('itens').ligado()).toBe(false);
    new Agrupamento('npcs').ligar(false);
    expect(new Agrupamento('npcs').ligado()).toBe(false);
  });
});
