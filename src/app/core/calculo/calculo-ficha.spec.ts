import {
  aplicarDistribuicao,
  comBrutos,
  ameacaTotal,
  aptidaoTotal,
  arred2,
  atributoTotal,
  bonusTotal,
  essenciaTotal,
  vidaDoMembro,
  vidaTotal,
  cabeNoTeto,
  custoProximoNivel,
  custoAposBaixar,
  custoVantagem,
  RegrasCalculo,
  saldoDePontos,
  SnapshotFicha,
  valorDaFormula,
  ameacaDasEtapas,
  vidaTotal as vidaComInicial,
} from './calculo-ficha';

const VIG = 1;
const SAB = 2;
const FOR = 3;

const regras: RegrasCalculo = {
  atributoVidaId: VIG,
  atributoEssenciaId: SAB,
  formulasImpeto: { [VIG]: 'total/3', [SAB]: null, [FOR]: 'total*3' },
  formulasBonus: { 10: '(FOR+VIG)/2' },
  porcentagensMembros: { 20: 0.29, 21: 0.5 },
};

function snapshot(): SnapshotFicha {
  const atributo = (id: number, abreviacao: string, total: number, impeto: number) => ({
    fichaAtributoId: id + 100,
    atributoConfigId: id,
    nome: abreviacao,
    abreviacao,
    base: total,
    nivel: 0,
    outros: 0,
    total,
    impeto,
  });
  return {
    fichaId: 1,
    nivel: 2,
    xp: 0,
    atributos: [atributo(VIG, 'VIG', 10, 3.33), atributo(SAB, 'SAB', 7, 0), atributo(FOR, 'FOR', 6, 18)],
    aptidoes: [{ id: 30, aptidaoConfigId: 5, aptidaoNome: 'Furtividade', base: 2, sorte: 1, classe: 1, total: 4 }],
    // base 8 (fórmula atual) + 3 de vantagem
    bonus: [
      { fichaBonusId: 40, bonusConfigId: 10, nome: 'BBA', sigla: 'BBA', base: 8, vantagens: 3, classe: 0, itens: 0, gloria: 0, outros: 0, total: 11 },
    ],
    vida: {
      vt: 0,
      outros: 0,
      vidaTotal: 100,
      membros: [
        { fichaVidaMembroId: 50, membroConfigId: 20, nome: 'Cabeça', vida: 29 },
        // 50% de 100 mais 4 de vantagem
        { fichaVidaMembroId: 51, membroConfigId: 21, nome: 'Tronco', vida: 54 },
      ],
    },
    essencia: { vantagens: 0, outros: 0, total: 10 },
    ameaca: { itens: 0, titulos: 0, renascimentos: 0, outros: 0, total: 2 },
  };
}

const nada = { atributos: {}, aptidoes: {} };

describe('arred2 e valorDaFormula', () => {
  it('arredonda a duas casas', () => {
    expect(arred2(10 / 3)).toBe(3.33);
  });

  it('devolve 0 quando a fórmula é vazia, ausente ou inválida', () => {
    expect(valorDaFormula('', {})).toBe(0);
    expect(valorDaFormula(null, {})).toBe(0);
    expect(valorDaFormula('FOR+', { FOR: 1 })).toBe(0);
  });
});

describe('custoVantagem', () => {
  it('no modo TOTAL a fórmula dá o custo no nível', () => {
    expect(custoVantagem({ formula: 'nivel*2', custoBase: 0, nivel: 3, modo: 'TOTAL' })).toBe(6);
  });

  it('no modo POR_NIVEL soma o custo de cada nível, cada um arredondado para cima', () => {
    expect(custoVantagem({ formula: 'nivel*1.5', custoBase: 0, nivel: 3, modo: 'POR_NIVEL' })).toBe(10);
  });

  it('trata custo base ausente como 0', () => {
    expect(custoVantagem({ formula: 'custo_base+nivel', custoBase: null, nivel: 2, modo: 'TOTAL' })).toBe(2);
  });

  it('devolve null quando não dá para calcular', () => {
    for (const formula of ['', null, 'XYZ*2', '1/0']) {
      expect(custoVantagem({ formula, custoBase: 0, nivel: 1, modo: 'TOTAL' })).toBeNull();
      expect(custoVantagem({ formula, custoBase: 0, nivel: 2, modo: 'POR_NIVEL' })).toBeNull();
    }
  });
});

