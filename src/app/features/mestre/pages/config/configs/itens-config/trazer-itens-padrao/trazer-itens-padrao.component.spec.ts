/** "Trazer itens do padrão" (FE-166) */
import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { TrazerItensPadraoComponent } from './trazer-itens-padrao.component';

registrarInputs(IconeItemComponent, ['imagem', 'icone', 'categoria']);

const item = (nome: string, situacao = 'NOVO', avisos: string[] = []) => ({
  nome, tipo: 'Aventura', raridade: 'Comum', icone: null, peso: 1, preco: 1250, moeda: 'Prata', situacao, avisos,
});

const CATALOGO = [
  item('Corda', 'NOVO', ['Preço arredondado para 1250 Prata.', 'Sem efeito: não há o bônus no jogo.']),
  item('Tocha'),
  item('Mapa', 'APAGADO'),
  item('Espada', 'JA_EXISTE'),
];

async function montar(itens: unknown[] = CATALOGO) {
  const api = {
    listItensPadrao: vi.fn(() => of(itens)),
    trazerItensPadrao: vi.fn((..._a: unknown[]): unknown => of({ criados: 2, restaurados: 0, ignorados: 0, avisos: [] })),
  };
  TestBed.configureTestingModule({ providers: [{ provide: ConfigApiService, useValue: api }] });
  const fixture = TestBed.createComponent(TrazerItensPadraoComponent);
  const comp = fixture.componentInstance as any;
  const definir = (nome: string, valor: unknown) => {
    const no = comp[nome][SIGNAL];
    no.applyValueToInputSignal(no, valor);
  };
  definir('jogoId', 10);
  definir('moedas', [{ nome: 'Prata', valorBase: 1, precoCatalogo: true }, { nome: 'Ouro', valorBase: 100 }]);
  comp.visivel.set(true);
  document.body.appendChild(fixture.nativeElement);
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  return { fixture, comp, api, atualizar };
}

const texto = () => document.body.textContent!.replace(/\s+/g, ' ');
const botao = (rotulo: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(rotulo))!;

describe('TrazerItensPadraoComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('nada vem marcado, e "Marcar todos os novos" não marca os apagados', async () => {
    const t = await montar();
    expect(t.comp.marcados().size).toBe(0);
    expect(botao('Trazer itens').disabled).toBe(true);
    expect(texto()).toContain('1 item com o mesmo nome já está no jogo e não muda.');
    expect(texto()).not.toContain('Espada');

    botao('Marcar todos os novos').click();
    await t.atualizar();

    expect([...t.comp.marcados()]).toEqual(['Corda', 'Tocha']);
    expect(botao('Trazer 2 itens').disabled).toBe(false);
  });

  it('o envio leva só os marcados, inclusive os que a busca escondeu depois', async () => {
    const t = await montar();
    t.comp.marcar('Corda', true);
    t.comp.busca.set('Tocha');
    await t.atualizar();
    expect(texto()).not.toContain('Corda');

    botao('Trazer 1 item').click();

    expect(t.api.trazerItensPadrao).toHaveBeenCalledExactlyOnceWith(10, ['Corda'], expect.anything());
  });

  it('avisos de preço e de efeito aparecem na linha antes de enviar', async () => {
    await montar();

    expect(texto()).toContain('Preço arredondado para 1250 Prata.');
    expect(texto()).toContain('Sem efeito: não há o bônus no jogo.');
    expect(texto()).toContain('Aventura · Comum · 12 Ouro e 50 Prata');
    expect(texto()).toContain('Você apagou este. Marcar traz de volta como estava.');
  });

  it('erro mostra a mensagem do servidor e mantém as marcas', async () => {
    const t = await montar();
    t.api.trazerItensPadrao.mockReturnValue(throwError(() => ({ error: { message: 'Sem moeda de preço' } })));
    const recarregar = vi.fn();
    t.comp.trazidos.subscribe(recarregar);
    t.comp.marcar('Tocha', true);
    t.comp.trazer();
    await t.atualizar();

    expect(texto()).toContain('Sem moeda de preço');
    expect([...t.comp.marcados()]).toEqual(['Tocha']);
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('sucesso diz quantos vieram, mostra os avisos e pede a releitura', async () => {
    const t = await montar();
    t.api.trazerItensPadrao.mockReturnValue(of({ criados: 11, restaurados: 1, ignorados: 0, avisos: ['Corda: sem efeito.'] }));
    const recarregar = vi.fn();
    t.comp.trazidos.subscribe(recarregar);
    t.comp.marcar('Tocha', true);
    t.comp.trazer();
    await t.atualizar();

    expect(texto()).toContain('12 itens trazidos.');
    expect(texto()).toContain('Corda: sem efeito.');
    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('jogo com tudo: diz que já tem todos os itens', async () => {
    await montar([item('Espada', 'JA_EXISTE')]);

    expect(texto()).toContain('Seu jogo já tem todos os itens do padrão.');
    expect(botao('Trazer')).toBeUndefined();
  });

  it('enviando, não deixa fechar; a resposta chega e a lista é relida', async () => {
    const t = await montar();
    const resposta = new Subject<unknown>();
    t.api.trazerItensPadrao.mockReturnValue(resposta);
    const recarregar = vi.fn();
    t.comp.trazidos.subscribe(recarregar);
    t.comp.marcar('Tocha', true);
    t.comp.trazer();
    await t.atualizar();

    expect(botao('Cancelar').disabled).toBe(true);
    expect(document.querySelector('.p-dialog-close-button')).toBeNull();

    resposta.next({ criados: 1, restaurados: 0, ignorados: 0, avisos: [] });
    await t.atualizar();

    expect(recarregar).toHaveBeenCalledTimes(1);
    expect(botao('Fechar').disabled).toBe(false);
  });

  it.each([
    [0, 1, '1 item já estava no jogo.'],
    [0, 3, '3 itens já estavam no jogo.'],
    [2, 1, '2 itens trazidos. 1 item já estava no jogo.'],
  ])('%i trazidos e %i ignorados: diz o que já estava', async (criados, ignorados, frase) => {
    const t = await montar();
    t.api.trazerItensPadrao.mockReturnValue(of({ criados, restaurados: 0, ignorados, avisos: [] }));
    t.comp.marcar('Tocha', true);
    t.comp.trazer();
    await t.atualizar();

    expect(texto()).toContain(frase);
    expect(texto()).not.toContain('0 itens trazidos');
  });
});
