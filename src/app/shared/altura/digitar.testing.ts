/** Digita num p-inputnumber de verdade, tecla a tecla, e sai do campo (ou tecla Enter) */
export function digitar(campo: HTMLInputElement, teclas: string, sair: 'blur' | 'Enter' = 'blur'): void {
  campo.focus();
  campo.setSelectionRange(0, campo.value.length);
  for (const tecla of teclas) {
    const codigo = tecla.charCodeAt(0);
    campo.dispatchEvent(new KeyboardEvent('keypress', { key: tecla, keyCode: codigo, which: codigo, bubbles: true, cancelable: true }));
  }
  if (sair === 'Enter') campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  else campo.blur();
}