describe('saldoDePontos', () => {
  it('desconta só a diferença entre a tela e o servidor', () => {
    expect(saldoDePontos(5, [3, 2], [4, 4])).toBe(2);
  });

  it('diminuir devolve ponto', () => {
    expect(saldoDePontos(0, [3, 2], [1, 2])).toBe(2);
  });

  it('não esconde saldo negativo', () => {
    expect(saldoDePontos(-3, [5], [4])).toBe(-2);
    expect(saldoDePontos(1, [0], [4])).toBe(-3);
  });

  it('sem limites não há saldo', () => {
    expect(saldoDePontos(0, [0], [9], true)).toBeNull();
  });
});

describe('cabeNoTeto', () => {
  const valores = { base: 6, nivel: 3, adicionados: 1 };

  it('a soma dos três pode chegar ao teto, não passar', () => {
    expect(cabeNoTeto(valores, 10)).toBe(true);
    expect(cabeNoTeto(valores, 9)).toBe(false);
  });

  it('sem limitador ou sem limites, cabe', () => {
    expect(cabeNoTeto(valores, null)).toBe(true);
    expect(cabeNoTeto(valores, 1, true)).toBe(true);
  });
});

describe('custoProximoNivel', () => {
  const vantagem = { formula: 'nivel*3', custoBase: 0, modo: 'TOTAL' as const };

  it('cobra o custo do próximo nível menos o que a ficha já pagou', () => {
    expect(custoProximoNivel({ ...vantagem, nivelAtual: 1, custoPago: 3 })).toBe(3);
  });

  it('vantagem dada de graça cobra o custo inteiro do próximo nível', () => {
    expect(custoProximoNivel({ ...vantagem, nivelAtual: 1, custoPago: 0 })).toBe(6);
  });

  it('sem a vantagem, é o custo do nível 1', () => {
    expect(custoProximoNivel({ ...vantagem, nivelAtual: 0, custoPago: 0 })).toBe(3);
  });

  it('no modo POR_NIVEL é o preço do nível novo, pago o que for', () => {
    expect(
      custoProximoNivel({ ...vantagem, modo: 'POR_NIVEL', nivelAtual: 2, custoPago: 0 }),
    ).toBe(9);
  });

  it('vantagem comum custa no mínimo 1, nos dois modos', () => {
    const fixa = { formula: '4', custoBase: 0, nivelAtual: 1, custoPago: 4 };
    expect(custoProximoNivel({ ...fixa, modo: 'TOTAL' })).toBe(1);
    expect(custoProximoNivel({ ...fixa, modo: 'POR_NIVEL' })).toBe(4);
    for (const modo of ['TOTAL', 'POR_NIVEL'] as const) {
      expect(custoProximoNivel({ ...fixa, formula: '0', nivelAtual: 0, custoPago: 0, modo })).toBe(1);
      expect(custoProximoNivel({ ...fixa, formula: '0', nivelAtual: 0, custoPago: 0, modo, tipo: 'TITULO' })).toBe(0);
    }
  });

  it('devolve null quando a fórmula falha', () => {
    expect(custoProximoNivel({ ...vantagem, formula: 'XYZ', nivelAtual: 1, custoPago: 0 })).toBeNull();
  });
});

describe('custoAposBaixar', () => {
  const fixa = { formula: '4', custoBase: 0, primeiroPago: 1, modo: 'POR_NIVEL' as const };

  it('baixar devolve o preço do nível', () => {
    expect(custoAposBaixar({ ...fixa, nivel: 2, custoPago: 12 })).toBe(8);
  });

  it('nível 4 pago 4 no modo antigo: baixar não devolve nada, e subir de novo cobra o nível', () => {
    const pago = custoAposBaixar({ ...fixa, nivel: 3, custoPago: 4 });
    expect(pago).toBe(4);
    expect(custoProximoNivel({ ...fixa, nivelAtual: 3, custoPago: pago! })).toBe(4);
  });

  it('o nível 1 dado pela classe não custou: sobra só o que foi pago depois dele', () => {
    expect(custoAposBaixar({ ...fixa, primeiroPago: 2, nivel: 2, custoPago: 8 })).toBe(4);
    expect(custoAposBaixar({ ...fixa, primeiroPago: 2, nivel: 1, custoPago: 4 })).toBe(0);
  });

  it('nunca devolve null por 0 pago, e devolve null se a fórmula falhar', () => {
    expect(custoAposBaixar({ ...fixa, nivel: 1, custoPago: 0 })).toBe(0);
    expect(custoAposBaixar({ ...fixa, formula: 'XYZ', nivel: 1, custoPago: 4 })).toBeNull();
  });
});

