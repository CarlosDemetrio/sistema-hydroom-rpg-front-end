import { paginar } from './paginar';

/** jsdom não mede nada: a altura de cada nó vem de data-h, e a folha tem 100 */
const FOLHA = 100;
function altura(no: Element): number {
  const propria = Number((no as HTMLElement).dataset['h'] ?? 0);
  return propria + [...no.children].reduce((soma, filho) => soma + altura(filho), 0);
}

function repartir(html: string) {
  const molde = document.createElement('div');
  molde.innerHTML = html;
  const bancada = document.createElement('div');
  document.body.append(bancada);
  const folhas = paginar(molde, bancada, (primeira) => {
    const folha = document.createElement('article');
    folha.innerHTML = `<header>${primeira ? 'capa' : 'curta'}</header><div data-corpo></div><span data-numero></span>`;
    return folha;
  });
  bancada.remove();
  return folhas.map((f) => f.querySelector('[data-corpo]')!);
}

const secao = (titulo: string, linhas: string, extra = '') =>
  `<section ${extra}><h2 data-h="10">${titulo}</h2><ul data-linhas>${linhas}</ul></section>`;
const linhas = (n: number, h = 20) => Array.from({ length: n }, (_, i) => `<li data-h="${h}">${i + 1}</li>`).join('');

describe('(FE-200) paginar', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return altura(this); });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(FOLHA);
  });
  afterEach(() => vi.restoreAllMocks());

  const itens = (corpo: Element) => [...corpo.querySelectorAll('li')].map((li) => li.textContent);

  it('o que cabe fica numa folha só', () => {
    expect(repartir(secao('Bônus', linhas(4)))).toHaveLength(1);
  });

  it('seção longa continua com o título repetido, sem perder nem repetir linha', () => {
    const folhas = repartir(secao('Bônus', linhas(10)));
    expect(folhas.map((f) => f.querySelector('h2')!.textContent)).toEqual(['Bônus', 'Bônus continuação', 'Bônus continuação']);
    expect(folhas.flatMap(itens)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });

  it('tabela longa repete o cabeçalho', () => {
    const folhas = repartir(`<section><h2 data-h="10">Itens</h2><table><thead><tr><th data-h="10">Item</th></tr></thead>
      <tbody data-linhas>${Array.from({ length: 6 }, () => '<tr data-h="20"><td>x</td></tr>').join('')}</tbody></table></section>`);
    expect(folhas.map((f) => f.querySelectorAll('th').length)).toEqual([1, 1]);
  });

  it('título não fica sozinho no pé da folha', () => {
    const folhas = repartir(secao('A', linhas(1, 75)) + secao('B', linhas(2)));
    expect(folhas).toHaveLength(2);
    expect(folhas[0].textContent).not.toContain('B');
    expect(folhas[1].querySelector('h2')!.textContent).toBe('B');
  });

  it('subtítulo vai com a primeira linha dele e se repete na continuação', () => {
    const folhas = repartir(secao('Aptidões', `${linhas(3)}<li data-h="20" data-prende>Mentais</li>${linhas(5)}`));
    expect(folhas.map(itens)).toEqual([['1', '2', '3'], ['Mentais', '1', '2', '3'], ['Mentais', '4', '5']]);
  });

  it('a segunda parte sai da folha de jogar, mas não abre outra se ela já passou para a seguinte', () => {
    const jogar = (n: number) => secao('Armas', linhas(n));
    const resto = secao('Aptidões', linhas(1), 'data-nova-folha');
    expect(repartir(jogar(2) + resto)).toHaveLength(2);
    expect(repartir(jogar(5) + resto)).toHaveLength(2);
  });

  it('anotações da ficha vazia nunca somem: sem espaço, abrem outra folha', () => {
    // Folha de 300 px: cabem linhas quando ela está vazia, e não quando já está cheia
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const cheia = this.dataset['corpo'] === undefined && !!this.previousElementSibling;
      return { bottom: this.dataset['corpo'] !== undefined ? 300 : cheia ? 290 : 20 } as DOMRect;
    });
    const anotar = (quando: string) => `<section data-preenche="${quando}"><h2>Anotações</h2></section>`;
    expect(repartir(secao('História', linhas(3)) + anotar(''))).toHaveLength(1);
    const folhas = repartir(secao('História', linhas(3)) + anotar('sempre'));
    expect(folhas).toHaveLength(2);
    expect(folhas[1].querySelectorAll('section > div').length).toBeGreaterThan(3);
  });

  it('linha maior que a folha, sem texto para partir, não trava', () => {
    const folhas = repartir(secao('X', '<li data-h="500" data-parte-se></li><li data-h="20">fim</li>'));
    expect(folhas.at(-1)!.textContent).toContain('fim');
  });

  describe('(FE-249) só na Completa', () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return altura(this); });
    });

    it('bloco inteiro que não coube vai todo para a próxima; sem a marca, parte-se', () => {
      const antes = secao('A', linhas(2));
      expect(repartir(antes + secao('B', linhas(3), 'data-inteiro')).map((f) => itens(f).length)).toEqual([2, 3]);
      expect(repartir(antes + secao('B', linhas(3))).map((f) => itens(f).length)).toEqual([4, 1]);
    });

    it('com "metade", só muda de folha se menos da metade couber', () => {
      const depoisDe = (n: number) => repartir(secao('A', linhas(n)) + secao('B', linhas(3), 'data-inteiro="metade"')).map((f) => itens(f).length);
      expect(depoisDe(2)).toEqual([4, 1]);
      expect(depoisDe(3)).toEqual([3, 3]);
    });

    it('bloco inteiro maior que a folha ainda se parte, sem perder linha', () => {
      expect(repartir(secao('B', linhas(7), 'data-inteiro')).flatMap(itens)).toHaveLength(7);
    });

    it('linhas em branco crescem até o pé da folha, sem abrir outra', () => {
      const folhas = repartir('<section><h2 data-h="10">Itens</h2><ul data-linhas data-cresce><li data-h="20"></li></ul></section>');
      expect(folhas.map((f) => itens(f).length)).toEqual([4]);
    });
  });
});
