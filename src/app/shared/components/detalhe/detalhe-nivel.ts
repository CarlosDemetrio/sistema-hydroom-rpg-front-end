import { NivelConfig } from '@core/models/config.models';
import { comSinal } from '../parcelas/parcelas.component';
import { menos } from '@shared/sinal-de-menos';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

export function detalheNivel(n: NivelConfig, { ligada }: ContextoDetalhe): Detalhe {
  return montarDetalhe({
    nome: `Nível ${n.nivel}`,
    secoes: [
      { titulo: 'Experiência', linhas: linhas(`${n.xpNecessaria.toLocaleString('pt-BR')} XP`) },
      {
        titulo: 'Pontos que dá',
        linhas: linhas(
          !!n.pontosAtributo && `${comSinal(n.pontosAtributo)} de atributo`,
          ligada('APTIDOES') && !!n.pontosAptidao && `${comSinal(n.pontosAptidao)} de aptidão`,
        ),
      },
      { titulo: 'Limite de atributo', linhas: linhas(menos(n.limitadorAtributo)) },
      { titulo: 'Renascimento', linhas: linhas(n.permitirRenascimento && 'Permite renascer.') },
    ],
  });
}