describe('aplicarDistribuicao', () => {
  it('sem mudança devolve o snapshot igual, sem alterar o original', () => {
    const base = snapshot();
    expect(aplicarDistribuicao(base, nada, regras)).toEqual(snapshot());
    expect(base).toEqual(snapshot());
  });

  it('+1 em VIG soma 1 na vida e ajusta os membros, mantendo o bônus de cada um', () => {
    // 29% de 103 = 29; 50% de 103 = 51, mais 4 de vantagem
    const antes = snapshot();
    antes.vida.vidaTotal = 103;
    antes.vida.membros[1].vida = 55;
    const depois = aplicarDistribuicao(
      antes,
      { atributos: { [VIG + 100]: { base: 11 } }, aptidoes: {} },
      regras,
    );
    expect(depois.atributos[0]).toMatchObject({ base: 11, total: 11, impeto: 3.67 });
    expect(depois.vida.vidaTotal).toBe(104);
    expect(depois.vida.membros.map((m) => m.vida)).toEqual([30, 56]);
  });

  it('variação de nivel conta no total e a essência segue o piso da média', () => {
    const depois = aplicarDistribuicao(
      snapshot(),
      { atributos: { [SAB + 100]: { nivel: 1 } }, aptidoes: {} },
      regras,
    );
    // piso((10+7)/2)=8 para piso((10+8)/2)=9
    expect(depois.essencia!.total).toBe(11);
    expect(depois.vida.vidaTotal).toBe(100);
  });

  it('bônus com parcela de vantagem mantém a parcela', () => {
    const depois = aplicarDistribuicao(
      snapshot(),
      { atributos: { [FOR + 100]: { base: 10 } }, aptidoes: {} },
      regras,
    );
    expect(depois.bonus[0]).toMatchObject({ base: 10, vantagens: 3, total: 13 });
  });

  it('aptidão soma a variação de base ao total', () => {
    const depois = aplicarDistribuicao(snapshot(), { atributos: {}, aptidoes: { 30: 5 } }, regras);
    expect(depois.aptidoes[0]).toMatchObject({ base: 5, total: 7 });
  });

  describe('vida e essência atuais', () => {
    const comAtuais = (rascunho: boolean): SnapshotFicha => {
      const s = snapshot();
      s.rascunho = rascunho;
      s.vida.vidaAtual = 70;
      s.essencia!.essenciaAtual = 6;
      s.vida.membros[0].danoRecebido = 29;
      s.vida.membros[1].danoRecebido = 0;
      return s;
    };
    const maisDois = { atributos: { [VIG + 100]: { base: 12 } }, aptidoes: {} };
    const menosQuatro = { atributos: { [VIG + 100]: { base: 6 } }, aptidoes: {} };

    it('em rascunho o atual acompanha o total, mantendo o que foi perdido', () => {
      const depois = aplicarDistribuicao(comAtuais(true), maisDois, regras);
      expect(depois.vida.vidaAtual).toBe(72);
      expect(depois.essencia!.essenciaAtual).toBe(7);
    });

    it('em rascunho o atual não fica negativo', () => {
      const s = comAtuais(true);
      s.vida.vidaAtual = 1;
      expect(aplicarDistribuicao(s, menosQuatro, regras).vida.vidaAtual).toBe(0);
    });

    it('fora do rascunho o atual só é limitado ao novo total', () => {
      expect(aplicarDistribuicao(comAtuais(false), maisDois, regras).vida.vidaAtual).toBe(70);
      const cheia = comAtuais(false);
      cheia.vida.vidaAtual = 100;
      expect(aplicarDistribuicao(cheia, menosQuatro, regras).vida.vidaAtual).toBe(96);
    });

    it('marca o membro perdido quando o dano alcança a vida', () => {
      const depois = aplicarDistribuicao(comAtuais(false), nada, regras);
      expect(depois.vida.membros.map((m) => m.perdido)).toEqual([true, false]);
    });

    it('campo ausente fica ausente', () => {
      const depois = aplicarDistribuicao(snapshot(), maisDois, regras);
      expect('vidaAtual' in depois.vida).toBe(false);
      expect('essenciaAtual' in depois.essencia!).toBe(false);
      expect('perdido' in depois.vida.membros[0]).toBe(false);
    });
  });

  it('essência e ameaça desligadas seguem nulas na prévia', () => {
    const depois = aplicarDistribuicao({ ...snapshot(), essencia: null, ameaca: null }, nada, regras);
    expect(depois.essencia).toBeNull();
    expect(depois.ameaca).toBeNull();
  });
});

