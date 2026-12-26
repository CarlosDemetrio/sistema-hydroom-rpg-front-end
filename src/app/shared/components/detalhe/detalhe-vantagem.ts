import { VantagemConfig } from '@core/models/vantagem-config.model';
import { TipoEfeito, VantagemEfeito } from '@core/models/vantagem-efeito.model';
import { Parte } from '@core/services/regras/partes.catalogo';
import { fraseQuemPode } from '../../../features/mestre/pages/config/configs/vantagens-config/quem-pode';
import { descricaoAlemDaConta, efeitosEmTexto } from '../desvantagem/desvantagem';
import { custosPorNivel } from './custo';
import { textoDoDado } from './dado-up';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, SecaoDetalhe, linhas, secoesComConteudo } from './detalhe.model';
import { textoDoPreRequisito } from './pre-requisito';

const EXCLUIDO = '(excluído)';

const ALVO: Partial<Record<TipoEfeito, 'atributoAlvoNome' | 'aptidaoAlvoNome' | 'bonusAlvoNome' | 'membroAlvoNome'>> = {
  BONUS_ATRIBUTO: 'atributoAlvoNome',
  BONUS_APTIDAO: 'aptidaoAlvoNome',
  BONUS_DERIVADO: 'bonusAlvoNome',
  BONUS_VIDA_MEMBRO: 'membroAlvoNome',
};

const DEPENDE: Partial<Record<TipoEfeito, [Parte, string]>> = {
  BONUS_APTIDAO: ['APTIDOES', 'aptidões desligadas'],
  BONUS_ESSENCIA: ['ESSENCIA', 'essência desligada'],
  BONUS_VIDA_MEMBRO: ['DANO_MEMBRO', 'dano por membro desligado'],
};

function linhasDoEfeito(bruto: VantagemEfeito, nivelMaximo: number, contexto: ContextoDetalhe): string[] {
  const campo = ALVO[bruto.tipoEfeito];
  const efeito = campo && !bruto[campo] ? { ...bruto, [campo]: EXCLUIDO } : bruto;
  const textos = efeitosEmTexto([efeito]).map((e) => e.texto);

  if (efeito.tipoEfeito === 'FORMULA_CUSTOMIZADA') {
    const temAlvo = efeito.atributoAlvoId != null || efeito.bonusAlvoId != null;
    const alvo = efeito.atributoAlvoNome ?? efeito.bonusAlvoNome ?? (temAlvo ? EXCLUIDO : null);
    if (alvo && efeito.formula) textos.push(`Soma ${efeito.formula} em ${alvo}`);
  }
  if (efeito.tipoEfeito === 'DADO_UP') {
    const proprias = (efeito.dadoFaces ?? '').split(',').map(Number).filter((f) => f > 0);
    const sequencia = proprias.length
      ? proprias.map((numeroFaces) => ({ numeroFaces }))
      : [...(contexto.dados?.dadosProspeccao ?? [])].sort((a, b) => (a.ordemExibicao ?? 0) - (b.ordemExibicao ?? 0));
    const porNivel = Array.from({ length: nivelMaximo }, (_, i) =>
      textoDoDado(sequencia, i + 1, !!efeito.dadoReinicia),
    ).filter(Boolean);
    if (porNivel.length) textos.push(`${efeito.dadoNome ?? 'Dado'}: ${porNivel.join(', ')}`);
  }

  const [parte, desligada] = DEPENDE[efeito.tipoEfeito] ?? [];
  if (parte && !contexto.ligada(parte) && textos.length) {
    textos[textos.length - 1] += ` (sem efeito: ${desligada})`;
  }
  const descricao = descricaoAlemDaConta(efeito.descricaoEfeito, [efeito]);
  return descricao ? [...textos, descricao] : textos;
}

