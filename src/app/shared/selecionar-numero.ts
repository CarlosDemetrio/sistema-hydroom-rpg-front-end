const NUMERICO =
  'p-inputnumber input, p-inputNumber input, p-input-number input, input[type="number"], ' +
  'input[inputmode="numeric"], input[inputmode="decimal"]';
const MAIS_E_MENOS = '.p-inputnumber-button';

/**
 * Todo campo de número ganha o foco com o conteúdo selecionado: o que se digita substitui o que
 * estava escrito, em vez de se juntar a ele. O toque que foca o campo (ou o primeiro num campo
 * focado por código) mantém a seleção; o seguinte põe o cursor onde a pessoa quer. Vale para o app
 * inteiro (ligado no componente raiz).
 */
export function selecionarNumeroAoFocar(documento: Document): () => void {
  /** O último toque foi em mais ou menos: o foco que vem a seguir é do PrimeNG, não da pessoa */
  let botao: 'toque' | 'mouse' | null = null;
  /** Campo já focado e todo selecionado no momento do toque: é o segundo toque */
  let segundo: HTMLInputElement | null = null;
  /** Focado sem toque nem clique nele (o diálogo abriu assim): a pessoa ainda não o tocou */
  let intocado: HTMLInputElement | null = null;
  /** Esse primeiro toque, à espera do clique para selecionar de novo */
  let primeiro: HTMLInputElement | null = null;
  let apertado: EventTarget | null = null;

  const apertou = (evento: PointerEvent) => {
    const noBotao = (evento.target as Element).closest?.(MAIS_E_MENOS);
    botao = noBotao ? (evento.pointerType === 'mouse' ? 'mouse' : 'toque') : null;
    const campo = evento.target as HTMLInputElement;
    apertado = campo;
    primeiro = campo === intocado ? campo : null;
    intocado = null;
    segundo =
      !primeiro && evento.pointerType !== 'mouse' && campo === documento.activeElement && campo.matches(NUMERICO) &&
      campo.selectionStart === 0 && campo.selectionEnd === campo.value.length
        ? campo
        : null;
  };
  // No toque o Chrome mantém a seleção no segundo toque; o mouse já posiciona sozinho
  const clicou = (evento: MouseEvent) => {
    if (primeiro && evento.target === primeiro) {
      primeiro.select();
      primeiro = null;
      return;
    }
    if (!segundo || evento.target !== segundo) return;
    const ponto = documento.caretPositionFromPoint?.(evento.clientX, evento.clientY);
    const posicao = ponto?.offsetNode === segundo ? ponto.offset : segundo.value.length;
    segundo.setSelectionRange(posicao, posicao);
    segundo = null;
  };
  const teclou = () => {
    botao = null;
    intocado = null;
    apertado = null;
  };
  const focou = (evento: FocusEvent) => {
    const campo = evento.target as HTMLInputElement;
    if (!campo.matches?.(NUMERICO) || campo.readOnly || campo.disabled) return;
    // Na microtarefa o PrimeNG já somou; sair do campo aqui não deixa o teclado abrir
    if (botao === 'toque') return queueMicrotask(() => campo.blur());
    if (botao === 'mouse') return;
    intocado = apertado === campo ? null : campo;
    // Depois do clique, que ainda reposiciona o cursor
    setTimeout(() => {
      if (documento.activeElement === campo) campo.select();
    });
  };

  documento.addEventListener('pointerdown', apertou, true);
  documento.addEventListener('keydown', teclou, true);
  // Só o próprio campo: ao trocar de campo, a saída do anterior vem depois do toque no novo
  const saiu = (evento: FocusEvent) => {
    if (evento.target === apertado) apertado = null;
    if (evento.target === intocado) intocado = null;
  };

  documento.addEventListener('focusin', focou);
  documento.addEventListener('focusout', saiu);
  documento.addEventListener('click', clicou);
  return () => {
    documento.removeEventListener('pointerdown', apertou, true);
    documento.removeEventListener('keydown', teclou, true);
    documento.removeEventListener('focusin', focou);
    documento.removeEventListener('focusout', saiu);
    documento.removeEventListener('click', clicou);
  };
}
