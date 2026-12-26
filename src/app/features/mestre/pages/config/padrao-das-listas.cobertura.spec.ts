/** Toda lista de cadastro nasce com detalhe, ajuda no título e busca (PADROES-UI, "Tela de cadastro nova"). */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(process.cwd(), 'src/app/features/mestre/pages/config/configs');
const semComentario = (codigo: string) => codigo.replace(/\/\*[\s\S]*?\*\//g, '');
const telas = readdirSync(raiz)
  .filter((pasta) => pasta.endsWith('-config'))
  .map((pasta) => [pasta, semComentario(readFileSync(join(raiz, pasta, `${pasta}.component.ts`), 'utf8'))] as const);

const daBase = (codigo: string) => codigo.match(/<app-base-config-table(?:"[^"]*"|[^">])*>/)?.[0];
const ehLista = (codigo: string) => !!daBase(codigo) || codigo.includes('<p-table');
const listas = telas.filter(([, codigo]) => ehLista(codigo));
const semO = (tem: (codigo: string) => boolean) => listas.filter(([, codigo]) => !tem(codigo)).map(([pasta]) => pasta);

describe('padrão das listas de configuração', () => {
  // Regras é um formulário. Outra tela aqui é uma lista que este teste deixou de enxergar.
  it('só Regras não é lista', () => {
    expect(telas.filter(([, codigo]) => !ehLista(codigo)).map(([pasta]) => pasta)).toEqual(['regras-config']);
  });

  it('tocar no nome abre o detalhe', () => {
    expect(semO((codigo) => {
      const tabela = daBase(codigo);
      return codigo.includes('<app-detalhe-gaveta') && (tabela
        ? tabela.includes('[comDetalhe]="true"') && tabela.includes('(onDetalhe)=')
        : codigo.includes("'Detalhes de '"));
    })).toEqual([]);
  });

  it('o título tem o "?" com texto próprio', () => {
    const chaves = listas.map(([pasta, codigo]) => {
      const tabela = daBase(codigo);
      const chave = tabela
        ? tabela.match(/\[?ajuda\]?="'?(config\.\w+\.tela)/)?.[1]
        : codigo.match(/<\/h1>\s*<app-ajuda chave="(config\.\w+\.tela)"/)?.[1];
      return [pasta, chave] as const;
    });
    expect(chaves.filter(([, chave]) => !chave).map(([pasta]) => pasta)).toEqual([]);
    expect(new Set(chaves.map(([, chave]) => chave)).size).toBe(listas.length);
  });

  it('dá para buscar', () => {
    expect(semO((codigo) => daBase(codigo)?.includes('(onSearch)=') ?? codigo.includes('Buscar'))).toEqual([]);
  });
});
