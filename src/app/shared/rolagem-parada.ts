import { ConnectedOverlayScrollHandler } from 'primeng/dom';

type Posicao = readonly [x: number, y: number];

const posicaoDe = (alvo: EventTarget): Posicao => {
  if (alvo instanceof Element) return [alvo.scrollLeft, alvo.scrollTop];
  return [window.scrollX, window.scrollY];
};

let instalado = false;

/**
 * O PrimeNG fecha lista, menu e balão quando uma caixa em volta rola. Do Safari 27 em diante, com a
 * ancoragem de rolagem, o navegador avisa "rolou" só porque a lista abriu, com a caixa no mesmo lugar,
 * e ela se fechava sozinha. Aqui só vale rolagem que mudou de posição.
 */
export function ignorarRolagemParada(): void {
  if (instalado) return;
  instalado = true;
  const prototipo = ConnectedOverlayScrollHandler.prototype;
  const ligar = prototipo.bindScrollListener;
  const posicoes = new WeakMap<ConnectedOverlayScrollHandler, Map<EventTarget, Posicao>>();

  prototipo.bindScrollListener = function (this: ConnectedOverlayScrollHandler) {
    if (!posicoes.has(this)) {
      const avisar = this.listener;
      // O mesmo ouvinte vale até o fim: é por ele que o PrimeNG se desliga da caixa
      this.listener = (evento: Event) => {
        const alvo = evento.currentTarget!;
        const antes = posicoes.get(this)?.get(alvo);
        const agora = posicaoDe(alvo);
        if (antes && antes[0] === agora[0] && antes[1] === agora[1]) return;
        posicoes.get(this)?.set(alvo, agora);
        avisar(evento);
      };
    }
    ligar.call(this);
    posicoes.set(this, new Map([...this.scrollableParents].map((caixa) => [caixa, posicaoDe(caixa)])));
  };
}
