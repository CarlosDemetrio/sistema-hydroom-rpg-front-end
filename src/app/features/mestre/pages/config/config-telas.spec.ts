import { describe, expect, it } from 'vitest';
import { CONFIG_ROUTES } from '../../../../app.routes';
import { GRUPOS_CONFIG, TELAS_CONFIG, acharTelas } from './config-telas';

const rotas = (texto: string) => acharTelas(texto).map(t => t.rota);

describe('config-telas', () => {
  it('cada uma das 24 rotas das configurações está em um grupo só', () => {
    const doRoteador = CONFIG_ROUTES.map(r => r.path).filter(Boolean).sort();

    expect(doRoteador).toHaveLength(24);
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
