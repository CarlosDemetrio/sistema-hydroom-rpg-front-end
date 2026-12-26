import { Aparencia, CampoAparencia, ViolacaoAparencia } from '@core/models/aparencia.model';
import { Raca } from '@core/models/config.models';

export type Unidade = 'm' | 'anos' | 'kg';

export const APARENCIA_VAZIA: Aparencia = {
  altura: null,
  peso: null,
  idade: null,
  olhos: null,
  cabelo: null,
  pele: null,
  origem: null,
  foraDaRacaLiberado: false,
};

export const ROTULOS_APARENCIA: Record<CampoAparencia, string> = {
  altura: 'altura',
  idade: 'idade',
  peso: 'peso',
  olhos: 'olhos',
  cabelo: 'cabelo',
  pele: 'pele',
};

/** Exigidos para concluir o personagem (NPC não) */
export const CAMPOS_OBRIGATORIOS = ['altura', 'idade', 'olhos', 'cabelo'] as const;

/** A altura é guardada em centímetros e escrita em metros */
function soNumero(valor: number, unidade: Unidade): string {
  return (unidade === 'm' ? (valor / 100).toFixed(2) : String(valor)).replace('.', ',');
}

export function escrever(valor: number, unidade: Unidade): string {
  return `${soNumero(valor, unidade)} ${unidade}`;
}

export function faixaEmTexto(
  minimo: number | null | undefined,
  maximo: number | null | undefined,
  unidade: Unidade,
): string {
  if (minimo == null) return maximo == null ? '' : `até ${escrever(maximo, unidade)}`;
  if (maximo == null) return `a partir de ${escrever(minimo, unidade)}`;
  return `de ${soNumero(minimo, unidade)} a ${escrever(maximo, unidade)}`;
}

/** Forma de comparar cores: sem caixa, sem acento e sem espaço nas pontas */
export function comparavel(texto: string): string {
  return texto.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

type RegrasDaRaca = Pick<
  Raca,
  | 'nome'
  | 'alturaMin'
  | 'alturaMax'
  | 'idadeMin'
  | 'idadeMax'
  | 'pesoMin'
  | 'pesoMax'
  | 'coresOlhos'
  | 'coresCabelo'
  | 'coresPele'
>;

/** O que a raça não permite, com os textos do servidor. Vazio nunca acusa. */
export function violacoes(raca: RegrasDaRaca | null, a: Aparencia): ViolacaoAparencia[] {
  if (!raca) return [];
  const lista: ViolacaoAparencia[] = [];
  const faixa = (
    campo: CampoAparencia,
    rotulo: string,
    valor: number | null,
    minimo: number | null | undefined,
    maximo: number | null | undefined,
    unidade: Unidade,
  ) => {
    if (valor == null) return;
    if ((minimo == null || valor >= minimo) && (maximo == null || valor <= maximo)) return;
    lista.push({
      campo,
      mensagem: `${rotulo} ${escrever(valor, unidade)} fora da faixa de ${raca.nome}: ${faixaEmTexto(minimo, maximo, unidade)}`,
    });
  };
  const cor = (campo: CampoAparencia, rotulo: string, valor: string | null, opcoes?: string[]) => {
    const texto = valor?.trim();
    if (!texto || !opcoes?.length) return;
    if (opcoes.some((o) => comparavel(o) === comparavel(texto))) return;
    lista.push({
      campo,
      mensagem: `${rotulo} "${texto}" não existe em ${raca.nome}. Opções: ${opcoes.join(', ')}`,
    });
  };

  faixa('altura', 'Altura', a.altura, raca.alturaMin, raca.alturaMax, 'm');
  faixa('idade', 'Idade', a.idade, raca.idadeMin, raca.idadeMax, 'anos');
  faixa('peso', 'Peso', a.peso, raca.pesoMin, raca.pesoMax, 'kg');
  cor('olhos', 'Olhos', a.olhos, raca.coresOlhos);
  cor('cabelo', 'Cabelo', a.cabelo, raca.coresCabelo);
  cor('pele', 'Pele', a.pele, raca.coresPele);
  return lista;
}

/**
 * Preenche só os obrigatórios vazios, com o que a raça permite. Nunca mexe no
 * que já está preenchido nem na exceção do Mestre.
 */
export function sugerirAparencia(
  raca: RegrasDaRaca | null,
  atual: Aparencia,
  sorteio: () => number = Math.random,
): Aparencia {
  const novo = { ...atual };
  if (!raca) return novo;
  const numero = (minimo: number | null | undefined, maximo: number | null | undefined) => {
    if (minimo == null || maximo == null) return null;
    const de = Math.ceil(minimo);
    const ate = Math.floor(maximo);
    return ate < de ? null : de + Math.floor(sorteio() * (ate - de + 1));
  };
  const daLista = (lista?: string[]) =>
    lista?.length ? lista[Math.floor(sorteio() * lista.length)] : null;

  novo.altura ??= numero(raca.alturaMin, raca.alturaMax);
  novo.idade ??= numero(raca.idadeMin, raca.idadeMax);
  if (!novo.olhos?.trim()) novo.olhos = daLista(raca.coresOlhos) ?? novo.olhos;
  if (!novo.cabelo?.trim()) novo.cabelo = daLista(raca.coresCabelo) ?? novo.cabelo;
  return novo;
}

export function idadeEmTexto(idade: number): string {
  return idade === 1 ? '1 ano' : `${idade} anos`;
}

/** "1,72 m · 25 anos · olhos verdes", só com o que foi informado */
export function resumoDaAparencia(a: Aparencia): string {
  return [
    a.altura != null && escrever(a.altura, 'm'),
    a.idade != null && idadeEmTexto(a.idade),
    a.peso != null && escrever(a.peso, 'kg'),
    a.olhos?.trim() && `olhos ${a.olhos.trim()}`,
    a.cabelo?.trim() && `cabelo ${a.cabelo.trim()}`,
    a.pele?.trim() && `pele ${a.pele.trim()}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** O que impede concluir: obrigatório vazio e valor fora da raça sem exceção */
export function pendenciasDaAparencia(raca: RegrasDaRaca | null, a: Aparencia): CampoAparencia[] {
  const fora = a.foraDaRacaLiberado ? [] : violacoes(raca, a).map((v) => v.campo);
  const vazios = CAMPOS_OBRIGATORIOS.filter((c) => {
    const valor = a[c];
    return valor == null || (typeof valor === 'string' && !valor.trim());
  });
  return (Object.keys(ROTULOS_APARENCIA) as CampoAparencia[]).filter(
    (c) => (vazios as CampoAparencia[]).includes(c) || fora.includes(c),
  );
}

/** Como vai para o servidor e como se compara: texto em branco é nulo */
export function normalizarAparencia(a: Aparencia | undefined): Aparencia {
  const v = a ?? APARENCIA_VAZIA;
  const texto = (t: string | null) => t?.trim() || null;
  return {
    altura: v.altura,
    peso: v.peso,
    idade: v.idade,
    olhos: texto(v.olhos),
    cabelo: texto(v.cabelo),
    pele: texto(v.pele),
    origem: texto(v.origem),
    foraDaRacaLiberado: v.foraDaRacaLiberado,
  };
}
