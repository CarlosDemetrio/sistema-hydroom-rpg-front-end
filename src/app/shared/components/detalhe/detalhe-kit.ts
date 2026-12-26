import { KitConfig } from '@core/models/kit-config.model';
import { kg } from '../carga/carga';
import { fraseDeForca } from '@shared/kits/forca-que-carrega';
import { precoEmMoedas } from '@shared/preco/preco-em-moedas';
import { ContextoDetalhe, Detalhe, LinhaDetalhe, linhas, montarDetalhe } from './detalhe.model';

/** Sem o preço de uma peça não há total: diz de qual falta */
function linhaDoPreco(kit: KitConfig, { moedas = [] }: ContextoDetalhe): LinhaDetalhe[] {
  const valor = kit.valorTotal;
  if (valor !== null) return [{ texto: `Preço: ${precoEmMoedas(valor, moedas)}`, preco: { rotulo: 'Preço', valor, moedas } }];
  const falta = kit.pecas.find((p) => p.valor === null);
  return linhas(falta && `Preço: falta o valor de ${falta.nome}`);
}

export function detalheKit(kit: KitConfig, contexto: ContextoDetalhe): Detalhe {
  const comPeso = contexto.ligada('PESO_CARGA');
  const quantas = kit.pecas.reduce((soma, p) => soma + p.quantidade, 0);
  return montarDetalhe({
    nome: kit.nome,
    apoio: [quantas === 1 ? '1 peça' : `${quantas} peças`],
    desenho: { icone: kit.icone },
    descricao: kit.descricao,
    secoes: [
      {
        titulo: 'Peças',
        linhas: kit.pecas.map((p) => ({
          texto: `${p.quantidade}× ${p.nome}`,
          desenho: { icone: p.icone, imagem: p.imagem },
          ligacao: { tipo: 'item' as const, id: p.itemConfigId },
        })),
      },
      {
        titulo: comPeso ? 'Peso e preço' : 'Preço',
        linhas: [
          ...linhas(
            comPeso && `Peso: ${kg(kit.pesoTotal)} kg`,
            comPeso && fraseDeForca(contexto.tela?.atributoCarga, kit.pesoTotal),
          ),
          ...linhaDoPreco(kit, contexto),
        ],
      },
      { titulo: 'Quem entrega', linhas: linhas(!kit.jogadorPodeAbrir && 'Só o Mestre pode entregar este kit.') },
    ],
  });
}
