import { AptidaoRequisito } from '@core/models/aptidao-config.model';
import { RequisitoDaFicha } from '@core/models/ficha.model';
import { alvoExcluido, faltando, fraseCurta, fraseDosRequisitos, gruposDe, nomeDoRequisito, travaDe } from './requisitos';

const agilidade: AptidaoRequisito = { grupo: 2, tipo: 'ATRIBUTO', atributoId: 1, atributoNome: 'Agilidade', valorMinimo: 10 };
const maos: AptidaoRequisito = { grupo: 1, tipo: 'VANTAGEM', requisitoId: 3, requisitoNome: 'Mãos Leves', nivelMinimo: 1 };
const furtividade: AptidaoRequisito = { grupo: 2, tipo: 'APTIDAO', aptidaoId: 4, aptidaoNome: 'Furtividade', valorMinimo: 3 };

const daFicha: RequisitoDaFicha[] = [
  {
    alternativas: [
      { texto: 'Furtividade 3', tem: 1, atendido: false, aptidaoConfigId: 4, minimo: 3 },
      { texto: 'Mãos Leves', tem: null, atendido: false, aptidaoConfigId: null, minimo: null },
    ],
  },
];

describe('requisitos', () => {
  it('dá nome a cada tipo de requisito', () => {
    expect(nomeDoRequisito(agilidade)).toBe('Agilidade 10');
    expect(nomeDoRequisito(maos)).toBe('Mãos Leves');
    expect(nomeDoRequisito({ ...maos, nivelMinimo: 2 })).toBe('Mãos Leves nível 2');
    expect(nomeDoRequisito({ grupo: 1, tipo: 'NIVEL', valorMinimo: 5 })).toBe('nível 5');
    expect(nomeDoRequisito({ grupo: 1, tipo: 'RACA', racaNome: 'Elfo' })).toBe('raça Elfo');
    expect(nomeDoRequisito({ grupo: 1, tipo: 'CLASSE', classeNome: 'Ladino' })).toBe('classe Ladino');
    expect(nomeDoRequisito({ grupo: 1, tipo: 'RACA', racaNome: null })).toBe('(excluído)');
    expect(nomeDoRequisito({ ...maos, secreto: true })).toBe('um requisito que só o Mestre conhece');
  });

  it('junta por exigência, na ordem do número', () => {
    expect(gruposDe([agilidade, maos, furtividade])).toEqual([[maos], [agilidade, furtividade]]);
    expect(gruposDe(undefined)).toEqual([]);
  });

  it('escreve a frase sem nenhuma, com uma e com várias exigências', () => {
    expect(fraseDosRequisitos([])).toBe('Todos podem pôr pontos.');
    expect(fraseDosRequisitos([maos])).toBe('Só põe pontos quem tiver Mãos Leves.');
    expect(fraseDosRequisitos([maos, agilidade, furtividade])).toBe(
      'Só põe pontos quem tiver Mãos Leves e também Agilidade 10 ou Furtividade 3.',
    );
    const tres = [agilidade, furtividade, { ...maos, grupo: 2 }];
    expect(fraseCurta(tres)).toBe('Agilidade 10, Furtividade 3 ou Mãos Leves');
  });

  it('duas opções secretas viram uma', () => {
    const secretas = [{ ...maos, secreto: true }, { ...maos, requisitoId: 9, secreto: true }];
    expect(fraseCurta(secretas)).toBe('um requisito que só o Mestre conhece');
  });

  it('diz o que falta, com o que a pessoa tem só quando há número', () => {
    expect(faltando(daFicha)).toEqual(['Requer Furtividade 3 (tem 1) ou Mãos Leves']);
    expect(faltando(undefined)).toEqual([]);
  });

  it('confere a aptidão pelo que está na tela', () => {
    expect(faltando(daFicha, new Map([[4, 2]]))).toEqual(['Requer Furtividade 3 (tem 2) ou Mãos Leves']);
    expect(faltando(daFicha, new Map([[4, 3]]))).toEqual([]);
  });

  it('trava o jogador no valor gravado e avisa o Mestre sem travar', () => {
    const aptidao = { requisitos: daFicha };
    expect(travaDe(aptidao, 0, new Map(), false)).toEqual({
      teto: 0,
      avisos: ['Requer Furtividade 3 (tem 1) ou Mãos Leves.'],
    });
    expect(travaDe(aptidao, 0, new Map(), true)).toEqual({
      avisos: ['Requer Furtividade 3 (tem 1) ou Mãos Leves.', 'Você pode pôr mesmo assim.'],
    });
  });

  it('quem perdeu a condição fica com os pontos', () => {
    expect(travaDe({ requisitos: daFicha }, 2, new Map(), false)).toEqual({
      teto: 2,
      avisos: ['Requer Furtividade 3 (tem 1) ou Mãos Leves.', 'Os pontos ficam, mas não dá para pôr mais.'],
    });
  });

  it('cumprida, não devolve nada', () => {
    expect(travaDe({ requisitos: daFicha }, 0, new Map([[4, 3]]), false)).toEqual({});
    expect(travaDe({}, 0, new Map(), false)).toEqual({});
  });
});

describe('faltando: vantagem que a ficha não tem', () => {
  const uma = (texto: string, tem: number) => [
    { alternativas: [{ texto, tem, atendido: false, aptidaoConfigId: null, minimo: null }] },
  ];

  it('não diz "(tem 0)", com ou sem nível pedido', () => {
    expect(faltando(uma('Mãos Leves', 0))).toEqual(['Requer Mãos Leves']);
    expect(faltando(uma('Mãos Leves nível 2', 0))).toEqual(['Requer Mãos Leves nível 2']);
  });

  it('atributo zerado e vantagem em nível baixo continuam dizendo quanto há', () => {
    expect(faltando(uma('Agilidade 10', 0))).toEqual(['Requer Agilidade 10 (tem 0)']);
    expect(faltando(uma('Mãos Leves nível 3', 1))).toEqual(['Requer Mãos Leves nível 3 (tem 1)']);
  });

  it('renascimento e ascensão: contados, sem alvo que se exclua, e com o quanto a ficha tem', () => {
    const renascer: AptidaoRequisito = { grupo: 1, tipo: 'RENASCIMENTO', valorMinimo: 2 };
    const ascender: AptidaoRequisito = { grupo: 1, tipo: 'ASCENSAO', valorMinimo: 1 };
    expect(fraseCurta([renascer, ascender])).toBe('2 renascimentos ou 1 ascensão');
    expect(alvoExcluido(renascer)).toBe(false);
    expect(alvoExcluido(ascender, { vantagens: [], atributos: [], aptidoes: [], racas: [], classes: [] })).toBe(false);
    for (const texto of ['1 renascimento', '2 ascensões']) {
      expect(faltando([{ alternativas: [{ texto, tem: 0, atendido: false, aptidaoConfigId: null, minimo: null }] }]))
        .toEqual([`Requer ${texto} (tem 0)`]);
    }
  });
});
