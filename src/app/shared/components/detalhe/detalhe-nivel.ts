import { NivelConfig } from '@core/models/config.models';
import { comSinal } from '../parcelas/parcelas.component';
import { menos } from '@shared/sinal-de-menos';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, linhas, montarDetalhe } from './detalhe.model';

/** Uma linha por classe e raça que dá pontos além dos do nível, com ligação para ela */
function aMais(nivel: number, dados: ContextoDetalhe['dados']): LinhaDetalhe[] {
  const de = (
    tipo: 'classe' | 'raca',
    donos: { id: number; nome: string }[],
    pontos: { donoId: number; nivel: number; pontosAtributo: number; pontosVantagem: number }[],
  ): LinhaDetalhe[] =>
    donos.flatMap((dono) => {
      const p = pontos.find((x) => x.donoId === dono.id && x.nivel === nivel);
      const partes = [
        p?.pontosAtributo ? `${comSinal(p.pontosAtributo)} de atributo` : '',
        p?.pontosVantagem ? `${comSinal(p.pontosVantagem)} de vantagem` : '',
      ].filter(Boolean);
      if (!partes.length) return [];
      const rotulo = tipo === 'classe' ? 'classe' : 'raça';
      return [{ texto: `${dono.nome} (${rotulo}): ${partes.join(', ')}`, ligacao: { tipo, id: dono.id } }];
    });
  return [
    ...de('classe', dados?.classes ?? [], (dados?.classePontos ?? []).map((p) => ({ ...p, donoId: p.classePersonagemId }))),
    ...de('raca', dados?.racas ?? [], (dados?.racaPontos ?? []).map((p) => ({ ...p, donoId: p.racaId }))),
  ];
}

export function detalheNivel(n: NivelConfig, { dados, ligada }: ContextoDetalhe): Detalhe {
  const deVantagem = dados?.pontosVantagem?.find((p) => p.nivel === n.nivel)?.pontosGanhos;
  return montarDetalhe({
    nome: `Nível ${n.nivel}`,
    secoes: [
      { titulo: 'Experiência', linhas: linhas(`${n.xpNecessaria.toLocaleString('pt-BR')} XP`) },
      {
        titulo: 'Pontos que dá',
        linhas: linhas(
          !!n.pontosAtributo && `${comSinal(n.pontosAtributo)} de atributo`,
          ligada('APTIDOES') && !!n.pontosAptidao && `${comSinal(n.pontosAptidao)} de aptidão`,
          !!deVantagem && `${comSinal(deVantagem)} de vantagem`,
        ),
      },
      { titulo: 'A mais, por classe ou raça', linhas: aMais(n.nivel, dados) },
      { titulo: 'Limite de atributo', linhas: linhas(menos(n.limitadorAtributo)) },
      { titulo: 'Renascimento', linhas: linhas(n.permitirRenascimento && 'Permite renascer.') },
    ],
  });
}
