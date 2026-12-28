import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AcaoSessao } from '@core/models/ficha.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ligarCarteira } from '../../../jogador/pages/ficha-detail/components/carteira/carteira.testing';
import { PainelLeituraService } from './painel-leitura.service';
import { PainelVidaComponent } from './painel-vida.component';

ligarCarteira();
// A lista suspensa do PrimeNG consulta a largura da tela
window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as never;

const ESTADO = {
  vidaAtual: 14, vidaTotal: 18, essenciaAtual: 3, essenciaTotal: 4,
  membros: [{ membroCorpoConfigId: 7, nome: 'Cabeça', vida: 5, danoRecebido: 0, vidaRestante: 5 }],
};

const resposta = (motivo: string | null = null, vida = -5) =>
  of({ estado: ESTADO, resultados: [{ id: 'x', vida, essencia: 0, membroId: null, membro: 0, motivo }] });

async function montar(desligadas: string[] = [], { estado = ESTADO as object, continua = false, mestre = false } = {}) {
  const api = { agir: vi.fn((_ficha: number, _acao: AcaoSessao) => resposta()) };
  const mudou = vi.fn();
  const tela = await render(PainelVidaComponent, {
    providers: [
      MessageService,
      provideRouter([]),
      { provide: FichaItemService, useValue: api },
      { provide: PainelLeituraService, useValue: { getEstadoCombate: () => of(estado) } },
      { provide: PartesJogoService, useValue: {
        ligada: (p: string) => !desligadas.includes(p),
        danoExcedenteContinua: () => continua,
        danoMembroAfetaVidaTotal: () => true,
      } },
    ],
    componentInputs: { jogoId: 10, mestre },
    on: { mudou },
  });
  const assentar = async () => {
    for (let i = 0; i < 6; i++) await tela.fixture.whenStable();
    tela.fixture.detectChanges();
  };
  tela.fixture.componentInstance.abrir({ id: 1, nome: 'Aria' });
  tela.fixture.detectChanges();
  await assentar();
  const tocar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await assentar();
  };
  const digitar = async (texto: string) => {
    fireEvent.input(document.querySelector('#painel-vida-quantia')!, { target: { value: texto } });
    await assentar();
  };
  const enviadas = () => api.agir.mock.calls.map(([, acao]) => acao);
  return { api, tela, tocar, digitar, assentar, enviadas, mudou };
}

const texto = () => document.body.textContent ?? '';

