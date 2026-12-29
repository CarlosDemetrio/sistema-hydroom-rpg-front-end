import { AptidaoRequisito } from '@core/models/aptidao-config.model';
import { RequisitoDaFicha } from '@core/models/ficha.model';
import { quantasVidas } from '@shared/components/detalhe/pre-requisito';

const EXCLUIDO = '(excluído)';

/** "Agilidade 10", "Mãos Leves nível 2", "raça Elfo" */
export function nomeDoRequisito(r: AptidaoRequisito): string {
  if (r.secreto) return 'um requisito que só o Mestre conhece';
  const com = (nome: string | null | undefined, texto: (n: string) => string) => (nome ? texto(nome) : EXCLUIDO);
  switch (r.tipo) {
    case 'ATRIBUTO': return com(r.atributoNome, (n) => `${n} ${r.valorMinimo}`);
    case 'APTIDAO': return com(r.aptidaoNome, (n) => `${n} ${r.valorMinimo}`);
    case 'VANTAGEM':
      return com(r.requisitoNome, (n) => ((r.nivelMinimo ?? 1) > 1 ? `${n} nível ${r.nivelMinimo}` : n));
    case 'NIVEL': return `nível ${r.valorMinimo}`;
    case 'RACA': return com(r.racaNome, (n) => `raça ${n}`);
    case 'CLASSE': return com(r.classeNome, (n) => `classe ${n}`);
    // Aptidão não exige bônus: o servidor recusa
    case 'BONUS': return EXCLUIDO;
    case 'RENASCIMENTO':
    case 'ASCENSAO': return quantasVidas(r.tipo, r.valorMinimo ?? undefined);
  }
}

/** Uma lista por exigência, com as opções que valem uma pela outra */
export function gruposDe(requisitos: readonly AptidaoRequisito[] | undefined): AptidaoRequisito[][] {
  const porNumero = new Map<number, AptidaoRequisito[]>();
  for (const r of requisitos ?? []) porNumero.set(r.grupo, [...(porNumero.get(r.grupo) ?? []), r]);
  return [...porNumero.entries()].sort(([a], [b]) => a - b).map(([, opcoes]) => opcoes);
}

/** "A, B ou C", sem repetir */
function ouEntre(textos: string[]): string {
  const unicos = [...new Set(textos)];
  const ultimo = unicos.pop() ?? '';
  return unicos.length ? `${unicos.join(', ')} ou ${ultimo}` : ultimo;
}

/** "Agilidade 10 ou Mãos Leves", para a coluna da lista */
export function fraseCurta(requisitos: readonly AptidaoRequisito[] | undefined): string {
  return gruposDe(requisitos).map((opcoes) => ouEntre(opcoes.map(nomeDoRequisito))).join(' e também ');
}

export function fraseDosRequisitos(requisitos: readonly AptidaoRequisito[] | undefined): string {
  const curta = fraseCurta(requisitos);
  return curta ? `Só põe pontos quem tiver ${curta}.` : 'Todos podem pôr pontos.';
}

/**
 * O servidor manda `tem: 0` para a vantagem que a ficha não tem, sem dizer o tipo: é a opção
 * que não aponta para aptidão e não termina em número, ou termina em "nível N".
 */
const semAVantagem = (a: { tem: number | null; texto: string; aptidaoConfigId: number | null }) =>
  a.tem === 0 && a.aptidaoConfigId === null && !/^\d+ (renascimento|ascens)/.test(a.texto)
  && (!/ \d+$/.test(a.texto) || / nível \d+$/.test(a.texto));

/**
 * Uma frase por exigência não cumprida. A opção que é outra aptidão vale pela base que está
 * na tela; as demais, pelo que o servidor disse.
 */
export function faltando(
  requisitos: readonly RequisitoDaFicha[] | undefined,
  basesNaTela?: ReadonlyMap<number, number>,
): string[] {
  return (requisitos ?? []).flatMap(({ alternativas }) => {
    const opcoes = alternativas.map((a) => {
      const naTela = a.aptidaoConfigId === null ? undefined : basesNaTela?.get(a.aptidaoConfigId);
      return naTela === undefined
        ? a
        : { ...a, tem: naTela, atendido: naTela >= (a.minimo ?? 1) };
    });
    if (!opcoes.length || opcoes.some((o) => o.atendido)) return [];
    return [`Requer ${ouEntre(opcoes.map((o) => (o.tem === null || semAVantagem(o) ? o.texto : `${o.texto} (tem ${o.tem})`)))}`];
  });
}

export interface Trava {
  /** Máximo da base neste item */
  teto?: number;
  avisos?: string[];
}

/** Regra comum da criação e da subida de nível */
export function travaDe(
  aptidao: { requisitos?: RequisitoDaFicha[] },
  salvo: number,
  basesNaTela: ReadonlyMap<number, number>,
  ehMestre: boolean,
): Trava {
  const avisos = faltando(aptidao.requisitos, basesNaTela).map((frase) => `${frase}.`);
  if (!avisos.length) return {};
  if (ehMestre) return { avisos: [...avisos, 'Você pode pôr mesmo assim.'] };
  if (salvo > 0) avisos.push('Os pontos ficam, mas não dá para pôr mais.');
  return { teto: salvo, avisos };
}

/** O que o editor e o envio precisam saber de cada tipo */
export const CAMPOS_DO_ALVO = {
  VANTAGEM: ['requisitoId', 'requisitoNome'],
  ATRIBUTO: ['atributoId', 'atributoNome'],
  APTIDAO: ['aptidaoId', 'aptidaoNome'],
  RACA: ['racaId', 'racaNome'],
  CLASSE: ['classeId', 'classeNome'],
} as const;

/** Nível, renascimento e ascensão são só um número */
export const temAlvo = (tipo: AptidaoRequisito['tipo']): tipo is keyof typeof CAMPOS_DO_ALVO => tipo in CAMPOS_DO_ALVO;

export interface AlvosDoJogo {
  vantagens: { id: number; nome: string }[];
  atributos: { id: number; nome: string }[];
  aptidoes: { id: number; nome: string }[];
  racas: { id: number; nome: string }[];
  classes: { id: number; nome: string }[];
}

const LISTA_DO_TIPO = {
  VANTAGEM: 'vantagens', ATRIBUTO: 'atributos', APTIDAO: 'aptidoes', RACA: 'racas', CLASSE: 'classes',
} as const;

/** O alvo não existe mais. Sem as listas, vale o que veio na aptidão */
export function alvoExcluido(r: AptidaoRequisito, alvos?: AlvosDoJogo | null): boolean {
  if (r.secreto || !temAlvo(r.tipo)) return false;
  const [campoId] = CAMPOS_DO_ALVO[r.tipo];
  if (alvos) return !alvos[LISTA_DO_TIPO[r.tipo]].some((a) => a.id === r[campoId]);
  return nomeDoRequisito(r) === EXCLUIDO;
}

/** Só os campos que o servidor recebe */
export function paraEnvio(requisitos: readonly AptidaoRequisito[]): AptidaoRequisito[] {
  const campos = ['grupo', 'tipo', 'requisitoId', 'nivelMinimo', 'racaId', 'classeId', 'atributoId', 'aptidaoId', 'valorMinimo'] as const;
  return requisitos.map((r) => {
    return Object.fromEntries(campos.flatMap((c) => (r[c] == null ? [] : [[c, r[c]]]))) as unknown as AptidaoRequisito;
  });
}
