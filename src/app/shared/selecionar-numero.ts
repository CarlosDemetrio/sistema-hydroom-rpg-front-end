const NUMERICO =
  'p-inputnumber input, p-inputNumber input, p-input-number input, input[type="number"], ' +
  'input[inputmode="numeric"], input[inputmode="decimal"]';
const MAIS_E_MENOS = '.p-inputnumber-button';

/**
 * Todo campo de número ganha o foco com o conteúdo selecionado: o que se digita substitui o que
 * estava escrito, em vez de se juntar a ele. O primeiro toque seleciona tudo, mesmo que a tela já
 * tenha focado o campo; o seguinte põe o cursor onde a pessoa quer. Vale para o app inteiro
 * (ligado no componente raiz).
 *
 * Ordem medida (WebKit e Chromium): pointerdown, mousedown, focusin, mouseup, click. Quando se
 * aperta em cima de texto selecionado, o navegador só solta a seleção DEPOIS do click, e desfaria
 * o que fosse selecionado nele. Por isso a seleção é solta já no mousedown. No iPhone, tocar em cima
 * do texto selecionado abre o menu e não gera mousedown nem click: ali é solta no pointerdown.
 */
export function selecionarNumeroAoFocar(documento: Document): () => void {
  /** O último toque foi em mais ou menos: o foco que vem a seguir é do PrimeNG, não da pessoa */
  let botao: 'toque' | 'mouse' | null = null;
  /** Campo em foco que a pessoa já tocou ou em que já digitou: o cursor agora é dela */
  let usado: HTMLInputElement | null = null;
  /** Primeiro toque em andamento, à espera do clique */
  let primeiro: HTMLInputElement | null = null;
  /** Segundo toque com o dedo, que soltou a seleção ao encostar */
  let solto: HTMLInputElement | null = null;
  /** Seleção marcada para daqui a pouco */
  let pendente: { campo: HTMLInputElement; relogio: ReturnType<typeof setTimeout> } | null = null;

  const numerico = (alvo: EventTarget | null): alvo is HTMLInputElement => {
    const campo = alvo as HTMLInputElement | null;
    return !!campo?.matches?.(NUMERICO) && !campo.readOnly && !campo.disabled;
  };
  const cancelar = () => {
    clearTimeout(pendente?.relogio);
    pendente = null;
  };
  const concluir = () => {
    const campo = pendente?.campo;
    cancelar();
    if (campo && documento.activeElement === campo) campo.select();
  };
  const selecionarJaJa = (campo: HTMLInputElement) => {
    cancelar();
    pendente = { campo, relogio: setTimeout(concluir) };
  };

  const soltarSelecao = (campo: HTMLInputElement): boolean => {
    const fim = campo.value.length;
    if (campo !== documento.activeElement || campo.selectionStart !== 0 || campo.selectionEnd !== fim) return false;
    campo.setSelectionRange(fim, fim);
    return true;
  };

  const apertou = (evento: PointerEvent) => {
    cancelar();
    const noBotao = (evento.target as Element).closest?.(MAIS_E_MENOS);
    botao = noBotao ? (evento.pointerType === 'mouse' ? 'mouse' : 'toque') : null;
    if (noBotao) usado = null;
    primeiro = numerico(evento.target) && evento.target !== usado ? evento.target : null;
    solto = null;
    if (primeiro) {
      if (primeiro === documento.activeElement) usado = primeiro;
    } else if (usado && evento.target === usado && evento.pointerType !== 'mouse' && soltarSelecao(usado)) {
      solto = usado;
    }
  };
  /** O toque virou rolagem: tudo como estava */
  const desistiu = () => {
    if (primeiro) usado = null;
    if (solto && solto.selectionStart === solto.selectionEnd) solto.select();
    primeiro = null;
    solto = null;
  };
  const abaixou = (evento: MouseEvent) => {
    const campo = evento.target;
    if (evento.button === 0 && !evento.shiftKey && numerico(campo)) soltarSelecao(campo);
  };
  const clicou = (evento: MouseEvent) => {
    const campo = primeiro;
    primeiro = null;
    // O foco dado pelo PrimeNG já passou (é no mousedown)
    botao = null;
    if (!campo || evento.target !== campo) return;
    usado = campo;
    // Trecho escolhido arrastando: é o que a pessoa quer
    if (campo.selectionStart !== campo.selectionEnd) return;
    campo.select();
    // De novo a seguir, para o navegador que ainda mexe no cursor depois do clique
    selecionarJaJa(campo);
  };
  const teclou = () => {
    // Digitou antes da hora marcada: seleciona já, para a tecla substituir
    concluir();
    botao = null;
    primeiro = null;
    usado = numerico(documento.activeElement) ? documento.activeElement : null;
  };
  const focou = (evento: FocusEvent) => {
    const campo = evento.target;
    if (!numerico(campo)) return;
    // Na microtarefa o PrimeNG já somou; sair do campo aqui não deixa o teclado abrir
    if (botao === 'toque') return queueMicrotask(() => campo.blur());
    // No toque no próprio campo quem seleciona é o clique, que ainda reposiciona o cursor
    if (botao === 'mouse' || campo === primeiro) return;
    selecionarJaJa(campo);
  };
  const saiu = (evento: FocusEvent) => {
    if (evento.target === usado) usado = null;
  };

  documento.addEventListener('pointerdown', apertou, true);
  documento.addEventListener('pointercancel', desistiu, true);
  documento.addEventListener('mousedown', abaixou, true);
  documento.addEventListener('keydown', teclou, true);
  documento.addEventListener('focusin', focou);
  documento.addEventListener('focusout', saiu);
  documento.addEventListener('click', clicou);
  return () => {
    cancelar();
    documento.removeEventListener('pointerdown', apertou, true);
    documento.removeEventListener('pointercancel', desistiu, true);
    documento.removeEventListener('mousedown', abaixou, true);
    documento.removeEventListener('keydown', teclou, true);
    documento.removeEventListener('focusin', focou);
    documento.removeEventListener('focusout', saiu);
    documento.removeEventListener('click', clicou);
  };
}
