/** FE-24 A: fundo claro neutro e botão nativo com a fonte do app. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CustomPreset } from './custom-preset';
import { LIGHT_THEME } from './theme-colors';

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
const temaClaro = css.slice(css.indexOf(':root {'), css.indexOf('.app-dark {'));
const variavel = (nome: string) => new RegExp(`${nome}:\\s*([^;]+);`).exec(temaClaro)![1].trim();
/** Cinza: os três canais quase iguais */
const neutra = (cor: string) => {
  const canais = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  return Math.max(...canais) - Math.min(...canais) <= 8;
};

describe('Tema claro neutro', () => {
  it('o fundo é uma cor sólida cinza, diferente do cartão branco', () => {
    for (const fundo of [variavel('--app-bg-gradient'), LIGHT_THEME.background]) {
      expect(fundo).toMatch(/^#[0-9a-f]{6}$/);
      expect(neutra(fundo)).toBe(true);
      expect(fundo).not.toBe('#ffffff');
    }
  });

  it('sombras de cartão e fundos de destaque não puxam para o azul', () => {
    for (const nome of ['--app-shadow-card', '--app-shadow-hover', '--app-gradient-reverse']) {
      expect(variavel(nome), nome).not.toMatch(/14, 165, 233|#(f0f9ff|e0f2fe|bae6fd)/);
    }
    const destaque = (CustomPreset.semantic as never as {
      colorScheme: { light: { highlight: Record<string, string> } };
    }).colorScheme.light.highlight;
    expect(destaque['background']).toBe('{zinc.100}');
    expect(destaque['focusBackground']).toBe('{zinc.200}');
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
