import { ItemConfigResponse } from '@core/models/item-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { detalheItem } from './detalhe-item';
import { ContextoDetalhe, DadosDetalhe } from './detalhe.model';

const item = {
  id: 1, nome: 'Espada', raridadeNome: 'Raro', raridadeCor: '#00f', tipoNome: 'Arma', peso: 2,
  valor: 10, nivelMinimo: 1, efeitos: [], requisitos: [],
} as unknown as ItemConfigResponse;

const dados = { atributos: [{ id: 1, nome: 'Força' }], aptidoes: [], bonus: [], vantagens: [], racas: [], classes: [] } as unknown as DadosDetalhe;

const contexto = (itemCompleto: Partial<ItemConfigResponse>, extra: Partial<ContextoDetalhe> = {}): ContextoDetalhe => ({
  dados, porNivel: false, ligada: () => true, podeEditar: false, moedas: [{ nome: 'Ouro', valorBase: 1, precoCatalogo: true } as MoedaConfig],
  itemCompleto: { ...item, ...itemCompleto } as ItemConfigResponse, ...extra,
});

const textos = (c: ContextoDetalhe, titulo: string) =>
  detalheItem(item, c).secoes.find((s) => s.titulo === titulo)?.linhas?.map((l) => l.texto);

describe('detalheItem', () => {
  it('apoio com raridade, tipo e peso; preço com a moeda; sem seção vazia', () => {
    const d = detalheItem(item, contexto({}));
    expect(d.apoio).toEqual(['Raro', 'Arma', '2 kg']);
    expect(d.secoes.map((s) => s.titulo)).toEqual(['Preço e duração']);
    expect(textos(contexto({}), 'Preço e duração')).toEqual(['Preço: 10 Ouro']);
  });

  it('peso quebrado sai com vírgula', () => {
    expect(detalheItem({ ...item, peso: 1.5 }, contexto({ peso: 1.5 })).apoio).toContain('1,5 kg');
  });

  it('jogador não vê o nome de um Insólitus exigido', () => {
    const c = contexto({ requisitos: [{ id: 1, tipo: 'VANTAGEM', alvo: 'Sangue Antigo' }] }, { jogador: true });
    expect(textos(c, 'Requisitos')).toEqual(['Uma vantagem que só o Mestre concede.']);
    expect(textos({ ...c, dados: null }, 'Requisitos')).toEqual(['Uma vantagem que só o Mestre concede.']);
  });

  it('efeito com id: resolve o nome, e sem cadastro diz (excluído)', () => {
    const c = contexto({
      efeitos: [
        { id: 1, tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoId: 1, valorFixo: 2 },
        { id: 2, tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoId: 9, valorFixo: -1, problema: 'Fora da conta' },
        { id: 3, tipoEfeito: 'EFEITO_DADO', dadoNome: 'Fogo', dadoFaces: 6, dadoQuantidade: 2 },
      ],
    });
    expect(textos(c, 'O que faz')).toEqual(['+2 Força', '−1 (excluído)', '2D6 Fogo']);
  });

  it('carga máxima: diz os quilos; com peso desligado, avisa que não vale', () => {
    const c = contexto({ efeitos: [{ id: 1, tipoEfeito: 'BONUS_CARGA', valorFixo: 20 }] });
    expect(textos(c, 'O que faz')).toEqual(['+20 kg de carga máxima']);
    expect(textos({ ...c, ligada: () => false }, 'O que faz'))
      .toEqual(['+20 kg de carga máxima (sem efeito: peso e carga desligados)']);
  });

  it('diz o que o item empresta, liga aos cadastros e guarda o segredo', () => {
    const comCadastros = { ...dados, vantagens: [{ id: 5, nome: 'Força Bruta' }], condicoes: [], habilidades: [] } as unknown as DadosDetalhe;
    const c = contexto({
      efeitos: [
        { id: 1, tipoEfeito: 'DA_VANTAGEM', vantagemAlvoId: 5, vantagemAlvoNome: 'Força Bruta', vantagemNivel: 2 },
        { id: 2, tipoEfeito: 'DA_CONDICAO', condicaoAlvoId: 9, condicaoAlvoNome: 'Enfurecido' },
        { id: 3, tipoEfeito: 'DA_HABILIDADE', habilidadeNome: 'Punho de Pedra', habilidadeDano: '2D8 de dano', habilidadeCusto: 3 },
        { id: 4, tipoEfeito: 'DA_VANTAGEM', vantagemNivel: 1, descricaoEfeito: 'Uma vantagem que só o Mestre concede.' },
      ],
    }, { dados: comCadastros });
    expect(textos(c, 'O que faz')).toEqual([
      'Dá a vantagem Força Bruta, nível 2',
      'Dá a condição Enfurecido',
      'Dá a habilidade Punho de Pedra: 2D8 de dano, 3 de essência',
      'Uma vantagem que só o Mestre concede.',
    ]);
    expect(detalheItem(item, c).secoes[0].linhas?.[0].ligacao).toEqual({ tipo: 'vantagem', id: 5 });
    expect(textos({ ...c, ligada: (parte) => parte !== 'CONDICOES' }, 'O que faz')?.[1])
      .toBe('Dá a condição Enfurecido (sem efeito: condições desligadas)');
  });

  it('enquanto o item não chega, as duas seções mostram o esqueleto', () => {
    const d = detalheItem(item, { ...contexto({}), itemCompleto: undefined });
    expect(d.secoes.filter((s) => s.carregando).map((s) => s.titulo)).toEqual(['O que faz', 'Requisitos']);
  });
});
