import { kg } from '../carga/carga';
import { ItemConfigResponse, ItemConfigResumo, ItemEfeitoResponse, ItemRequisitoResponse } from '@core/models/item-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { Parte } from '@core/services/regras/partes.catalogo';
import { precoEmMoedas } from '@shared/preco/preco-em-moedas';
import { comSinal } from '../parcelas/parcelas.component';
import { ehDadiva, TipoDadiva, textoDaDadiva } from '../campos-dadiva/dadiva';
import { CondicaoConfig } from '@core/models/condicao.model';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, SecaoDetalhe, linhas, secoesComConteudo } from './detalhe.model';

const EXCLUIDO = '(excluído)';
const SEGREDO = 'Uma vantagem que só o Mestre concede.';

const DEPENDE: Partial<Record<ItemEfeitoResponse['tipoEfeito'], [Parte, string]>> = {
  BONUS_APTIDAO: ['APTIDOES', 'aptidões desligadas'],
  BONUS_ESSENCIA: ['ESSENCIA', 'essência desligada'],
  BONUS_CARGA: ['PESO_CARGA', 'peso e carga desligados'],
};

/** Além de "Itens que dão algo", cada um tem a parte do que empresta */
const DO_EMPRESTIMO: Record<TipoDadiva, [Parte, string][]> = {
  DA_VANTAGEM: [],
  DA_CONDICAO: [['CONDICOES', 'condições desligadas']],
  DA_HABILIDADE: [['HABILIDADES', 'habilidades desligadas']],
};

/** A vantagem, a condição ou a habilidade da lista abrem o detalhe delas */
function linhaDoEmprestimo(e: ItemEfeitoResponse, tipo: TipoDadiva, contexto: ContextoDetalhe): LinhaDetalhe | null {
  const { dados } = contexto;
  const vantagem = dados?.vantagens.find((v) => v.id === e.vantagemAlvoId);
  const condicao = (dados?.condicoes as CondicaoConfig[] | undefined)?.find((c) => c.id === e.condicaoAlvoId);
  const habilidade = (dados?.habilidades as HabilidadeConfig[] | undefined)?.find((h) => h.id === e.habilidadeAlvoId);
  // Insólitus que a pessoa não vê chega sem id nem nome
  if (tipo === 'DA_VANTAGEM' && e.vantagemAlvoId == null) return { texto: SEGREDO };
  const texto = textoDaDadiva(tipo, e, {
    vantagem: e.vantagemAlvoNome ?? vantagem?.nome,
    condicao: e.condicaoAlvoNome ?? condicao?.nome,
    habilidade: e.habilidadeAlvoNome ?? habilidade?.nome,
    dano: habilidade?.danoEfeito,
    custo: habilidade?.custoEssencia,
  });
  if (!texto) return null;
  const ligacao =
    vantagem ? { tipo: 'vantagem' as const, id: vantagem.id }
    : condicao ? { tipo: 'condicao' as const, id: condicao.id }
    : habilidade ? { tipo: 'habilidade' as const, id: habilidade.id }
    : null;
  return ligacao ? { texto, ligacao } : { texto };
}

/** Os efeitos vêm só com ids: o nome está nas listas do pacote */
function nomeDoAlvo(e: ItemEfeitoResponse, { dados }: ContextoDetalhe): string | null {
  const [id, lista] =
    e.atributoAlvoId != null ? [e.atributoAlvoId, dados?.atributos]
    : e.aptidaoAlvoId != null ? [e.aptidaoAlvoId, dados?.aptidoes]
    : e.bonusAlvoId != null ? [e.bonusAlvoId, dados?.bonus]
    : [null, undefined];
  if (id === null) return e.alvoFormula === 'VIDA' ? 'Vida' : e.alvoFormula === 'ESSENCIA' ? 'Essência' : null;
  return lista?.find((r) => r.id === id)?.nome ?? EXCLUIDO;
}

function textoDoEfeito(e: ItemEfeitoResponse, contexto: ContextoDetalhe): string | null {
  // Sem o pacote não há nome para o alvo: a conta fica de fora, em vez de dizer "(excluído)"
  if (!contexto.dados && (e.atributoAlvoId ?? e.aptidaoAlvoId ?? e.bonusAlvoId) != null) return null;
  const alvo = nomeDoAlvo(e, contexto);
  const valor = e.valorFixo ? comSinal(e.valorFixo) : null;
  switch (e.tipoEfeito) {
    case 'BONUS_ATRIBUTO':
    case 'BONUS_APTIDAO':
    case 'BONUS_DERIVADO':
      return valor && `${valor} ${alvo ?? EXCLUIDO}`;
    case 'BONUS_VIDA':
      return valor && `${valor} Vida`;
    case 'BONUS_ESSENCIA':
      return valor && `${valor} Essência`;
    case 'BONUS_CARGA':
      return valor && `${valor} kg de carga máxima`;
    case 'FORMULA_CUSTOMIZADA':
      return alvo && e.formula ? `Soma ${e.formula} em ${alvo}` : null;
    case 'EFEITO_DADO':
      return e.dadoFaces ? `${e.dadoQuantidade ?? 1}D${e.dadoFaces} ${e.dadoNome ?? ''}`.trim() : null;
    case 'DA_VANTAGEM':
    case 'DA_CONDICAO':
    case 'DA_HABILIDADE':
      return linhaDoEmprestimo(e, e.tipoEfeito, contexto)?.texto ?? null;
  }
}

