import { describe, expect, it } from 'vitest';
import { achaPorTag, limparTags, tagsUsadas, temTodas } from './tags';

describe('tags', () => {
  it('limpa espaços e junta as que só diferem em caixa ou acento, ficando a primeira', () => {
    expect(limparTags(['  Cidade   X ', 'cidade x', 'Vilão', 'vilao', '   ']).tags).toEqual(['Cidade X', 'Vilão']);
  });

  it('a de mais de 40 letras e a 21ª não entram, com a mensagem do servidor', () => {
    expect(limparTags(['a'.repeat(41), 'ok'])).toEqual({ tags: ['ok'], erro: 'Cada tag pode ter no máximo 40 caracteres.' });
    const vinte = Array.from({ length: 20 }, (_, i) => `t${i}`);
    expect(limparTags(vinte)).toEqual({ tags: vinte, erro: '' });
    expect(limparTags([...vinte, 'mais'])).toEqual({ tags: vinte, erro: 'Use no máximo 20 tags.' });
  });

  it('usadas: sem repetir, das mais usadas para as menos e depois por nome', () => {
    expect(
      tagsUsadas([{ tags: ['Porto', 'Cidade X'] }, { tags: ['cidade x', 'Águia'] }, { tags: null }, {}]),
    ).toEqual(['Cidade X', 'Águia', 'Porto']);
  });

  it('temTodas e achaPorTag ignoram caixa e acento', () => {
    const npc = { tags: ['Cidade X', 'Vilão'] };
    expect(temTodas(npc, ['cidade x', 'vilao'])).toBe(true);
    expect(temTodas(npc, ['cidade x', 'porto'])).toBe(false);
    expect(temTodas({}, [])).toBe(true);
    expect(achaPorTag(npc, 'VILA')).toBe(true);
    expect(achaPorTag(npc, 'porto')).toBe(false);
    expect(achaPorTag({ tags: null }, 'x')).toBe(false);
  });
});
