import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Perguntas de descarte', () => {
  it('quem pergunta se descarta oferece "Continuar editando"', () => {
    const fora = (readdirSync('src/app', { recursive: true }) as unknown as string[]).filter((arquivo) =>
      /(?<!\.spec)\.ts$/.test(arquivo) && /rejectLabel: 'Continuar'|label: 'Continuar', severity|'Continuar escrevendo'/
        .test(readFileSync(`src/app/${arquivo}`, 'utf8')));
    expect(fora).toEqual([]);
  });
});
