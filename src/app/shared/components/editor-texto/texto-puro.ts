/** Texto visível, sem a formatação: `<p><br></p>` é vazio. */
export function textoPuro(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').trim();
}

/** O que ficou por salvar, em texto corrido, para a pessoa poder levar. */
export function textoParaCopiar(titulo: string, html: string): string | null {
  const separado = html.replace(/<\/(p|li|h2|blockquote)>|<br\s*\/?>/g, '$&\n');
  const corpo = new DOMParser().parseFromString(separado, 'text/html').body.textContent ?? '';
  return [titulo.trim(), corpo.trim()].filter(Boolean).join('\n\n') || null;
}
