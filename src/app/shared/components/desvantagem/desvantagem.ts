import { VantagemEfeito } from '@core/models/vantagem-efeito.model';
import { rotuloTipoEfeito } from '../../../features/mestre/pages/config/configs/vantagens-config/efeito-form/efeito-form.component';
import { comSinal } from '../parcelas/parcelas.component';

export interface EfeitoEmTexto {
  texto: string;
  penalidade: boolean;
}

/** "−2 Força", "−1 Defesa por nível": o número de cada efeito, com o sinal */
export function efeitosEmTexto(efeitos: VantagemEfeito[] | undefined): EfeitoEmTexto[] {
  return (efeitos ?? []).flatMap((e) => {
    const alvo =
      e.atributoAlvoNome ?? e.aptidaoAlvoNome ?? e.bonusAlvoNome ?? e.membroAlvoNome ?? rotuloTipoEfeito(e.tipoEfeito);
    return [
      [e.valorFixo, ''],
      [e.valorPorNivel, ' por nível'],
    ]
      .filter(([valor]) => !!valor)
      .map(([valor, resto]) => ({
        texto: `${comSinal(valor as number)} ${alvo}${resto}`,
        penalidade: (valor as number) < 0,
      }));
  });
}

export const pontosTexto = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
