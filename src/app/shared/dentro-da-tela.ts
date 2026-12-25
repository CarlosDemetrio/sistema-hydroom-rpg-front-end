import { DatePicker } from 'primeng/datepicker';
import { Menu } from 'primeng/menu';
import { Overlay } from 'primeng/overlay';
import { Popover } from 'primeng/popover';

/**
 * O PrimeNG mede a janela com a barra de rolagem junto (`innerWidth`): perto da borda direita,
 * menu, lista e balão abriam por baixo dela, cortados. Devolve quanto puxou para dentro.
 */
function puxar(caixa: HTMLElement | null | undefined): number {
  if (!caixa) return 0;
  const { left, right } = caixa.getBoundingClientRect();
  const sobra = Math.min(right - document.documentElement.clientWidth, left);
  if (sobra <= 0) return 0;
  // Só o que o PrimeNG posicionou na página; lista em tela cheia não tem posição
  const atual = parseFloat(caixa.style.insetInlineStart);
  if (Number.isNaN(atual)) return 0;
  caixa.style.insetInlineStart = `${atual - sobra}px`;
  return sobra;
}

/**
 * Ao abrir, a caixa do menu ainda tem altura 0 (cresce com a animação): o PrimeNG mede isso e nunca
 * vira. Aqui vale a altura da lista; sem lugar embaixo e com lugar em cima, abre para cima.
 */
function virar(menu: Menu): void {
  const caixa = menu.container as HTMLElement | undefined;
  const alvo = menu.target as HTMLElement | undefined;
  const altura = (caixa?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
  if (!caixa || !alvo || !altura) return;
  const { top, bottom } = alvo.getBoundingClientRect();
  if (bottom + altura <= document.documentElement.clientHeight || altura > top) return;
  caixa.style.top = `${top + window.scrollY - altura}px`;
  caixa.style.transformOrigin = 'bottom';
  caixa.style.marginTop = 'calc(var(--p-anchor-gutter, 2px) * -1)';
}

/** Roda `depois` logo após o método do PrimeNG que posiciona a caixa */
function depoisDe<T>(prototipo: T, metodo: keyof T, depois: (quem: T) => void): void {
  const original = prototipo[metodo] as (...args: unknown[]) => void;
  prototipo[metodo] = function (this: T, ...args: unknown[]) {
    original.apply(this, args);
    depois(this);
  } as T[keyof T];
}

/**
 * O PrimeNG põe o foco na lista do menu deixando o navegador rolar. Sob o topo grudado, a página
 * andava uns pontos só por abrir o menu, e o botão saía de onde ele foi posto.
 */
function focarSemRolar(menu: Menu): void {
  const lista = menu.listViewChild()?.nativeElement as HTMLElement | undefined;
  if (lista) lista.focus = (opcoes) => HTMLElement.prototype.focus.call(lista, { ...opcoes, preventScroll: true });
}

let instalado = false;

export function manterDentroDaTela(): void {
  if (instalado) return;
  instalado = true;
  const abrir = Menu.prototype.onOverlayBeforeEnter;
  Menu.prototype.onOverlayBeforeEnter = function (this: Menu, ...args) {
    focarSemRolar(this);
    abrir.apply(this, args);
  };
  depoisDe(Menu.prototype, 'onOverlayBeforeEnter', (menu) => {
    puxar(menu.container as HTMLElement);
    virar(menu);
  });
  depoisDe(Overlay.prototype, 'alignOverlay', (lista) => puxar(lista.overlayEl as HTMLElement));
  depoisDe(DatePicker.prototype, 'alignOverlay', (data) => puxar(data.overlay as HTMLElement));
  depoisDe(Popover.prototype, 'align', (balao) => {
    const caixa = balao.container as HTMLElement | null;
    const puxado = puxar(caixa);
    if (!caixa || !puxado) return;
    // A seta continua apontando para o botão
    const seta = '--p-popover-arrow-left';
    caixa.style.setProperty(seta, `${(parseFloat(caixa.style.getPropertyValue(seta)) || 0) + puxado}px`);
  });
}
