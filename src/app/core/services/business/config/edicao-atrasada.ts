import { paraEnvio } from '@shared/requisitos/requisitos';

/** Dois Mestres: o que se abriu para editar já não é o que está no servidor. */
export const MUDOU_POR_OUTRO =
  'Outra pessoa mudou este cadastro enquanto você editava. Feche e abra de novo para ver como ficou.';
export const EXCLUIDO_POR_OUTRO = 'Outra pessoa excluiu este cadastro.';

/** Nada foi gravado e o aviso já saiu: quem recebe só libera o botão. */
export class EdicaoAtrasada extends Error {}

/** Mudar a ordem ou a imagem não é conflito. */
const NAO_CONTA = new Set(['ordemExibicao', 'imagem', 'jogoId', 'id']);

type Registro = Record<string, unknown>;

/** O servidor manda `tipo: { id }` onde o formulário manda `tipoId`. */
function valorDe(item: Registro, campo: string): unknown {
  const valor = item[campo];
  // Atributo do modelo: o servidor manda nome e sigla junto, em qualquer ordem; zerado é como não ter
  if (campo === 'valoresAtributo' && Array.isArray(valor)) {
    return (valor as Registro[])
      .filter((v) => v['valorBase'] || v['porNivel'])
      .map((v) => [v['atributoId'], v['valorBase'], v['porNivel']])
      .sort((a, b) => Number(a[0]) - Number(b[0]));
  }
  // Da exigência só vale o que vai no envio: os nomes mudam sem ela mudar
  if (campo === 'requisitos' && Array.isArray(valor)) return paraEnvio(valor);
  // Peça de kit: nome, peso e preço vêm do catálogo; do kit é o item, a quantidade e a ordem
  if (campo === 'pecas' && Array.isArray(valor)) {
    return valor.map((p: Registro) => [p['itemConfigId'], p['quantidade']]);
  }
  // Vazio e nulo são a mesma coisa
  if (valor === '') return null;
  if (valor !== undefined || !campo.endsWith('Id')) return valor ?? null;
  return (item[campo.slice(0, -2)] as { id?: unknown } | undefined)?.id ?? null;
}

/** Só os campos que vão ser gravados: o resto o envio não apaga. */
export function mudouPorOutro(base: object, atual: object, dados: object): boolean {
  return Object.keys(dados).some((campo) => {
    if (NAO_CONTA.has(campo)) return false;
    const agora = JSON.stringify(valorDe(atual as Registro, campo));
    // Já está como se quer gravar: é a própria gravação cuja resposta se perdeu
    return JSON.stringify(valorDe(base as Registro, campo)) !== agora
      && JSON.stringify(valorDe(dados as Registro, campo)) !== agora;
  });
}
