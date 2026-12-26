import { TipoEfeito, VantagemEfeito } from '@core/models/vantagem-efeito.model';
import { rotuloTipoEfeito } from '../../../features/mestre/pages/config/configs/vantagens-config/efeito-form/efeito-form.component';
import { comSinal } from '../parcelas/parcelas.component';

export interface EfeitoEmTexto {
  texto: string;
  penalidade: boolean;
}

/** Sem alvo próprio, o nome curto: "Vida", não "Bônus em Vida Total" */
const SEM_ALVO: Partial<Record<TipoEfeito, string>> = { BONUS_VIDA: 'Vida', BONUS_ESSENCIA: 'Essência' };

interface Parcela {
  valor: number;
  alvo: string;
  porNivel: boolean;
}

const parcelas = (efeitos: VantagemEfeito[] | undefined): Parcela[] =>
  (efeitos ?? []).flatMap((e) => {
    // O servidor não soma o valor fixo nem o por nível numa fórmula
    if (e.tipoEfeito === 'FORMULA_CUSTOMIZADA') return [];
    const alvo =
      e.atributoAlvoNome ??
      e.aptidaoAlvoNome ??
      e.bonusAlvoNome ??
      e.membroAlvoNome ??
      SEM_ALVO[e.tipoEfeito] ??
      rotuloTipoEfeito(e.tipoEfeito);
    return [
      { valor: e.valorFixo ?? 0, alvo, porNivel: false },
      { valor: e.valorPorNivel ?? 0, alvo, porNivel: true },
    ].filter((p) => p.valor !== 0);
  });

/** "−2 Força", "−1 Defesa por nível": o número de cada efeito, com o sinal */
export function efeitosEmTexto(efeitos: VantagemEfeito[] | undefined): EfeitoEmTexto[] {
  return parcelas(efeitos).map((p) => ({
    texto: `${comSinal(p.valor)} ${p.alvo}${p.porNivel ? ' por nível' : ''}`,
    penalidade: p.valor < 0,
  }));
}

const simples = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

/** "-2 de vigor por nivel": sinal, número, alvo e se é por nível */
const TRECHO = /^([+-])? ?(\d+(?:[.,]\d+)?) (?:(?:de|em|no|na) )?(.+?)( por nivel)?$/;

/**
 * A descrição do efeito, só quando diz algo que a conta não diz; `null` quando apenas a reescreve.
 * Só some o que dá para ler por inteiro ("-2 de Vigor", "+1 Força e -2 Vigor por nível"):
 * qualquer palavra a mais, número, alvo ou sinal diferente, e ela fica.
 */
export function descricaoAlemDaConta(
  descricao: string | null | undefined,
  efeitos: VantagemEfeito[] | undefined,
): string | null {
  if (!descricao?.trim()) return null;
  const conta = parcelas(efeitos);
  const repetido = (trecho: string) => {
    const lido = TRECHO.exec(trecho);
    if (!lido) return false;
    const [, sinal, numero, alvo, porNivel] = lido;
    const valor = Number(`${sinal ?? ''}${numero.replace(',', '.')}`);
    return conta.some((p) => p.valor === valor && simples(p.alvo) === alvo && (!porNivel || p.porNivel));
  };
  const trechos = simples(descricao)
    .replace(/\.$/, '')
    .split(/;|,(?!\d)| e /)
    .map((t) => t.trim());
  return trechos.every(repetido) ? null : descricao;
}

export const pontosTexto = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
