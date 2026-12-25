/**
 * Diálogo, menu ou lista nova sem VOLTAR_FECHA no componente volta a deixar o "voltar" do celular sair da tela.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const raiz = resolve(__dirname, '../..');
const SOBREPOSICAO =
  /<p-(dialog|drawer|confirmDialog|confirmdialog|confirm-dialog|menu|popover|select|multiselect|multiSelect|autocomplete|autoComplete|colorpicker|colorPicker|paginator)[\s/>]|\[paginator\]=/;

describe('Voltar do celular: cobertura', () => {
  it('toda tela com diálogo, gaveta, confirmação, menu ou lista importa VOLTAR_FECHA', () => {
    const faltando = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((nome) => nome.endsWith('.ts') && !nome.endsWith('.spec.ts') && !nome.startsWith('shared/voltar-fecha'))
      .filter((nome) => {
        const caminho = join(raiz, nome);
        const html = caminho.replace(/\.ts$/, '.html');
        const codigo = readFileSync(caminho, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        const tela = codigo + (existsSync(html) ? readFileSync(html, 'utf8') : '');
        return SOBREPOSICAO.test(tela) && !/imports:\s*\[\s*VOLTAR_FECHA\b/.test(codigo);
      });

    expect(faltando).toEqual([]);
  });
});
