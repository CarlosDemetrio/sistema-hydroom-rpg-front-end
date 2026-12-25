/** No computador o aviso começava no topo e cobria o seletor de jogo. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Aviso abaixo do cabeçalho', () => {
  const css = readFileSync(resolve(__dirname, '../../styles.css'), 'utf8');

  it('vale em qualquer largura, e no celular mantém a folga do entalhe', () => {
    const folha = document.createElement('style');
    folha.textContent = css;
    document.head.append(folha);
    // Só as regras soltas: as de dentro de @media não valem para o computador
    const regra = [...folha.sheet!.cssRules]
      .find((r) => (r as CSSStyleRule).selectorText === '.p-toast.p-toast-top-right');
    folha.remove();

    expect(regra?.cssText).toContain('calc(88px + env(safe-area-inset-top))');
    expect(regra?.cssText).toContain('!important');
  });
});
