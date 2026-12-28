import { describe, expect, it } from 'vitest';

import type { Jogada, PessoaDaMesa } from '@core/models/mesa.model';
import { arrumar, quemRolou } from './lugares';

const pessoa = (nome: string, extra: Partial<PessoaDaMesa> = {}): PessoaDaMesa =>
  ({ nome, mestre: false, eu: false, fora: false, ...extra });
const mestre = pessoa('Mestre', { mestre: true });
const mesa = (quantas: number) => [mestre, ...Array.from({ length: quantas - 1 }, (_, i) => pessoa(`J${i + 1}`))];
const onde = (pessoas: PessoaDaMesa[]) => arrumar(pessoas).map((l) => `${l.pessoa.nome} ${l.onde} ${l.fileira}`);

describe('arrumar', () => {
  it('2, 5 e 8 pessoas, cada uma no lugar da maquete', () => {
    const oito = [
      'Mestre cabeceira 0', 'J1 pe 0', 'J2 esquerda 1', 'J3 direita 1', 'J4 esquerda 2', 'J5 direita 2',
      'J6 esquerda 3', 'J7 direita 3',
    ];
    expect(onde(mesa(2))).toEqual(oito.slice(0, 2));
    expect(onde(mesa(5))).toEqual(oito.slice(0, 5));
    expect(onde(mesa(8))).toEqual(oito);
  });

  it('de 2 até 9, entrar mais uma não muda o lugar de quem já estava', () => {
    for (let n = 2; n < 9; n++) {
      expect(onde(mesa(n + 1)).slice(0, n)).toEqual(onde(mesa(n)));
    }
  });

  it('o Mestre vai para a cabeceira mesmo chegando depois', () => {
    expect(onde([pessoa('J1'), mestre, pessoa('J2')]))
      .toEqual(['Mestre cabeceira 0', 'J1 pe 0', 'J2 esquerda 1']);
  });

  it('sem Mestre não quebra; um segundo Mestre senta como os outros', () => {
    expect(onde([pessoa('J1'), pessoa('J2')])).toEqual(['J1 pe 0', 'J2 esquerda 1']);
    expect(onde([mestre, pessoa('Outro', { mestre: true })])).toEqual(['Mestre cabeceira 0', 'Outro pe 0']);
    expect(arrumar([])).toEqual([]);
  });
});

describe('quemRolou', () => {
  const pessoas = [mestre, pessoa('Bia', { fichaId: 7 }), pessoa('Duda', { fichaId: 8 })];
  const jogada = (extra: object) => ({ id: 'a', quem: 'Bia', ...extra }) as Jogada;

  it('pela ficha, mesmo com outro nome na jogada', () => {
    expect(quemRolou(jogada({ quem: 'Outro nome', fichaId: 8 }), pessoas)?.nome).toBe('Duda');
  });

  it('sem ficha, pelo nome (jogador e só o total)', () => {
    expect(quemRolou(jogada({}), pessoas)?.nome).toBe('Bia');
    expect(quemRolou(jogada({ soTotal: true, fichaId: 8 }), pessoas)?.nome).toBe('Bia');
  });

  it('nome repetido, NPC ou nenhuma jogada não acendem ninguém', () => {
    expect(quemRolou(jogada({}), [...pessoas, pessoa('Bia')])).toBeNull();
    expect(quemRolou(jogada({ quem: 'Goblin', fichaId: 99, npc: true }), pessoas)).toBeNull();
    expect(quemRolou(null, pessoas)).toBeNull();
  });
});
