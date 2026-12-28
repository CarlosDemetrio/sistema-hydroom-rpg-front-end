import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Desfecho, Lance } from '@core/models/conflito.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { conflito, lutador, tela } from './conflito.testing';
import { dados, frase } from './conflito.textos';
import { ConflitoComponent } from './conflito.component';

const passar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const lance = (desfecho: Desfecho, extra: Partial<Lance> = {}): Lance => ({
  rodada: 1, lado: 0, quem: 0, alvo: 0, d20Ataque: 14, ataque: 21, d20Defesa: 9, defesa: 12, desfecho,
  danoNoAlvo: 9, danoEmQuem: 0, vidaDoAlvo: 15, vidaDeQuem: 24, ...extra,
});

import { ItemConflito } from '@core/models/conflito.model';
import { quemVenceu } from './conflito.textos';

describe('frases do relato', () => {
  const nomes = [['Grub', 'Mira'], ['Tomas']];

  it('as onze frases', () => {
    const casos: [Desfecho, Partial<Lance>, string][] = [
      ['ACERTOU', {}, 'Grub acertou Tomas: 9 de dano'],
      ['DEFENDEU', { danoNoAlvo: 0 }, 'Tomas se defendeu de Grub'],
      ['SUPER_ACERTO', { danoNoAlvo: 18 }, '20! Grub acertou em cheio Tomas: 18 de dano'],
      ['SUPER_DEFESA', { danoNoAlvo: 0 }, '20! Tomas se defendeu de Grub'],
      ['ERRO_FATAL', { danoNoAlvo: 0, danoEmQuem: 30 }, '1! Grub errou feio e tomou 30'],
      ['DESCUIDO_FATAL', { danoNoAlvo: 42 }, '1! Tomas se descuidou e tomou 42'],
      ['DOIS_ERROS', { danoNoAlvo: 15, danoEmQuem: 18 }, '1 dos dois! Grub tomou 18 e Tomas tomou 15'],
      ['COMECA_MAGIA', { quem: 1, alvo: -1, danoNoAlvo: 0 }, 'Mira começa a preparar uma magia'],
      ['PREPARA_MAGIA', { quem: 1, alvo: -1, danoNoAlvo: 0 }, 'Mira continua preparando'],
      ['PERDE_MAGIA', { quem: 1, alvo: -1, danoNoAlvo: 0 }, 'Mira perde a magia'],
      ['SOLTA_MAGIA', { quem: 1, danoNoAlvo: 52 }, 'Mira solta a magia em Tomas: 52 de dano'],
    ];
    for (const [desfecho, extra, esperado] of casos) expect(frase(lance(desfecho, extra), nomes)).toBe(esperado);
  });

  it('quem chega a zero no lance caiu, e nunca "morreu"', () => {
    expect(frase(lance('ACERTOU', { vidaDoAlvo: 0 }), nomes)).toBe('Grub acertou Tomas: 9 de dano. Tomas caiu.');
    expect(frase(lance('DOIS_ERROS', { danoEmQuem: 9, vidaDeQuem: 0, vidaDoAlvo: 0 }), nomes))
      .toBe('1 dos dois! Grub tomou 9 e Tomas tomou 9. Grub caiu. Tomas caiu.');
  });

  it('alvo -1 não quebra, e os dados embaixo seguem o desfecho', () => {
    expect(frase(lance('SOLTA_MAGIA', { alvo: -1, danoNoAlvo: 0 }), nomes)).toContain('sem alvo');
    expect(dados(lance('ACERTOU'))).toBe('d20 14 + 7 = 21 contra d20 9 + 3 = 12');
    expect(dados(lance('PERDE_MAGIA', { d20Ataque: 10, ataque: 14, defesa: 15, alvo: -1 })))
      .toBe('d20 10 + 4 = 14, precisava de 15');
    expect(dados(lance('SOLTA_MAGIA'))).toBe('');
    expect(dados(lance('COMECA_MAGIA', { alvo: -1 }))).toBe('');
  });
});