describe('ajuste do Mestre', () => {
  it('entra no total de cada número', () => {
    expect(atributoTotal({ base: 2, nivel: 1, outros: 0, ajuste: -5 })).toBe(-2);
    expect(aptidaoTotal({ base: 2, sorte: 0, classe: 0, outros: 0, ajuste: 3 })).toBe(5);
    expect(bonusTotal({ base: 2, vantagens: 0, classe: 0, itens: 0, gloria: 0, outros: 0, ajuste: 1 })).toBe(3);
    expect(vidaTotal({ vig: 10, nivel: 1, vt: 0, itens: 0, renascimentos: 0, outros: 0, ajuste: 2 })).toBe(13);
    expect(essenciaTotal({ vig: 4, sab: 4, nivel: 0, renascimentos: 0, vantagens: 0, itens: 0, outros: 0, ajuste: 2 })).toBe(6);
    expect(ameacaTotal({ nivel: 2, itens: 0, titulos: 0, renascimentos: 0, outros: 0, ajuste: -1 })).toBe(1);
  });

  it('vida, essência, ameaça e membro não passam de zero para baixo', () => {
    expect(vidaTotal({ vig: 1, nivel: 0, vt: 0, itens: 0, renascimentos: 0, outros: 0, ajuste: -9 })).toBe(0);
    expect(essenciaTotal({ vig: 2, sab: 2, nivel: 0, renascimentos: 0, vantagens: 0, itens: 0, outros: 0, ajuste: -9 })).toBe(0);
    expect(ameacaTotal({ nivel: 1, itens: 0, titulos: 0, renascimentos: 0, outros: 0, ajuste: -9 })).toBe(0);
    expect(vidaDoMembro(10, 0.5, -9)).toBe(0);
  });

  it('na distribuição, o total de vida e essência para em zero', () => {
    const base = snapshot();
    base.vida.vidaTotal = 3;
    base.essencia!.total = 2;
    const depois = aplicarDistribuicao(base, { atributos: { 101: { base: 0 } }, aptidoes: {} }, regras);
    expect(depois.vida.vidaTotal).toBe(0);
    expect(depois.essencia!.total).toBe(0);
  });

  it('na distribuição, usa o bruto que o resumo mandou; sem ele, refaz pelas partes', () => {
    const s = snapshot();
    s.vida.vidaTotal = 0;
    s.essencia!.total = 0;
    const mudancas = { atributos: { 101: { base: 13 } }, aptidoes: {} };
    const com = aplicarDistribuicao(comBrutos(s, { vidaBruta: -20, essenciaBruta: -20 }), mudancas, regras);
    expect(com.vida.vidaTotal).toBe(0);
    expect(com.essencia!.total).toBe(0);
    const sem = aplicarDistribuicao(comBrutos(s, {}), mudancas, regras);
    expect(sem.vida.vidaTotal).toBe(3);
    expect(sem.essencia!.total).toBe(2);
  });

  it('na distribuição, a conta parte do total bruto e não do já cortado em zero', () => {
    // Vigor 10 + nível 2 + ajuste = bruto; essência = (10+7)/2 + nível 2 + ajuste
    const cortada = (ajusteVida: number, ajusteEssencia: number) => {
      const s = snapshot();
      s.vida = { ...s.vida, vidaTotal: 0, ajuste: ajusteVida };
      s.essencia = { ...s.essencia!, total: 0, ajuste: ajusteEssencia };
      return aplicarDistribuicao(s, { atributos: { 101: { base: 13 } }, aptidoes: {} }, regras);
    };
    expect(cortada(-20, -20).vida.vidaTotal).toBe(0);
    expect(cortada(-20, -20).essencia!.total).toBe(0);
    expect(cortada(-14, -11).vida.vidaTotal).toBe(1);
    expect(cortada(-14, -11).essencia!.total).toBe(1);
  });
});

describe('vida inicial e ameaça das etapas', () => {
  const parcelas = { vig: -8, nivel: 1, vt: 0, itens: 0, renascimentos: 0, outros: 0 };

  it('a vida inicial entra na soma antes do corte em zero; sem o campo, a conta antiga', () => {
    expect(vidaComInicial({ ...parcelas, inicial: 15 })).toBe(8);
    expect(vidaComInicial(parcelas)).toBe(0);
  });

  it('cada renascimento e cada ascensão somam o valor do jogo', () => {
    expect(ameacaDasEtapas({ renascimentos: 5, ascensoes: 4, porRenascimento: 5, porAscensao: 2 })).toBe(33);
  });
});
