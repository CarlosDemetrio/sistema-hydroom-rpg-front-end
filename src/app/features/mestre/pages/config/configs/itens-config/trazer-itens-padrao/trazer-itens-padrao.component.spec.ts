/** "Trazer itens do padrão" (FE-166) */
import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { TrazerItensPadraoComponent } from './trazer-itens-padrao.component';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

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

    expect(texto()).toContain('Preço arredondado para 12 Ouro e 50 Prata.');
    expect(texto()).not.toContain('1250 Prata');
    expect(texto()).toContain('Sem efeito: não há o bônus no jogo.');
    expect(texto()).toMatch(/Aventura · Comum ?12 Ouro e 50 Prata/);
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

  it.each([
    [['Corda: Preço arredondado para 1250 Prata.'], '1 preço arredondado para cima'],
    [['Corda: Preço arredondado para 1250 Prata.', 'Tocha: Preço arredondado para 2 Prata.'], '2 preços arredondados para cima'],
  ])('o resumo conta os preços arredondados e guarda a lista recolhida', async (arredondados, contagem) => {
    const t = await montar();
    t.api.trazerItensPadrao.mockReturnValue(
      of({ criados: 2, restaurados: 0, ignorados: 0, avisos: [...arredondados, 'Mapa: sem efeito.'] }),
    );
    t.comp.marcar('Tocha', true);
    t.comp.trazer();
    await t.atualizar();

    expect(texto()).toContain(contagem);
    expect(texto()).toContain('Mapa: sem efeito.');
    expect(texto()).not.toContain('Corda:');
    expect(botao('Ver os preços').getAttribute('aria-expanded')).toBe('false');

    botao('Ver os preços').click();
    await t.atualizar();

    expect(texto()).toContain('Corda: Preço arredondado para 12 Ouro e 50 Prata.');
    expect(botao('Esconder os preços').getAttribute('aria-expanded')).toBe('true');
  });

  it('sem as moedas, a frase do preço fica como o servidor mandou (FE-175)', async () => {
    const t = await montar();
    const no = t.comp.moedas[SIGNAL];
    no.applyValueToInputSignal(no, []);
    await t.atualizar();

    expect(texto()).toContain('Preço arredondado para 1250 Prata.');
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

  describe('servidor demorando', () => {
    const DEMORA = 'O servidor está demorando. Você pode fechar e conferir o catálogo depois.';
    const xis = () => document.querySelector<HTMLButtonElement>('.p-dialog-close-button');

    afterEach(() => vi.useRealTimers());

    async function enviando() {
      const t = await montar();
      const resposta = new Subject<unknown>();
      t.api.trazerItensPadrao.mockReturnValue(resposta);
      const recarregar = vi.fn();
      t.comp.trazidos.subscribe(recarregar);
      t.comp.marcar('Tocha', true);
      vi.useFakeTimers();
      t.comp.trazer();
      const passar = (ms: number) => {
        vi.advanceTimersByTime(ms);
        t.fixture.detectChanges();
      };
      passar(0);
      return { ...t, resposta, recarregar, passar };
    }

    it('só depois de 20 s libera o Fechar e o X, com a frase', async () => {
      const t = await enviando();

      t.passar(19_999);
      expect(texto()).not.toContain(DEMORA);
      expect(botao('Cancelar').disabled).toBe(true);
      expect(xis()).toBeNull();

      t.passar(1);
      expect(texto()).toContain(DEMORA);
      expect(botao('Fechar').disabled).toBe(false);
      expect(xis()).not.toBeNull();
      expect(botao('Trazer 1 item').disabled).toBe(true);

      botao('Fechar').click();
      expect(t.comp.visivel()).toBe(false);
    });

    it('a resposta que chega com a janela aberta tira a frase e relê a lista', async () => {
      const t = await enviando();
      t.passar(20_000);

      t.resposta.next({ criados: 1, restaurados: 0, ignorados: 0, avisos: [] });
      t.passar(0);

      expect(texto()).not.toContain(DEMORA);
      expect(texto()).toContain('1 item trazido.');
      expect(t.recarregar).toHaveBeenCalledTimes(1);
    });

    it('resposta antes dos 20 s não deixa a frase para depois', async () => {
      const t = await enviando();
      t.resposta.error({ status: 500 });
      t.passar(20_000);

      expect(texto()).not.toContain(DEMORA);
    });

    it('a resposta que chega depois de fechada é ignorada', async () => {
      const t = await enviando();
      const aviso = vi.spyOn(console, 'warn');
      t.passar(20_000);
      t.fixture.destroy();

      t.resposta.next({ criados: 1, restaurados: 0, ignorados: 0, avisos: [] });
      // Sem a guarda o Angular avisa NG0953: emitir numa saída destruída
      expect(aviso).not.toHaveBeenCalled();
      aviso.mockRestore();
    });
  });
});
