import { describe, expect, it } from 'vitest';
import { CONFIG_ROUTES } from '../../../../app.routes';
import { PARTES } from '@core/services/regras/partes.catalogo';
import { GRUPOS_CONFIG, TELAS_CONFIG, acharTelas } from './config-telas';

const rotas = (texto: string) => acharTelas(texto).map(t => t.rota);

describe('config-telas', () => {
  it('cada uma das 26 rotas das configurações está em um grupo só', () => {
    const doRoteador = CONFIG_ROUTES.map(r => r.path).filter(Boolean).sort();

    expect(doRoteador).toHaveLength(26);
    expect(GRUPOS_CONFIG.flatMap(g => g.itens.filter(i => !i.endereco).map(i => i.rota)).sort()).toEqual(doRoteador);
  });

  it.each([['peso', 'regras'], ['raca', 'racas'], ['RAÇA', 'racas'], ['dinheiro', 'moedas'], ['veneno', 'condicoes'],
    ['renascimento', 'regras'], ['águia', 'companheiro-modelos'], ['lobo', 'companheiro-modelos'], ['montaria', 'companheiro-modelos'],
    ['invocação', 'companheiro-modelos'], ['capanga', 'companheiro-modelos'], ['pet', 'companheiro-modelos'], ['ascensao', 'regras'], ['sessão', 'regras'], ['glória', 'regras']])(
    '"%s" acha %s', (texto, rota) => {
      expect(rotas(texto)).toContain(rota);
    });

  // O nome vem antes da palavra, e a palavra antes da descrição: é o que o Enter abre
  it.each([['vantagens', 'vantagens'], ['itens', 'itens'], ['habilidades', 'habilidades'], ['nivel', 'niveis'], ['nível', 'niveis']])(
    'o primeiro resultado de "%s" é %s', (texto, rota) => {
      expect(rotas(texto)[0]).toBe(rota);
    });

  it.each(['peso', 'dinheiro'])('"%s" acha uma tela só', (texto) => {
    expect(rotas(texto)).toHaveLength(1);
  });

  it('(FE-171) Modelos de companheiro não repete o ícone de Raças', () => {
    const icone = (rota: string) => TELAS_CONFIG.find((t) => t.rota === rota)!.icon;

    expect(icone('companheiro-modelos')).not.toBe(icone('racas'));
  });

  it('sem texto devolve todas, e texto sem dono não devolve nenhuma', () => {
    expect(acharTelas('')).toEqual(TELAS_CONFIG);
    expect(acharTelas('xyz')).toEqual([]);
  });
});

describe('config-telas: palavras da ficha (FE-226)', () => {
  it.each([['BBA', 'bonus'], ['B.B.A', 'bonus'], ['ataque', 'bonus'], ['iniciativa', 'regras'], ['vida', 'regras'],
    ['ímpeto', 'atributos'], ['dano', 'regras'], ['ameaça', 'regras'], ['conflito', 'regras'], ['influência', 'regras'],
    ['sorte', 'regras'], ['aprovar', 'regras'], ['d20', 'regras'], ['efeito', 'condicoes'], ['exportar', 'exportar'],
    ['importar', 'exportar'], ['mesa online', 'regras'], ['dado', 'regras'], ['jogar à distância', 'regras'],
    ['sobrecarga', 'regras'], ['braço', 'membros-corpo'], ['limitador', 'niveis'], ['essência', 'regras']])(
    '"%s" acha %s', (texto, rota) => expect(rotas(texto)).toContain(rota));

  it('"ataque" abre Bônus, e não Habilidades', () => expect(rotas('ataque')[0]).toBe('bonus'));

  it('acha pelo nome das partes de Regras do jogo', () => {
    for (const parte of PARTES) expect(rotas(parte.nome), parte.nome).toContain('regras');
  });

  it('acha pelo nome do que está cadastrado no jogo, com ou sem os pontos', () => {
    const cadastrados = { bonus: ['Q.Z.X'], atributos: ['Carisma', 'CAR'] };
    expect(acharTelas('qzx', cadastrados).map(t => t.rota)).toEqual(['bonus']);
    expect(acharTelas('carisma', cadastrados).map(t => t.rota)).toEqual(['atributos']);
    expect(rotas('carisma')).toEqual([]);
  });

  it('exportar leva a Meus jogos e não entra no menu', () => {
    expect(acharTelas('exportar')[0].endereco).toBe('/mestre/jogos');
    expect(TELAS_CONFIG.map(t => t.rota)).not.toContain('exportar');
  });
});
