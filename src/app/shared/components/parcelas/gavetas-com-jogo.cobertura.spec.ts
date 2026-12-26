/**
 * Gaveta de número sem `jogoId` fica sem o "Rolar", e nada mais acusa: nem o build nem os outros testes.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const raiz = resolve(__dirname, '../../..');
/** A tag de abertura inteira; um ">" dentro de aspas não a encerra */
const GAVETA = /<app-(?:gaveta-da-conta|gaveta-de-testes|conta-com-dado)(?![\w-])(?:"[^"]*"|'[^']*'|[^>"'])*>/g;

const usos = () =>
  (readdirSync(raiz, { recursive: true }) as string[])
    .filter((nome) => nome.endsWith('.ts') && !nome.endsWith('.spec.ts'))
    .flatMap((nome) => {
      const caminho = join(raiz, nome);
      const html = caminho.replace(/\.ts$/, '.html');
      const tela = readFileSync(caminho, 'utf8') + (existsSync(html) ? readFileSync(html, 'utf8') : '');
      return (tela.match(GAVETA) ?? []).map((tag) => ({ nome, tag }));
    });

describe('Rolar na gaveta: cobertura', () => {
  it('toda gaveta de número recebe o jogo da ficha', () => {
    const todos = usos();
    // as três abas da ficha, para o teste não passar por não achar nada
    for (const aba of ['resumo', 'sessao', 'aptidoes']) {
      expect(todos.some(({ nome }) => nome.endsWith(`ficha-${aba}-tab.component.ts`))).toBe(true);
    }

    expect(todos.filter(({ tag }) => !/\s\[?jogoId\]?=/.test(tag)).map(({ nome }) => nome)).toEqual([]);
  });

  it('(FE-171) toda gaveta das telas do Mestre leva do número à regra', () => {
    const doMestre = usos().filter(({ nome }) => nome.startsWith('features/mestre/'));

    expect(doMestre).toHaveLength(3);
    expect(doMestre.filter(({ tag }) => !tag.includes('[comLigacao]="bonus.comLigacao()"')).map(({ nome }) => nome)).toEqual([]);
  });
});
