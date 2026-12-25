import { afterEach, describe, expect, it, vi } from 'vitest';
import { Agrupamento, agruparPorTag, ehGrupo, registrosNaTela, trilhaDaLinha } from './agrupar';

const porto = { nome: 'A', tags: ['porto', 'Águia'] };
const cais = { nome: 'B', tags: ['Porto'] };
const solto = { nome: 'C', tags: [] as string[] };
const resumo = (lista: ReturnType<Agrupamento['linhas']>) =>
  lista.map((l) => (ehGrupo(l) ? `${l.grupoTag} (${l.quantidade})` : (l as { nome: string }).nome));

describe('agrupar por tag', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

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
    const a = new Agrupamento('teste', () => '1:10');
    expect(resumo(a.linhas([porto, cais, solto]))).toEqual(['Águia (1)', 'A', 'porto (2)', 'A', 'B', 'Sem tag (1)', 'C']);
    a.alternar('porto');
    expect(resumo(a.linhas([porto, cais, solto]))).toEqual(['Águia (1)', 'A', 'porto (2)', 'Sem tag (1)', 'C']);
  });

  it('a escolha de ligar fica lembrada por lista', () => {
    const de = (lista: string) => new Agrupamento(lista, () => '1:10');
    de('npcs').ligar(true);
    expect(de('npcs').ligado()).toBe(true);
    expect(de('itens').ligado()).toBe(false);
    de('npcs').ligar(false);
    expect(de('npcs').ligado()).toBe(false);
  });

  it('uma conta não herda a escolha da outra, nem um jogo a do outro', () => {
    new Agrupamento('npcs', () => '1:10').ligar(true);
    expect(new Agrupamento('npcs', () => '2:10').ligado()).toBe(false);
    expect(new Agrupamento('npcs', () => '1:11').ligado()).toBe(false);
    expect(new Agrupamento('npcs', () => '1:10').ligado()).toBe(true);
  });

  it('armazenamento bloqueado não derruba a tela, e o botão segue valendo', () => {
    const bloqueado = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: bloqueado, setItem: bloqueado });
    const a = new Agrupamento('npcs', () => '1:10');
    expect(a.ligado()).toBe(false);
    a.ligar(true);
    expect(a.ligado()).toBe(true);
  });

  it('cada linha tem chave própria, mesmo o registro que está em dois grupos, e ela não muda ao fechar', () => {
    const a = new Agrupamento('teste', () => '1:10');
    const registros = [{ id: 1, ...porto }, { id: 2, ...cais }];
    const chaves = () => a.linhas(registros).map((l) => trilhaDaLinha(0, l));
    const antes = chaves();
    expect(new Set(antes).size).toBe(antes.length);
    a.alternar('porto');
    expect(antes).toEqual(expect.arrayContaining(chaves()));
  });
});

describe('registros na tela, agrupada', () => {
  it('deixa de fora os cabeçalhos e conta uma vez quem está em dois grupos, na ordem mostrada', () => {
    const linhas = new Agrupamento('x', () => '1').linhas([
      { id: 1, nome: 'A', tags: ['porto', 'Águia'] },
      { id: 2, nome: 'B', tags: ['porto'] },
      { id: 3, nome: 'C', tags: [] },
    ]);
    expect(registrosNaTela(linhas).map((r) => (r as { id: number }).id)).toEqual([1, 2, 3]);
  });
});
