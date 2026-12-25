import { ConnectedOverlayScrollHandler } from '@openng/optimus-ui/dom';

type Posicao = readonly [x: number, y: number];

const posicaoDe = (alvo: EventTarget): Posicao => {
  if (alvo instanceof Element) return [alvo.scrollLeft, alvo.scrollTop];
  return [window.scrollX, window.scrollY];
};

/** Onde o botão está na página. Só muda ao rolar se ele estiver grudado ou fixo na tela. */
const lugarNaPagina = (botao: Element): Posicao => {
  const { left, top } = botao.getBoundingClientRect();
  return [left + window.scrollX, top + window.scrollY];
};

/**
 * O PrimeNG não ouve a rolagem da janela: preso a um botão do topo grudado, o menu ficava para
 * trás, solto na tela. Fecha só quando o botão sai do lugar na página; quem anda junto com ela
 * leva o menu. No redimensionar vale só a largura: o teclado do celular muda a altura.
 */
function fecharSeSoltar(botao: Element, fechar: (evento: Event) => void): () => void {
  const lugar = lugarNaPagina(botao);
  const largura = window.innerWidth;
  const conferir = (evento: Event) => {
    if (evento.type === 'resize' && window.innerWidth === largura) return;
    const agora = lugarNaPagina(botao);
    if (Math.abs(agora[0] - lugar[0]) > 1 || Math.abs(agora[1] - lugar[1]) > 1) fechar(evento);
  };
  window.addEventListener('scroll', conferir);
  window.addEventListener('resize', conferir);
  return () => {
    window.removeEventListener('scroll', conferir);
    window.removeEventListener('resize', conferir);
  };
}

let instalado = false;

/**
 * O PrimeNG fecha lista, menu e balão quando uma caixa em volta rola. Do Safari 27 em diante, com a
 * ancoragem de rolagem, o navegador avisa "rolou" só porque a lista abriu, com a caixa no mesmo lugar,
 * e ela se fechava sozinha. Aqui só vale rolagem que mudou de posição.
 * A janela, que o PrimeNG não ouve, entra por `fecharSeSoltar`.
 */
export function ignorarRolagemParada(): void {
  if (instalado) return;
  instalado = true;
  const prototipo = ConnectedOverlayScrollHandler.prototype;
  const ligar = prototipo.bindScrollListener;
  const desligar = prototipo.unbindScrollListener;
  const janela = new WeakMap<ConnectedOverlayScrollHandler, () => void>();
  const avisos = new WeakMap<ConnectedOverlayScrollHandler, (evento: Event) => void>();
  const posicoes = new WeakMap<ConnectedOverlayScrollHandler, Map<EventTarget, Posicao>>();

  prototipo.bindScrollListener = function (this: ConnectedOverlayScrollHandler) {
    if (!posicoes.has(this)) {
      const avisar = this.listener;
      avisos.set(this, avisar);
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
    janela.get(this)?.();
    if (this.element instanceof Element) janela.set(this, fecharSeSoltar(this.element, avisos.get(this)!));
  };

  prototipo.unbindScrollListener = function (this: ConnectedOverlayScrollHandler) {
    desligar.call(this);
    janela.get(this)?.();
    janela.delete(this);
  };
}
