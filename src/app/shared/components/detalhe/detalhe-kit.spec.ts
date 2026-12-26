import { describe, expect, it } from 'vitest';

import { KitConfig } from '@core/models/kit-config.model';
import { doJogo } from '@shared/preco/moedas.testing';
import { detalheKit } from './detalhe-kit';
import { contexto, secoes } from './detalhe.testing';

const kit = (mudanca: Partial<KitConfig> = {}): KitConfig => ({
  id: 7, jogoId: 1, nome: 'Viajante', descricao: 'Para a estrada', icone: 'lorc/knapsack', ordemExibicao: 1,
  pesoTotal: 15, valorTotal: 104, jogadorPodeAbrir: true,
  pecas: [
    { itemConfigId: 1, nome: 'Corda', icone: 'lorc/rope', quantidade: 1, peso: 5, valor: 100 },
    { itemConfigId: 2, nome: 'Tocha', quantidade: 2, peso: 5, valor: 2 },
  ],
  ...mudanca,
});
const tela = { atributoCarga: { nome: 'Força', formulaImpeto: 'total * 8' } };

describe('detalheKit', () => {
  it('ícone, descrição, peças com quantidade, peso, preço e força', () => {
    const d = detalheKit(kit(), contexto({ moedas: doJogo('Prata'), tela }));
    expect(d.desenho).toEqual({ icone: 'lorc/knapsack' });
    expect(d.descricao).toBe('Para a estrada');
    expect(d.apoio).toEqual(['3 peças']);
    expect(secoes(d)).toEqual([
      ['Peças', ['1× Corda', '2× Tocha']],
      ['Peso e preço', ['Peso: 15 kg', 'Cabe em quem tem Força 2', 'Preço: 1 Ouro e 4 Prata']],
    ]);
    expect(d.secoes[1].linhas!.at(-1)!.preco).toMatchObject({ rotulo: 'Preço', valor: 104 });
  });

  it('cada peça leva ao item, com o desenho dela', () => {
    const [corda] = detalheKit(kit(), contexto()).secoes[0].linhas!;
    expect(corda.ligacao).toEqual({ tipo: 'item', id: 1 });
    expect(corda.desenho).toEqual({ icone: 'lorc/rope', imagem: undefined });
  });

  it('peça sem preço: diz de qual falta, como no formulário', () => {
    const pecas = [...kit().pecas, { itemConfigId: 4, nome: 'Mapa', quantidade: 1, peso: 1, valor: null }];
    const d = detalheKit(kit({ valorTotal: null, pecas }), contexto({ tela }));
    expect(secoes(d)[1][1]).toContain('Preço: falta o valor de Mapa');
  });

  it('com Peso e carga desligada somem o peso e a força', () => {
    const d = detalheKit(kit(), contexto({ ligada: () => false, moedas: doJogo('Prata'), tela }));
    expect(secoes(d)[1]).toEqual(['Preço', ['Preço: 1 Ouro e 4 Prata']]);
  });

  it('kit que o jogador não abre diz que só o Mestre entrega', () => {
    const d = detalheKit(kit({ jogadorPodeAbrir: false }), contexto());
    expect(secoes(d).at(-1)).toEqual(['Quem entrega', ['Só o Mestre pode entregar este kit.']]);
  });
});
