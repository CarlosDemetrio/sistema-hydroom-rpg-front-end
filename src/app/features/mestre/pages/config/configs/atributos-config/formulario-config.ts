/** O que os diálogos das telas de configuração têm em comum. */
import { AbstractControl } from '@angular/forms';

export const DIALOGO_SIMPLES = { width: '32rem', maxWidth: '95vw' };

export const ESTILOS_FORMULARIO = `
  .erro-campo, .obrigatorio { color: var(--p-red-500); }
  .campo-sigla { font-family: var(--rpg-font-mono); font-weight: 700; }
`;

/** Mensagem do campo depois de tocado; `nome` completa a frase ("o nome"). */
export function erroDoCampo(controle: AbstractControl | null, nome: string): string | null {
  const erros = controle?.errors;
  if (!erros || !controle.touched) return null;
  if (erros['required']) return `Informe ${nome}.`;
  if (erros['minlength']) return `Use pelo menos ${erros['minlength'].requiredLength} caracteres.`;
  if (erros['maxlength']) return `Use no máximo ${erros['maxlength'].requiredLength} caracteres.`;
  if (erros['min']) return `O mínimo é ${erros['min'].min}.`;
  if (erros['max']) return `O máximo é ${erros['max'].max}.`;
  if (erros['uniqueName']) return 'Este nome já está em uso.';
  if (erros['uppercase']) return 'Use letras maiúsculas.';
  return 'Valor inválido.';
}

/** A sigla é gravada como aparece: em maiúsculas, sem tirar o cursor do lugar. */
export function emMaiusculas(evento: Event, controle: AbstractControl): void {
  const campo = evento.target as HTMLInputElement;
  const { selectionStart, selectionEnd } = campo;
  const valor = campo.value.toUpperCase();
  controle.setValue(valor);
  campo.value = valor;
  campo.setSelectionRange(selectionStart, selectionEnd);
}

/** Depois de "Salvar e criar outro", o cursor volta ao primeiro campo. */
export function focar(id: string): void {
  setTimeout(() => document.getElementById(id)?.focus());
}
