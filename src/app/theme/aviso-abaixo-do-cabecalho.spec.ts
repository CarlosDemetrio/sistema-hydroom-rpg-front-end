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

  /** Regras de um seletor dentro das @media, na ordem do arquivo */
  const naMedia = (seletor: string) => {
    const folha = document.createElement('style');
    folha.textContent = css;
    document.head.append(folha);
    const achadas = [...folha.sheet!.cssRules].flatMap((m) =>
      m instanceof CSSMediaRule
        ? [...m.cssRules]
            .filter((r) => (r as CSSStyleRule).selectorText?.split(/,\s*/).includes(seletor))
            .map((r) => ({ media: m.media.mediaText, texto: r.cssText }))
        : [],
    );
    folha.remove();
    return achadas;
  };

  it('em janela estreita com mouse, a área vazia não segura o clique e o aviso continua clicável', () => {
    const estreita = '(max-width: 767px), (pointer: coarse)';
    expect(naMedia('.p-toast').find((r) => r.media === estreita)?.texto).toContain('pointer-events: none');
    const aviso = naMedia('.p-toast-message');
    expect(aviso[0]).toEqual({ media: estreita, texto: expect.stringContaining('pointer-events: auto') });
    // No toque continua valendo a regra de antes, que vem depois: só o X responde
    expect(aviso.at(-1)).toEqual({ media: '(pointer: coarse)', texto: expect.stringContaining('pointer-events: none') });
  });

  it('no toque, todo botão dentro do aviso responde, e o resto deixa o toque passar', () => {
    const toque = '(pointer: coarse)';
    const botao = naMedia('.p-toast button').find((r) => r.media === toque);
    expect(botao?.texto).toContain('pointer-events: auto');
    expect(naMedia('.p-toast-message').at(-1)?.texto).toContain('pointer-events: none');
  });

  it('com "Sair" e "Salvar" no topo, o aviso fica à esquerda deles', () => {
    const [regra] = naMedia('body:has(.salvar-no-topo) .p-toast.p-toast-top-right');
    expect(regra.media).toBe('(min-width: 768px)');
    expect(regra.texto).toContain('right: 14rem !important');
  });
});