describe('ConflitoComponent', () => {
  const api = { buscar: vi.fn(), aplicar: vi.fn(), desfazer: vi.fn(), apagar: vi.fn(), lutar: vi.fn(), relato: vi.fn() };
  const jogoId = signal(7);

  beforeAll(() => prepararAjuda());
  beforeEach(() => {
    vi.resetAllMocks();
    jogoId.set(7);
    api.buscar.mockReturnValue(of(conflito()));
  });

  async function montar() {
    const params = new BehaviorSubject(convertToParamMap({ id: '5' }));
    const view = await render(ConflitoComponent, {
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: ConflitoApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: jogoId } },
        { provide: TelaCelular, useValue: tela },
      ],
    });
    const router = view.fixture.debugElement.injector.get(Router);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const assentar = async () => {
      await passar(10);
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await assentar();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const clicar = async (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      await assentar();
    };
    const confirmar = async (nome: string) => {
      const botoes = screen.getAllByRole('button', { name: nome });
      fireEvent.click(botoes[botoes.length - 1]);
      await assentar();
    };
    const botao = (nome: string) => screen.queryByRole('button', { name: nome });
    return { view, params, navegar, assentar, texto, clicar, confirmar, botao };
  }

  it('não aplicado: quem venceu, de pé antes dos caídos e as três ações', async () => {
    const t = await montar();
    expect(t.texto()).toContain('Goblins venceram em 4 rodadas');
    expect(t.texto()).toContain('Vida 24 → 10 de 24');
    expect(t.texto()).toContain('Vida 24 → 0');
    expect(t.texto().indexOf('De pé')).toBeLessThan(t.texto().indexOf('Caíram'));
    for (const nome of ['Aplicar nas fichas', 'Refazer a luta', 'Descartar']) expect(t.botao(nome)).toBeTruthy();
    expect(t.botao('Desfazer')).toBeNull();
    expect(api.relato).not.toHaveBeenCalled();
    await t.clicar('Descartar');
    expect(t.navegar).toHaveBeenCalledWith(['/mestre/conflitos']);
  });

  it('o lado vencedor vem primeiro; empate e limite têm texto próprio', async () => {
    api.buscar.mockReturnValue(of(conflito({ vencedor: 'B', rodadas: 100, peloLimite: true, participantes: [
      lutador(1, 'Grub', 'A', { vidaDepois: 2 }), lutador(2, 'Tomas', 'B', { vidaDepois: 20 })] })));
    const t = await montar();
    expect(t.texto().indexOf('Tomas')).toBeLessThan(t.texto().indexOf('Grub'));
    expect(t.texto()).toContain('Acabou no limite de 100 rodadas. Vence quem ficou com a maior parte da vida.');

    api.buscar.mockReturnValue(of(conflito({ vencedor: 'EMPATE' })));
    t.params.next(convertToParamMap({ id: '6' }));
    await t.assentar();
    expect(t.texto()).toContain('Empate: ninguém sobrou');
  });

  it('aplicar pergunta, mostra quem não mudou e depois desfazer', async () => {
    const aplicado = conflito({ estado: 'APLICADO', aplicadoPor: 'Carla', aplicadoEm: '2026-12-26T16:10:00',
      naoMudaram: [{ nome: 'Tomas', motivo: 'não existe mais' }] });
    api.aplicar.mockReturnValue(of(aplicado));
    api.desfazer.mockReturnValue(of(conflito({ estado: 'DESFEITO', desfeitoEm: '2026-12-26T16:20:00' })));
    const t = await montar();
    await t.clicar('Aplicar nas fichas');
    expect(t.texto()).toContain('Tirar de cada NPC a vida perdida nesta luta?');
    expect(api.aplicar).not.toHaveBeenCalled();
    await t.confirmar('Aplicar');

    expect(api.aplicar).toHaveBeenCalledExactlyOnceWith(7, 5);
    expect(t.texto()).toContain('Aplicado por Carla em 26/12 às 16:10');
    expect(t.texto()).toContain('Tomas: não existe mais');
    expect(t.botao('Aplicar nas fichas')).toBeNull();
    expect(t.botao('Descartar')).toBeNull();

    await t.clicar('Desfazer');
    await t.confirmar('Desfazer');
    expect(api.desfazer).toHaveBeenCalledExactlyOnceWith(7, 5);
    expect(t.texto()).toContain('Desfeito em 26/12 às 16:20');
    expect(t.botao('Refazer a luta')).toBeTruthy();
    expect(t.botao('Aplicar nas fichas')).toBeNull();
  });

  it('rolar de novo manda os mesmos lados e troca a página pela luta nova', async () => {
    api.lutar.mockReturnValue(of(conflito({ id: 6 })));
    const t = await montar();
    await t.clicar('Refazer a luta');
    expect(api.lutar).toHaveBeenCalledWith(7,
      { ladoA: { nome: 'Goblins', fichaIds: [1] }, ladoB: { nome: 'Guardas', fichaIds: [2] } });
    expect(t.navegar).toHaveBeenCalledWith(['/mestre/conflitos', 6], { replaceUrl: true });
  });

  it('apagar do histórico confirma, com o aviso de quem está aplicado', async () => {
    api.buscar.mockReturnValue(of(conflito({ estado: 'APLICADO' })));
    api.apagar.mockReturnValue(of(undefined));
    const t = await montar();
    await t.clicar('Mais');
    fireEvent.click(screen.getByText('Apagar do histórico'));
    await t.assentar();
    await t.assentar();
    expect(t.texto()).toContain('A vida tirada não volta. Para devolver, desfaça antes.');
    await t.confirmar('Apagar');
    expect(api.apagar).toHaveBeenCalledWith(7, 5);
    expect(t.navegar).toHaveBeenCalledWith(['/mestre/conflitos']);
  });

  it('o relato só é pedido ao abrir e vem em páginas', async () => {
    api.relato.mockReturnValueOnce(of({ lances: [lance('ACERTOU')], total: 2, pagina: 0 }))
      .mockReturnValueOnce(of({ lances: [lance('DEFENDEU', { rodada: 2 })], total: 2, pagina: 1 }));
    const t = await montar();
    await t.clicar(/Relato golpe a golpe/);
    expect(api.relato).toHaveBeenLastCalledWith(7, 5, 0);
    expect(t.texto()).toContain('Grub acertou Tomas: 9 de dano');
    await t.clicar('Mostrar mais');
    expect(api.relato).toHaveBeenLastCalledWith(7, 5, 1);
    expect(t.texto()).toContain('Rodada 2');
    expect(t.texto()).toContain('Tomas se defendeu de Grub');
    expect(t.botao('Mostrar mais')).toBeNull();
  });

  it('conflito apagado avisa; trocar de jogo volta para a lista', async () => {
    api.buscar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const t = await montar();
    expect(t.texto()).toContain('Ele não está mais no histórico.');
    jogoId.set(8);
    await t.assentar();
    expect(t.navegar).toHaveBeenCalledWith(['/mestre/conflitos']);
  });
});

describe('quemVenceu (FE-226)', () => {
  it('um lado sem nome de grupo venceu, no singular', () => {
    const c = { vencedor: 'A', nomeA: 'Lado A', nomeB: 'Lado B' } as ItemConflito;
    expect(quemVenceu(c)).toBe('Lado A venceu');
    expect(quemVenceu({ ...c, vencedor: 'B', nomeB: 'Guardas' })).toBe('Guardas venceram');
  });
});
