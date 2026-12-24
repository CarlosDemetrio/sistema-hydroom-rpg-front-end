/** Identidade Cereja: tabela única de cores, contraste, letra e botão nativo. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

const tabela = (seletor: RegExp): Record<string, string> => {
  const bloco = seletor.exec(css)![1];
  return Object.fromEntries([...bloco.matchAll(/--app-([a-z-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1], m[2]]));
};
const claro = tabela(/:root \{([^}]*--app-fundo:[^}]*)\}/);
const escuro = tabela(/html\.app-dark \{([^}]*--app-fundo:[^}]*)\}/);

const luminancia = (cor: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(cor.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
};

const PARES: [string, string][] = [
  ['texto', 'fundo'], ['texto', 'cartao'], ['texto', 'apoio'], ['texto', 'linha'],
  ['apagado', 'fundo'], ['apagado', 'cartao'], ['apagado', 'apoio'], ['apagado', 'campo'],
  ['sobre-acao', 'acao'], ['sobre-acao', 'acao-hover'], ['sobre-acao', 'acao-ativa'],
  ['sobre-dano', 'dano'], ['sobre-dano', 'dano-hover'],
  ['perda', 'cartao'], ['perda', 'fundo-perda'], ['sucesso', 'cartao'], ['sucesso', 'fundo-sucesso'],
  ['aviso', 'cartao'], ['aviso', 'fundo-aviso'],
];

describe('Cereja: contraste de texto', () => {
  it.each([['claro', claro], ['escuro', escuro]] as const)('no %s, todo par de texto tem 4,5:1', (_nome, cores) => {
    for (const [frente, fundo] of PARES) {
      expect(contraste(cores[frente], cores[fundo]), `${frente} sobre ${fundo}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('latão não vira cor de texto pelas classes globais', () => {
    expect(css).toMatch(/\.text-primary \{\s*color: var\(--app-texto\)/);
    expect(css).not.toMatch(/(?<![-\w])color: var\(--app-primary\)/);
  });

  it('nada de azul do tema antigo', () => {
    expect(css).not.toMatch(/14, 165, 233|#(0ea5e9|0284c7|0369a1|f0f9ff|e0f2fe|bae6fd)/i);
  });
});

describe('Letra', () => {
  it('Archivo vem do próprio app e o texto não desce de 14 px', () => {
    expect(css).toContain("url('/fontes/archivo-400.woff2')");
    expect(css.match(/font-display: swap/g)).toHaveLength(3);
    expect(css).toMatch(/\.text-xs, \.text-sm \{ font-size: 14px !important; \}/);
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
