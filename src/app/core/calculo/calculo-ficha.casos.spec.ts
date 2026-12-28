/**
 * Casos compartilhados com o back (casos-calculo.json, lido pelo CasosCalculoTest).
 * O caminho vem de CASOS_CALCULO ou do repositório do back ao lado deste.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ameacaDasEtapas,
  ameacaTotal,
  aptidaoTotal,
  atributoTotal,
  baseDoBonus,
  bonusTotal,
  custoProximoNivel,
  custoVantagem,
  essenciaTotal,
  golpeNoMembro,
  membroPerdido,
  valorDaFormula,
  vidaAtualAposGravar,
  vidaDoMembro,
  vidaTotal,
} from './calculo-ficha';

declare const process: { env: Record<string, string | undefined>; cwd(): string };

interface Caso {
  nome: string;
  tipo: string;
  entrada: any;
  esperado: number;
}

const caminho = resolve(
  process.cwd(),
  process.env['CASOS_CALCULO'] ??
    '../../ficha-controlador/src/test/resources/calculos/casos-calculo.json',
);

const calculos: Record<string, (e: any) => number | null> = {
  impeto: (e) => valorDaFormula(e.formula, { total: e.total }),
  bonus: (e) => baseDoBonus(e.formula, e.valores),
  custo: (e) => custoVantagem({ ...e, modo: 'TOTAL' }),
  // Estes casos são da fórmula pura; o mínimo de 1 é da vantagem comum e o back o aplica depois, pelo tipo
  custoProximoNivel: (e) => custoProximoNivel({ tipo: 'TITULO', ...e }),
  vida: vidaTotal,
  membro: (e) => vidaDoMembro(e.vidaTotal, e.porcentagem, e.bonus),
  essencia: essenciaTotal,
  ameaca: ameacaTotal,
  ameacaEtapas: ameacaDasEtapas,
  atributo: atributoTotal,
  aptidao: aptidaoTotal,
  bonusTotal: bonusTotal,
  vidaAtual: vidaAtualAposGravar,
  membroPerdido: (e) => Number(membroPerdido(e.vida, e.dano)),
  golpeMembro: (e) => golpeNoMembro(e.vida, e.dano, e.valor, e.continua).membro,
  golpeDano: (e) => golpeNoMembro(e.vida, e.dano, e.valor, e.continua).danoNovo,
  golpeVida: (e) => golpeNoMembro(e.vida, e.dano, e.valor, e.continua).naVida,
};

const falta = !existsSync(caminho);
const pular = falta && process.env['CI'] === 'true';
if (pular) console.warn(`Casos de cálculo não encontrados em ${caminho}: pulando no CI.`);

describe.skipIf(pular)('casos de cálculo compartilhados com o back', () => {
  if (falta) {
    it('encontra o arquivo de casos', () => {
      expect.fail(`Arquivo não encontrado: ${caminho}. Informe CASOS_CALCULO.`);
    });
    return;
  }

  const { casos } = JSON.parse(readFileSync(caminho, 'utf8')) as { casos: Caso[] };

  for (const caso of casos) {
    it(caso.nome, () => {
      const calcular = calculos[caso.tipo];
      expect(calcular, `tipo de caso desconhecido: ${caso.tipo}`).toBeDefined();
      expect(calcular(caso.entrada)).toBe(caso.esperado);
    });
  }
});
