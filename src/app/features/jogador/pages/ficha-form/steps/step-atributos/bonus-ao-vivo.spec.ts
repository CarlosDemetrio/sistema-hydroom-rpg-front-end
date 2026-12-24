import { alimenta, faltaUmPara, juntar } from './bonus-ao-vivo';

describe('bônus ao vivo', () => {
  it('só conta a sigla inteira', () => {
    expect(alimenta('(INT + SAB) / 3', 'INT')).toBe(true);
    expect(alimenta('(INTU + SAB) / 3', 'INT')).toBe(false);
    expect(alimenta(null, 'INT')).toBe(false);
  });

  it('diz quando um ponto a mais faz o bônus subir', () => {
    const atributos = [{ sigla: 'VIG', nome: 'Vigor', total: 7 }];
    const bonus = [{ nome: 'Bloqueio', formula: 'VIG / 3' }];

    expect(faltaUmPara(atributos, bonus, 1)).toEqual({ atributo: 'Vigor', bonus: 'Bloqueio' });
    expect(faltaUmPara([{ ...atributos[0], total: 8 }], bonus, 1)).toBeNull();
  });

  it('fórmula inválida não quebra nem promete nada', () => {
    const atributos = [{ sigla: 'VIG', nome: 'Vigor', total: 8 }];

    expect(faltaUmPara(atributos, [{ nome: 'X', formula: 'VIG / (' }], 1)).toBeNull();
  });

  it('junta nomes em português', () => {
    expect(juntar(['B.B.A'])).toBe('B.B.A');
    expect(juntar(['B.B.A', 'Esquiva', 'Reflexo'])).toBe('B.B.A, Esquiva e Reflexo');
  });
});
