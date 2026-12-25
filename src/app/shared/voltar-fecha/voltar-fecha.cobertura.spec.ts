/**
 * Diálogo, menu ou lista nova sem VOLTAR_FECHA no componente volta a deixar o "voltar" do celular sair da tela.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const raiz = resolve(__dirname, '../..');
/** Também cobrem a tela, mas ainda não têm diretiva: quem for usar cria a dela antes */
const SEM_DIRETIVA =
  /<p-(datepicker|datePicker|calendar|contextmenu|contextMenu|tieredmenu|tieredMenu|splitbutton|splitButton|treeselect|treeSelect|cascadeselect|cascadeSelect|confirmpopup|confirmPopup)[\s/>]/;

const SOBREPOSICAO =
  /<p-(dialog|drawer|confirmDialog|confirmdialog|confirm-dialog|menu|popover|select|multiselect|multiSelect|autocomplete|autoComplete|colorpicker|colorPicker|paginator)[\s/>]|\[paginator\]=/;

const telas = () =>
  (readdirSync(raiz, { recursive: true }) as string[])
    .filter((nome) => nome.endsWith('.ts') && !nome.endsWith('.spec.ts') && !nome.startsWith('shared/voltar-fecha'))
    .map((nome) => {
      const caminho = join(raiz, nome);
      const html = caminho.replace(/\.ts$/, '.html');
      const codigo = readFileSync(caminho, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      return { nome, codigo, tela: codigo + (existsSync(html) ? readFileSync(html, 'utf8') : '') };
    });

describe('Voltar do celular: cobertura', () => {
  it('toda tela com diálogo, gaveta, confirmação, menu ou lista importa VOLTAR_FECHA', () => {
    const faltando = telas()
      .filter(({ codigo, tela }) => SOBREPOSICAO.test(tela) && !/imports:\s*\[\s*VOLTAR_FECHA\b/.test(codigo))
      .map(({ nome }) => nome);

    expect(faltando).toEqual([]);
  });

  it('nenhuma tela usa um componente que o voltar ainda não fecha', () => {
    expect(telas().filter(({ tela }) => SEM_DIRETIVA.test(tela)).map(({ nome }) => nome)).toEqual([]);
  });
});