describe('PainelVidaComponent', () => {
  it('mostra o nome e a vida atual no topo', async () => {
    await montar();
    expect(texto()).toContain('Aria');
    expect(texto()).toContain('Vida 14/18');
  });

  it('dano 5 envia VIDA -5, relê a linha e fecha', async () => {
    const t = await montar();
    await t.digitar('5');
    await t.tocar('Dano');

    expect(t.api.agir).toHaveBeenCalledWith(1, expect.objectContaining({ tipo: 'VIDA', valor: -5 }));
    expect(t.enviadas()[0].id).toMatch(/^[A-Za-z0-9-]{8,40}$/);
    expect(t.mudou).toHaveBeenCalledWith(1);
    expect(document.querySelector('#painel-vida-quantia')).toBeNull();
  });

  it('resposta perdida: "Tentar de novo" repete o mesmo id', async () => {
    const t = await montar();
    t.api.agir.mockReturnValueOnce(throwError(() => ({ status: 0 })));
    await t.digitar('5');
    await t.tocar('Dano');
    expect(texto()).toContain('Sem resposta do servidor');
    await t.tocar('Tentar de novo');

    expect(t.enviadas()).toHaveLength(2);
    expect(t.enviadas()[1]).toEqual(t.enviadas()[0]);
  });

  it('membro escolhido envia MEMBRO', async () => {
    const t = await montar();
    fireEvent.click(screen.getByRole('radio', { name: /^Cabeça/ }));
    await t.assentar();
    await t.digitar('3');
    await t.tocar('Dano');

    expect(t.enviadas()[0]).toEqual(expect.objectContaining({ tipo: 'MEMBRO', valor: -3, membroId: 7 }));
  });

  it('parte desligada esconde o seletor de membro', async () => {
    await montar(['DANO_MEMBRO']);
    expect(document.querySelector('app-corpo')).toBeNull();
  });

  it('essência: Gastar envia ESSENCIA negativo', async () => {
    const t = await montar();
    await t.tocar('Essência');
    await t.digitar('2');
    await t.tocar('Gastar');

    expect(t.enviadas()[0]).toEqual(expect.objectContaining({ tipo: 'ESSENCIA', valor: -2 }));
  });

  it('essência desligada some', async () => {
    await montar(['ESSENCIA']);
    expect(screen.queryByRole('button', { name: 'Essência' })).toBeNull();
    expect(texto()).not.toContain('Essência');
  });

  it('recusa mostra o motivo e o diálogo fica aberto; o próximo toque é outra ação', async () => {
    const t = await montar();
    t.api.agir.mockReturnValueOnce(resposta('Sem essência para isso.', 0));
    await t.digitar('5');
    await t.tocar('Dano');
    expect(texto()).toContain('Sem essência para isso.');
    expect(document.querySelector('#painel-vida-quantia')).not.toBeNull();
    await t.tocar('Dano');

    expect(t.enviadas()[1].id).not.toBe(t.enviadas()[0].id);
  });

  it('"Desfazer" no aviso manda DESFAZER com o id da ação', async () => {
    const t = await montar();
    await t.digitar('5');
    await t.tocar('Cura');
    expect(t.enviadas()[0]).toEqual(expect.objectContaining({ tipo: 'VIDA', valor: 5 }));
    await t.tocar('Desfazer');

    expect(t.enviadas()[1]).toEqual({ id: expect.any(String), tipo: 'DESFAZER', alvo: t.enviadas()[0].id });
    expect(t.enviadas()[1].id).not.toBe(t.enviadas()[0].id);
    TestBed.inject(MessageService).clear();
  });

  it('cura que não muda nada diz que a vida está cheia e não oferece Desfazer', async () => {
    const t = await montar();
    t.api.agir.mockReturnValueOnce(resposta(null, 0));
    await t.digitar('5');
    await t.tocar('Cura');

    expect(texto()).toContain('Aria já está com a vida cheia');
    expect(texto()).not.toContain('5 de cura');
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    TestBed.inject(MessageService).clear();
  });

  it('desfeito, o aviso que sai fica fixo e o que entra vence sozinho (FE-232)', async () => {
    const t = await montar();
    const mensagens = TestBed.inject(MessageService);
    const add = vi.spyOn(mensagens, 'add');
    await t.digitar('2');
    await t.tocar('Dano');
    const aviso = add.mock.calls[0][0];
    let fixoAoTirar: boolean | undefined;
    const limpar = mensagens.clear.bind(mensagens);
    vi.spyOn(mensagens, 'clear').mockImplementation((chave) => ((fixoAoTirar = aviso.sticky), limpar(chave)));

    await t.tocar('Desfazer');

    expect(fixoAoTirar).toBe(true);
    expect(add.mock.calls.at(-1)![0].sticky).toBeFalsy();
    mensagens.clear();
  });

  it('um aviso por tipo: o segundo dano substitui o primeiro, e desfeito o último o aviso oferece o anterior', async () => {
    const t = await montar();
    const golpe = async (valor: string, botao: string) => {
      t.tela.fixture.componentInstance.abrir({ id: 1, nome: 'Aria' });
      t.tela.fixture.detectChanges();
      await t.assentar();
      await t.digitar(valor);
      await t.tocar(botao);
    };
    await t.digitar('2');
    await t.tocar('Dano');
    await golpe('3', 'Dano');

    expect(screen.getAllByRole('button', { name: 'Desfazer' })).toHaveLength(1);
    expect(texto()).toContain('3 de dano em Aria');
    expect(texto()).not.toContain('2 de dano em Aria');

    await golpe('4', 'Cura');
    expect(screen.getAllByRole('button', { name: 'Desfazer' })).toHaveLength(2);

    const [primeiro, segundo] = t.enviadas();
    const desfazerDano = async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Desfazer' })[1]);
      await t.assentar();
    };
    // o aviso tocado por último vai para o fim: a cura está embaixo do dano
    fireEvent.click(screen.getAllByRole('button', { name: 'Desfazer' })[0]);
    await t.assentar();
    expect(t.enviadas().at(-1)).toEqual(expect.objectContaining({ tipo: 'DESFAZER', alvo: segundo.id }));
    expect(texto()).toContain('2 de dano em Aria');
    await desfazerDano();
    expect(t.enviadas().at(-1)).toEqual(expect.objectContaining({ tipo: 'DESFAZER', alvo: primeiro.id }));
    TestBed.inject(MessageService).clear();
  });

  const ferido = (dano: number) => ({
    ...ESTADO,
    membros: [{ membroCorpoConfigId: 7, nome: 'Braço direito', vida: 10, danoRecebido: dano, vidaRestante: 10 - dano }],
  });
  const escolher = async (t: Awaited<ReturnType<typeof montar>>, nome: RegExp) => {
    fireEvent.click(screen.getByRole('radio', { name: nome }));
    await t.assentar();
  };
  const botao = (nome: string) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

  it('(FE-192) antes de enviar diz quanto entra; na regra "continua", quanto sai só da vida', async () => {
    const t = await montar([], { estado: ferido(0) });
    await escolher(t, /^Braço direito/);
    await t.digitar('100');
    expect(texto()).toContain('Entram 10 dos 100. O resto se perde.');
    await t.digitar('10');
    expect(texto()).not.toContain('Entram');
  });

  it('(FE-192) regra "continua"', async () => {
    const t = await montar([], { estado: ferido(0), continua: true });
    await escolher(t, /^Braço direito/);
    await t.digitar('100');
    expect(texto()).toContain('10 na parte. Os outros 90 saem só da vida.');
  });

  it('(FE-192) parte perdida trava o Dano; "Usar Corpo todo" mantém o valor', async () => {
    const t = await montar([], { estado: ferido(10) });
    await escolher(t, /^Braço direito/);
    await t.digitar('5');
    expect(texto()).toContain('Parte já perdida: dano não entra aqui.');
    expect(botao('Dano').disabled).toBe(true);
    expect(botao('Cura').disabled).toBe(false);
    await t.tocar('Usar Corpo todo');
    await t.tocar('Dano');
    expect(t.enviadas()[0]).toEqual(expect.objectContaining({ tipo: 'VIDA', valor: -5 }));
    TestBed.inject(MessageService).clear();
  });

  it('(FE-192) depois do golpe cortado o aviso diz o que entrou', async () => {
    const t = await montar([], { estado: ferido(0) });
    t.api.agir.mockReturnValueOnce(of({
      estado: ferido(10), resultados: [{ id: 'x', vida: -10, essencia: 0, membroId: 7, membro: -10, motivo: null }],
    }) as never);
    await escolher(t, /^Braço direito/);
    await t.digitar('100');
    await t.tocar('Dano');
    expect(texto()).toContain('Parte perdida: Braço direito. 10 dos 100 entraram.');
    TestBed.inject(MessageService).clear();
  });

  it('(FE-192) cura em parte inteira diz que já está inteira', async () => {
    const t = await montar([], { estado: ferido(0) });
    t.api.agir.mockReturnValueOnce(resposta(null, 0));
    await escolher(t, /^Braço direito/);
    await t.digitar('5');
    await t.tocar('Cura');
    expect(texto()).toContain('Braço direito já está inteiro');
    TestBed.inject(MessageService).clear();
  });

  it('(FE-192) "Curar tudo" confirma na mesma janela e tem Desfazer', async () => {
    const t = await montar();
    await t.tocar('Curar tudo');
    expect(texto()).toContain('Encher a vida e curar todas as partes de Aria?');
    expect(document.querySelector('#painel-vida-quantia')).toBeNull();
    await t.tocar('Voltar');
    expect(t.api.agir).not.toHaveBeenCalled();
    await t.tocar('Curar tudo');
    await t.tocar('Curar tudo');
    expect(t.enviadas()[0]).toEqual({ id: expect.any(String), tipo: 'CURAR_TUDO' });
    expect(texto()).toContain('Tudo curado: Aria');
    await t.tocar('Desfazer');
    expect(t.enviadas()[1]).toEqual(expect.objectContaining({ tipo: 'DESFAZER', alvo: t.enviadas()[0].id }));
    TestBed.inject(MessageService).clear();
  });

  it('(FE-192) "Zerar a vida" confirma e o aviso não mostra o número enviado', async () => {
    const t = await montar();
    await t.tocar('Zerar a vida');
    expect(texto()).toContain('Levar a vida de Aria a 0? As partes do corpo não mudam.');
    await t.tocar('Zerar a vida');
    expect(t.enviadas()[0]).toEqual(expect.objectContaining({ tipo: 'VIDA', valor: -100000 }));
    expect(texto()).toContain('Vida zerada: Aria');
    expect(texto()).not.toContain('100000');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeTruthy();
    TestBed.inject(MessageService).clear();
  });

  it('(FE-192) "Mudar a vida máxima" só com a entrada mestre', async () => {
    await montar([], { mestre: true });
    expect(screen.getByRole('link', { name: 'Mudar a vida máxima' }).getAttribute('href'))
      .toBe('/mestre/fichas/1?aba=ficha&parte=personagem&ajustar=VIDA');
  });

  it('(FE-192) sem a entrada mestre não há o link; com dano por membro desligado não há corpo', async () => {
    await montar(['DANO_MEMBRO']);
    expect(screen.queryByRole('link', { name: 'Mudar a vida máxima' })).toBeNull();
    expect(document.querySelector('app-corpo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Curar tudo' })).toBeTruthy();
  });
});
