/** Botão nativo na letra do app, e nenhuma cor própria no CSS global. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

describe('styles.css', () => {
  it('não pinta o PrimeNG nem traz cor própria além do texto sobre vermelho', () => {
    expect(css.match(/#[0-9a-fA-F]{3,6}\b/g)).toEqual(['#ffffff']);
    const regrasDoPrimeNg = [...css.matchAll(/(?:^|\n)\s*\.p-[^{}]*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(regrasDoPrimeNg.join()).not.toMatch(/(?<![-\w])(background|color|box-shadow|font-weight)\s*:/);
  });
});

describe('Botão nativo', () => {
  const regra = /:where\(button:not\(([^)]*)\)\)\s*\{([^}]*)\}/.exec(css);

  it('herda família, tamanho e altura de linha com especificidade zero', () => {
    for (const propriedade of ['font-family', 'font-size', 'line-height']) {
      expect(regra?.[2]).toContain(`${propriedade}: inherit`);
    }
  });

  it('não alcança os botões do PrimeNG', () => {
    for (const classe of ['p-button', 'p-datepicker', 'p-paginator', 'p-inputnumber']) {
      expect(regra?.[1]).toContain(`[class*='${classe}']`);
    }
  });
});

describe('Select digitável', () => {
  it('o campo de escrever herda a letra do app (o PrimeNG não define)', () => {
    expect(css).toMatch(/input\.p-select-label\s*\{[^}]*font-family:\s*inherit/);
  });
});
