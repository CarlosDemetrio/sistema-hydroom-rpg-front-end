import { describe, expect, it } from 'vitest';

import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import {
  corpoDoPut, fraseDeTodas, habilidadesDaClasse, juntarNomes, nivelRecusado, outrasClasses,
} from './habilidades-da-classe';

const h = (id: number, nome: string, extra: Partial<HabilidadeConfig> = {}) =>
  ({ id, nome, descricao: null, danoEfeito: null, ordemExibicao: id, classeIds: [1], ...extra }) as HabilidadeConfig;

describe('habilidades da classe', () => {
  it('agrupa por nível em ordem, as sem nível no fim, e só conta as de qualquer classe', () => {
    const todas = [
      h(1, 'E', { nivelMinimo: null }), h(2, 'B', { nivelMinimo: 5 }), h(3, 'A', { nivelMinimo: 1 }),
      h(4, 'Livre', { classeIds: [] }), h(5, 'De outra', { classeIds: [2] }),
    ];

    const { grupos, total, deTodas } = habilidadesDaClasse(todas, 1);

    expect(grupos.map((g) => [g.titulo, g.habilidades.map((x) => x.nome)])).toEqual([
      ['Nível 1', ['A']], ['Nível 5', ['B']], ['Sem nível: o Mestre entrega', ['E']],
    ]);
    expect(total).toBe(3);
    expect(deTodas).toBe(1);
  });

  it('diz quantas valem para qualquer classe', () => {
    expect(fraseDeTodas(0)).toBe('');
    expect(fraseDeTodas(1)).toBe('1 habilidade vale para qualquer classe.');
    expect(fraseDeTodas(4)).toBe('4 habilidades valem para qualquer classe.');
  });

  it('nomeia as outras classes, sem as excluídas', () => {
    const nomes = new Map([[1, 'Guerreiro'], [2, 'Tyler'], [3, 'Lignus']]);
    expect(juntarNomes(outrasClasses(h(1, 'A', { classeIds: [1, 2, 99, 3] }), 1, nomes))).toBe('Tyler e Lignus');
    expect(juntarNomes(['Tyler', 'Lignus', 'Mago'])).toBe('Tyler, Lignus e Mago');
  });

  it('o nível da evolução não fica menor que o da anterior', () => {
    const firme = h(1, 'Firme', { nivelMinimo: 3 });
    const quebra = h(2, 'Quebra', { nivelMinimo: 8, evoluiDeId: 1 });
    const todas = [firme, quebra];

    expect(nivelRecusado(quebra, 2, todas)).toContain('evolui de Firme, que chega no nível 3');
    expect(nivelRecusado(firme, 9, todas)).toContain('Quebra evolui desta e chega no nível 8');
    expect(nivelRecusado(quebra, 3, todas)).toBeNull();
    expect(nivelRecusado(firme, null, todas)).toBeNull();
  });

  it('o PUT leva custo, textos, tags, classes e nível', () => {
    const atual = h(1, 'A', {
      custoEssencia: 3, danoEfeito: 'x', descricao: 'd', tags: ['t'], badalares: ['Fogo'],
      classeIds: [1, 2], nivelMinimo: 4, evoluiDeId: 7,
    });

    expect(corpoDoPut(atual, { nivelMinimo: null })).toEqual({
      nome: 'A', descricao: 'd', danoEfeito: 'x', custoEssencia: 3, ordemExibicao: 1, tags: ['t'],
      badalares: ['Fogo'], classeIds: [1, 2], nivelMinimo: 0, evoluiDeId: 7,
    });
    expect(corpoDoPut(atual, { classeIds: [2] }).nivelMinimo).toBe(4);
  });

  it('nunca manda a lista de classes vazia: vazia é qualquer classe', () => {
    expect(() => corpoDoPut(h(1, 'A'), { classeIds: [] })).toThrow();
  });
});
