import { classeServe } from '@core/calculo/classe-da-raca';
import { Raca } from '@core/models/config.models';
import { comSinal } from '../parcelas/parcelas.component';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, linhas, secoesComConteudo } from './detalhe.model';

const metros = (cm: number) => (cm / 100).toFixed(2).replace('.', ',');

function faixa(rotulo: string, min: number | null | undefined, max: number | null | undefined,
  unidade: string, formatar: (n: number) => string = String): string | null {
  if (min == null && max == null) return null;
  const valores = min != null && max != null
    ? `${formatar(min)} a ${formatar(max)}`
    : min != null ? `a partir de ${formatar(min)}` : `até ${formatar(max!)}`;
  return `${rotulo}: ${valores} ${unidade}`;
}

const cores = (rotulo: string, lista: string[] | undefined) =>
  lista?.length ? `${rotulo}: ${lista.join(', ')}` : null;

/** Vantagens que raça ou classe dão, com o nível */
export function vantagensDadas(
  dadas: { vantagemConfigId: number; vantagemConfigNome: string; nivel: number }[],
): LinhaDetalhe[] {
  return [...dadas]
    .sort((a, b) => a.nivel - b.nivel)
    .map((v) => ({
      texto: `${v.vantagemConfigNome}, no nível ${v.nivel}`,
      ligacao: { tipo: 'vantagem', id: v.vantagemConfigId },
    }));
}

export function pontosAMais(
  pontos: { nivel: number; pontosAtributo: number; pontosVantagem: number }[],
): LinhaDetalhe[] {
  return linhas(
    ...[...pontos].sort((a, b) => a.nivel - b.nivel).map((p) => {
      const partes = [
        p.pontosAtributo ? `${comSinal(p.pontosAtributo)} de atributo` : '',
        p.pontosVantagem ? `${comSinal(p.pontosVantagem)} de vantagem` : '',
      ].filter(Boolean);
      return partes.length ? `Nível ${p.nivel}: ${partes.join(', ')}` : null;
    }),
  );
}

/**
 * As que a criação oferece a um jogador da raça, contando a regra da própria classe. Vazia quer
 * dizer todas. Sem as classes carregadas, só a lista da raça.
 */
function classesQuePodeTer(raca: Raca, classes: ContextoDetalhe['dados']): LinhaDetalhe[] {
  const ligar = (lista: { id: number; nome: string }[]) => lista.map((c) => ({
    texto: c.nome, ligacao: { tipo: 'classe' as const, id: c.id },
  }));
  const todas = classes?.classes;
  if (!todas?.length) return ligar((raca.classesPermitidas ?? []).map((c) => ({ id: c.classeId, nome: c.classeNome })));
  const servem = todas.filter((c) => !c.insolita && classeServe(c, raca));
  if (servem.length === todas.length) return [];
  return servem.length ? ligar(servem as { id: number; nome: string }[]) : linhas('Nenhuma classe.');
}

export function detalheRaca(raca: Raca, { dados, comecaCom }: ContextoDetalhe): Detalhe {
  return {
    nome: raca.nome,
    apoio: [],
    imagem: raca.imagem,
    descricao: raca.descricao,
    secoes: secoesComConteudo([
      {
        titulo: 'Atributos',
        linhas: linhas(...(raca.bonusAtributos ?? []).map((b) => `${comSinal(b.bonus)} ${b.atributoNome || '(excluído)'}`)),
      },
      {
        titulo: 'Vantagens que dá',
        linhas: vantagensDadas((dados?.racaVantagens ?? []).filter((v) => v.racaId === raca.id)),
      },
      { titulo: 'Pontos a mais', linhas: pontosAMais((dados?.racaPontos ?? []).filter((p) => p.racaId === raca.id)) },
      { titulo: 'Classes que pode ter', linhas: classesQuePodeTer(raca, dados) },
      {
        titulo: 'Aparência',
        linhas: linhas(
          faixa('Altura', raca.alturaMin, raca.alturaMax, 'm', metros),
          faixa('Idade', raca.idadeMin, raca.idadeMax, 'anos'),
          faixa('Peso', raca.pesoMin, raca.pesoMax, 'kg'),
          cores('Olhos', raca.coresOlhos),
          cores('Cabelo', raca.coresCabelo),
          cores('Pele', raca.coresPele),
        ),
      },
      { titulo: 'Começa com', linhas: linhas(...(comecaCom ?? [])) },
    ]),
  };
}
