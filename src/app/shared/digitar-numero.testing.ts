/** Digita num p-inputnumber como quem selecionou o conteúdo e escreveu por cima. */
export async function digitarPorCima(campo: HTMLInputElement, texto: string, assentar: () => unknown): Promise<void> {
  campo.focus();
  campo.setSelectionRange(0, campo.value.length);
  for (const key of texto) {
    const codigo = key.charCodeAt(0);
    const init = { key, keyCode: codigo, which: codigo, charCode: codigo, bubbles: true, cancelable: true };
    campo.dispatchEvent(new KeyboardEvent('keypress', init as KeyboardEventInit));
    await assentar();
  }
}