function linhasDoEfeito(e: ItemEfeitoResponse, contexto: ContextoDetalhe): LinhaDetalhe[] {
  let texto = textoDoEfeito(e, contexto);
  const dependencias: [Parte, string][] = ehDadiva(e.tipoEfeito)
    ? [['ITENS_QUE_DAO', 'itens que dão algo desligados'], ...DO_EMPRESTIMO[e.tipoEfeito]]
    : [DEPENDE[e.tipoEfeito]].filter((d): d is [Parte, string] => !!d);
  const calada = dependencias.find(([parte]) => !contexto.ligada(parte));
  if (texto && calada) texto += ` (sem efeito: ${calada[1]})`;
  const ligacao = ehDadiva(e.tipoEfeito) ? linhaDoEmprestimo(e, e.tipoEfeito, contexto)?.ligacao : undefined;
  // No segredo, a descrição que o servidor manda é a própria frase
  const extras = [e.descricaoEfeito === SEGREDO ? null : e.descricaoEfeito, contexto.podeEditar ? e.problema : null];
  return [
    ...(texto ? [ligacao ? { texto, ligacao } : { texto }] : []),
    ...linhas(e.habilidadeDescricao, ...extras),
  ];
}

function linhaDoRequisito(r: ItemRequisitoResponse, contexto: ContextoDetalhe): LinhaDetalhe {
  const { dados } = contexto;
  const igual = (a: string | null | undefined) => !!a && a.toLowerCase() === r.alvo?.toLowerCase();
  const minimo = r.valorMinimo != null ? ` ${r.valorMinimo} ou mais` : '';
  switch (r.tipo) {
    case 'NIVEL':
      return { texto: `Nível${minimo}` };
    case 'VANTAGEM': {
      const vantagem = dados?.vantagens.find((v) => igual(v.nome) || igual(v.sigla));
      // O pacote do jogador não traz Insólitus: fora dele, o nome não aparece
      if (!vantagem && contexto.jogador) return { texto: SEGREDO };
      const nivel = r.valorMinimo != null ? `, nível ${r.valorMinimo}` : '';
      return {
        texto: `Vantagem: ${vantagem?.nome ?? r.alvo ?? EXCLUIDO}${nivel}`,
        ...(vantagem ? { ligacao: { tipo: 'vantagem' as const, id: vantagem.id } } : {}),
      };
    }
    case 'RACA':
    case 'CLASSE': {
      const tipo = r.tipo === 'RACA' ? ('raca' as const) : ('classe' as const);
      const dono = (tipo === 'raca' ? dados?.racas : dados?.classes)?.find((d) => igual(d.nome));
      return {
        texto: `${tipo === 'raca' ? 'Raça' : 'Classe'}: ${r.alvo ?? EXCLUIDO}`,
        ...(dono ? { ligacao: { tipo, id: dono.id } } : {}),
      };
    }
    default:
      return { texto: `${r.alvo ?? EXCLUIDO}${minimo}` };
  }
}

/** Efeitos e requisitos só existem no item inteiro */
function doServidor(contexto: ContextoDetalhe): SecaoDetalhe[] {
  const completo = contexto.itemCompleto;
  if (completo === null) return [];
  const carregando = !completo;
  return [
    {
      titulo: 'O que faz',
      carregando,
      linhas: (completo?.efeitos ?? []).flatMap((e) => linhasDoEfeito(e, contexto)),
    },
    {
      titulo: 'Requisitos',
      carregando,
      linhas: completo
        ? [
            ...linhas(completo.nivelMinimo > 1 && `Nível ${completo.nivelMinimo} ou mais`),
            ...(completo.requisitos ?? []).map((r) => linhaDoRequisito(r, contexto)),
          ]
        : [],
    },
  ];
}

const linhaDoPreco = (valor: number | null | undefined, moedas: MoedaConfig[]): LinhaDetalhe[] =>
  valor == null ? [] : [{ texto: `Preço: ${precoEmMoedas(valor, moedas)}`, preco: { rotulo: 'Preço', valor, moedas } }];

export function detalheItem(resumo: ItemConfigResumo | ItemConfigResponse, contexto: ContextoDetalhe): Detalhe {
  const item = { ...resumo, ...contexto.itemCompleto };
  return {
    nome: item.nome,
    apoio: [item.raridadeNome, item.tipoNome, contexto.ligada('PESO_CARGA') && item.peso ? `${kg(item.peso)} kg` : '']
      .filter((t): t is string => !!t),
    cor: item.raridadeCor,
    imagem: item.imagem,
    desenho: { icone: item.icone, categoria: item.categoria },
    descricao: item.descricao,
    secoes: secoesComConteudo([
      ...doServidor(contexto),
      {
        titulo: 'Preço e duração',
        linhas: [
          ...linhaDoPreco(item.valor, contexto.moedas ?? []),
          ...linhas(
            contexto.ligada('DURABILIDADE') && !!contexto.itemCompleto?.duracaoPadrao
              && `Durabilidade: ${contexto.itemCompleto.duracaoPadrao}`,
          ),
        ],
      },
      { titulo: 'Propriedades', linhas: linhas(item.propriedades) },
      { titulo: 'Tags', linhas: linhas(item.tags?.join(' · ')) },
    ]),
  };
}
