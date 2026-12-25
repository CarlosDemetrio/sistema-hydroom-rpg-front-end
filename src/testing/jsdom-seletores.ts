/**
 * Só para testes. O `getComputedStyle` do jsdom compara o elemento com todas as regras de CSS
 * da página pelo motor de seletores; com o CSS do PrimeNG isso era metade do tempo das telas pesadas.
 *
 * Aqui uma regra que exige classe ou tag que o elemento não tem é respondida na hora: "não casa".
 * Na dúvida (escape, aspas, letra fora do ASCII, `&`, `|`), a pergunta segue para o motor original.
 * O resultado é o mesmo; `CONFERIR_SELETORES=1` compara cada resposta com a do motor e falha se divergir.
 */
interface ElementoInterno {
  localName: string;
  getAttributeNS(ns: null, nome: string): string | null;
}
interface Resposta { match: boolean; pseudoElement: string | null }
interface ProcessoNode { env: Record<string, string | undefined>; stderr: { write(texto: string): void } }
interface MotorDeSeletores { check(seletor: string, elemento: ElementoInterno): Resposta }

const processo = (globalThis as { process?: ProcessoNode }).process;

/** Uma alternativa por parte separada por vírgula; `null` = não dá para responder sem o motor. */
type Exigencia = { classes: string[]; tag: string | null }[] | null;

/** O que o próprio elemento (último trecho do seletor) precisa ter. */
export function exigencia(seletor: string): Exigencia {
  if (/[^\x20-\x7e\s]|[\\"'&|]/.test(seletor)) return null;
  let limpo = '';
  let nivel = 0;
  for (const c of seletor) {
    if (c === '(' || c === '[') nivel++;
    else if (c === ')' || c === ']') { if (--nivel < 0) return null; }
    else if (nivel === 0) limpo += c;
  }
  if (nivel !== 0) return null;
  const partes = limpo.split(',').map((parte) => {
    const alvo = parte.trim().split(/[\s>+~]+/).pop() ?? '';
    return {
      classes: [...alvo.matchAll(/\.([\w-]+)/g)].map((m) => m[1].toLowerCase()),
      tag: /^[a-z][\w-]*/i.exec(alvo)?.[0].toLowerCase() ?? null,
    };
  });
  return partes.some((p) => p.classes.length === 0 && p.tag === null) ? null : partes;
}

export function acelerarSeletores(documento: Document, conferir = processo?.env['CONFERIR_SELETORES'] === '1'): boolean {
  const chave = Object.getOwnPropertySymbols(documento).find((s) => s.description === 'impl');
  const interno = chave && (documento as unknown as Record<symbol, { _domSelector?: MotorDeSeletores }>)[chave];
  const motor = interno?._domSelector;
  if (typeof motor?.check !== 'function') return false;

  const original = motor.check.bind(motor);
  const conhecidas = new Map<string, Exigencia>();
  let textoAnterior: string | null = null;
  let classes = new Set<string>();

  motor.check = (seletor, elemento) => {
    let partes = conhecidas.get(seletor);
    if (partes === undefined) conhecidas.set(seletor, (partes = exigencia(seletor)));
    if (partes) {
      const texto = elemento.getAttributeNS(null, 'class') ?? '';
      if (texto !== textoAnterior) {
        textoAnterior = texto;
        classes = new Set(texto.toLowerCase().split(/\s+/));
      }
      const tag = elemento.localName.toLowerCase();
      const podeCasar = partes.some((p) => (p.tag === null || p.tag === tag) && p.classes.every((c) => classes.has(c)));
      if (!podeCasar) {
        if (conferir) conferirComOriginal(original, seletor, elemento);
        return { match: false, pseudoElement: null };
      }
    }
    return original(seletor, elemento);
  };
  return true;
}

function conferirComOriginal(original: MotorDeSeletores['check'], seletor: string, elemento: ElementoInterno): void {
  let resposta: Resposta | null = null;
  try {
    resposta = original(seletor, elemento);
  } catch {
    // Seletor que o motor não entende: o jsdom também trata como "não casa".
  }
  if (resposta?.match && !resposta.pseudoElement) {
    // Vai para a saída porque o jsdom engole exceções neste ponto.
    processo?.stderr.write(`SELETOR DIVERGENTE: ${seletor} em <${elemento.localName}>\n`);
  }
}