function custo(v: VantagemConfig, contexto: ContextoDetalhe): Omit<SecaoDetalhe, 'titulo'> {
  switch (v.tipoVantagem) {
    case 'INSOLITUS':
      return { linhas: linhas('Sem custo. Só o Mestre concede.') };
    case 'TITULO':
      return { linhas: linhas('Sem custo. Só o Mestre dá.') };
    case 'DESVANTAGEM':
      return { linhas: linhas(!!v.pontosDevolvidos && `Devolve ${v.pontosDevolvidos} por nível.`) };
  }
  const custos = custosPorNivel(v.formulaCusto, v.nivelMaximo, contexto.porNivel);
  if (!custos) return { linhas: linhas(v.formulaCusto?.trim()) };
  if (custos.length === 1) return { linhas: linhas(`Custa ${custos[0].paga}.`) };
  const { paga } = custos[0];
  if (paga > 0 && custos.every((c) => c.paga === paga)) {
    const pontos = paga === 1 ? 'ponto' : 'pontos';
    return { linhas: linhas(`${paga} ${pontos} por nível, até o nível ${custos.length}; ${custos.at(-1)!.total} no total.`) };
  }
  return {
    tabela: {
      colunas: ['Nível', 'Paga', 'No total'],
      valores: custos.map((c) => [`${c.nivel}`, `${c.paga}`, `${c.total}`]),
    },
  };
}

function quemPode(v: VantagemConfig): LinhaDetalhe[] {
  const racas = (v.preRequisitos ?? []).filter((p) => p.tipo === 'RACA');
  const classes = (v.preRequisitos ?? []).filter((p) => p.tipo === 'CLASSE');
  return [
    { texto: fraseQuemPode(racas.map((p) => p.racaNome ?? EXCLUIDO), classes.map((p) => p.classeNome ?? EXCLUIDO)) },
    ...racas.map((p) => ({ texto: p.racaNome ?? EXCLUIDO, ligacao: { tipo: 'raca' as const, id: p.racaId! } })),
    ...classes.map((p) => ({ texto: p.classeNome ?? EXCLUIDO, ligacao: { tipo: 'classe' as const, id: p.classeId! } })),
  ];
}

function quemRecebe(v: VantagemConfig, { dados }: ContextoDetalhe): LinhaDetalhe[] {
  const com = (tipo: 'raca' | 'classe', id: number, nivel: number): LinhaDetalhe[] => {
    const dono = (tipo === 'raca' ? dados?.racas : dados?.classes)?.find((d) => d.id === id);
    return dono ? [{ texto: `${dono.nome}, no nível ${nivel}`, ligacao: { tipo, id } }] : [];
  };
  return [
    ...(dados?.racaVantagens ?? []).filter((r) => r.vantagemConfigId === v.id)
      .flatMap((r) => com('raca', r.racaId, r.nivel)),
    ...(dados?.classeVantagens ?? []).filter((c) => c.vantagemConfigId === v.id)
      .flatMap((c) => com('classe', c.classePersonagemId, c.nivel)),
  ];
}

export function detalheVantagem(v: VantagemConfig, contexto: ContextoDetalhe): Detalhe {
  const categoria = v.categoriaNome ?? (v.categoriaVantagemId ? EXCLUIDO : 'Sem categoria');
  const temNivel = v.tipoVantagem !== 'INSOLITUS' && v.tipoVantagem !== 'TITULO';
  return {
    nome: v.nome,
    apoio: [categoria, temNivel ? `até nível ${v.nivelMaximo}` : '', v.sigla ?? ''].filter(Boolean),
    descricao: v.descricao,
    secoes: secoesComConteudo([
      {
        titulo: 'O que faz',
        linhas: linhas(
          ...(v.efeitos ?? []).flatMap((e) => linhasDoEfeito(e, v.nivelMaximo, contexto)),
          v.descricaoEfeito,
        ),
      },
      { titulo: 'Custo', ...custo(v, contexto) },
      { titulo: 'Quem pode ter', linhas: quemPode(v) },
      {
        titulo: 'Requisitos',
        linhas: (v.preRequisitos ?? [])
          .filter((p) => p.tipo !== 'RACA' && p.tipo !== 'CLASSE')
          .map((p) => ({
            texto: textoDoPreRequisito(p),
            ...(p.tipo === 'VANTAGEM' && p.requisitoId
              ? { ligacao: { tipo: 'vantagem' as const, id: p.requisitoId } }
              : {}),
          })),
      },
      { titulo: 'Quem já recebe', linhas: quemRecebe(v, contexto) },
    ]),
  };
}
