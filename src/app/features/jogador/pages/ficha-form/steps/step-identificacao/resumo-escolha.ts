import { comSinal } from '@core/models/condicao.model';
import { ClassePersonagem, Raca } from '@core/models/config.models';

const MAXIMO = 3;

interface Efeito {
  valor: number;
  nome: string;
  texto: string;
}

/**
 * Até três partes. Dentro de cada grupo, do maior para o menor, empate pelo nome:
 * o servidor não garante ordem. A penalidade entra antes do corte.
 */
function resumir(grupos: Efeito[][], nenhum: string): string {
  const validos = grupos.flatMap((grupo) =>
    grupo
      .filter((e) => e.valor)
      .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR')),
  );
  if (!validos.length) return nenhum;
  let vagas = MAXIMO - validos.filter((e) => e.valor < 0).length;
  const partes = validos.filter((e) => e.valor < 0 || vagas-- > 0).map((e) => e.texto);
  const resto = validos.length - partes.length;
  if (resto) partes.push(`mais ${resto}`);
  return partes.join(' · ');
}

const efeito = (valor: number, nome: string, complemento = ''): Efeito => ({
  valor,
  nome,
  texto: `${comSinal(valor)} ${nome}${complemento}`,
});

export function resumoDaRaca(raca: Raca): string {
  const efeitos = (raca.bonusAtributos ?? []).map((b) => efeito(b.bonus, b.atributoNome));
  return resumir([efeitos], 'Sem bônus de atributo');
}

/** As aptidões vêm primeiro: são elas que diferenciam uma classe da outra */
export function resumoDaClasse(classe: ClassePersonagem): string {
  const aptidoes = (classe.aptidaoBonus ?? []).map((a) => efeito(a.bonus, a.aptidaoNome));
  const porNivel = (classe.bonusConfig ?? []).map((b) => efeito(b.valorPorNivel, b.bonusNome, ' por nível'));
  const resumo = resumir([aptidoes, porNivel], 'Sem bônus');
  return classe.insolita ? `Insólita · ${resumo}` : resumo;
}

/** O leitor de tela fala o rótulo da opção: ele leva o nome e o que a escolha dá */
export const comLeitura = <T extends { nome: string }>(item: T, resumo: string) => ({
  ...item,
  resumo,
  leitura: `${item.nome}. ${resumo.replaceAll(' · ', ', ')}`,
});
