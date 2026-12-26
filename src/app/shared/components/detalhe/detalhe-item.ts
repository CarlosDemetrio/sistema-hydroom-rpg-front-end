import { kg } from '../carga/carga';
import { ItemConfigResponse, ItemConfigResumo, ItemEfeitoResponse, ItemRequisitoResponse } from '@core/models/item-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { Parte } from '@core/services/regras/partes.catalogo';
import { precoEmMoedas } from '@shared/preco/preco-em-moedas';
import { comSinal } from '../parcelas/parcelas.component';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, SecaoDetalhe, linhas, secoesComConteudo } from './detalhe.model';

const EXCLUIDO = '(excluído)';
const SEGREDO = 'Uma vantagem que só o Mestre concede.';

const DEPENDE: Partial<Record<ItemEfeitoResponse['tipoEfeito'], [Parte, string]>> = {
  BONUS_APTIDAO: ['APTIDOES', 'aptidões desligadas'],
  BONUS_ESSENCIA: ['ESSENCIA', 'essência desligada'],
  BONUS_CARGA: ['PESO_CARGA', 'peso e carga desligados'],
};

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
  }
}

function linhasDoEfeito(e: ItemEfeitoResponse, contexto: ContextoDetalhe): string[] {
  let texto = textoDoEfeito(e, contexto);
  const [parte, desligada] = DEPENDE[e.tipoEfeito] ?? [];
  if (texto && parte && !contexto.ligada(parte)) texto += ` (sem efeito: ${desligada})`;
  return [texto, e.descricaoEfeito, contexto.podeEditar ? e.problema : null].filter((t): t is string => !!t);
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
      linhas: linhas(...(completo?.efeitos ?? []).flatMap((e) => linhasDoEfeito(e, contexto))),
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
