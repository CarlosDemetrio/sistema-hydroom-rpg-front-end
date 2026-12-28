import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { PainelLeituraService } from '../pages/dashboard/painel-leitura.service';
import { BonusNaLinhaService } from './bonus-na-linha.service';

const origem = (valor: number) => ({ origem: 'CLASSE' as const, nome: 'Guerreiro', valor, insolitus: false, formula: null, atributos: null });
const resumo = (bonus: number) => ({
  bonusTotais: { Reflexo: bonus },
  origens: {
    bonus: [{ nome: 'Reflexo', total: bonus, origens: [origem(bonus)] }],
    aptidoes: [{ nome: 'Reflexo', total: 2, origens: [origem(2)] }],
  },
});

function montar() {
  const pedidos: Subject<unknown>[] = [];
  const getFichaResumo = vi.fn(() => {
    const pedido = new Subject<unknown>();
    pedidos.push(pedido);
    return pedido;
  });
  TestBed.configureTestingModule({
    providers: [
      BonusNaLinhaService,
      { provide: FichaBusinessService, useValue: { ligaNaConfiguracao: (jogoId: number) => jogoId === 10 } },
      { provide: PainelLeituraService, useValue: { getFichaResumo } },
      { provide: PartesJogoService, useValue: { dadoDosTestes: () => 20, reler: vi.fn() } },
    ],
  });
  return { bonus: TestBed.inject(BonusNaLinhaService), pedidos };
}

describe('BonusNaLinhaService', () => {
  it('bônus e aptidão com o mesmo nome: a gaveta abre o que foi tocado', () => {
    const { bonus, pedidos } = montar();
    bonus.lerResumo(1);
    pedidos[0].next(resumo(5));
    const ficha = { id: 1, nome: 'Aria' };

    bonus.abrirConta(10, ficha, { tipo: 'APTIDAO', nome: 'Reflexo', total: 2, origens: [] });
    expect(bonus.conta()?.total).toBe(2);
    bonus.abrirConta(10, ficha, { tipo: 'BONUS', nome: 'Reflexo', total: 5, origens: [] });
    expect(bonus.conta()?.total).toBe(5);
  });

  it('(FE-171) a gaveta só liga para o Mestre do jogo da ficha aberta nela', () => {
    const { bonus } = montar();
    expect(bonus.comLigacao()).toBe(false);
    const ficha = { id: 1, nome: 'Aria' };

    bonus.abrirConta(10, ficha, { tipo: 'BONUS', nome: 'Reflexo', total: 5, origens: [] });
    expect(bonus.comLigacao()).toBe(true);
    bonus.abrirConta(11, ficha, { tipo: 'BONUS', nome: 'Reflexo', total: 5, origens: [] });
    expect(bonus.comLigacao()).toBe(false);
  });

  it('a resposta vencida não sobrescreve a mais nova', () => {
    const { bonus, pedidos } = montar();
    bonus.lerResumo(1);
    bonus.lerResumo(1);
    pedidos[1].next(resumo(7));
    pedidos[0].next(resumo(5));
    expect(bonus.resumos()[1].resumo?.bonusTotais['Reflexo']).toBe(7);
  });


  it('(FE-189) a vantagem do item diz de onde vem na linha do Mestre', () => {
    const { bonus } = montar();
    const minhas = [{ id: -12, vantagemConfigId: 12, nomeVantagem: 'Força Bruta', nivelAtual: 2, nivelMaximo: 5,
      custoPago: 0, pelosItens: ['Anel da Força'] }];
    Object.assign(TestBed.inject(PainelLeituraService), {
      listVantagens: () => of(minhas),
      listConfigVantagens: () => of([{ id: 12, descricaoEfeito: 'Bate mais forte', tipoVantagem: 'VANTAGEM' }]),
    });
    bonus.lerVantagens(10, 1);
    expect(bonus.vantagens()[1].lista[0].descricao).toBe('Pelo item: Anel da Força\n\nBate mais forte');
  });
});
