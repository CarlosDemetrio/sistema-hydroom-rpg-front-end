/** "Atualizar itens prontos" (FE-198) */
import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { AtualizarItensProntosComponent } from './atualizar-itens-prontos.component';

registrarInputs(IconeItemComponent, ['imagem', 'icone', 'categoria']);

const item = (nome: string, extra: Record<string, unknown> = {}) => ({
  id: nome.length, nome, tipo: 'Arma', raridade: 'Raro', icone: null, situacao: 'ATUALIZA',
  entra: ['+1 Vigor', '+20 kg de carga máxima'], sai: [], descricao: null, avisos: [], ...extra,
});

const PREVIA = {
  itens: [
    item('Espada', {
      descricao: 'História.\n\nEfeito especial · Fio faminto: ataque de novo.',
      sai: ['+1 Força'], avisos: ['Sem efeito: não há o bônus no jogo.'],
    }),
    item('Tocha', { raridade: 'Comum', tipo: 'Aventura' }),
    item('Anel meu', { situacao: 'ALTERADO', entra: [] }),
  ],
  novos: 0,
};

async function montar(previa: unknown = PREVIA) {
  const api = {
    previaAtualizacaoItens: vi.fn((..._a: unknown[]): unknown => of(previa)),
    atualizarItensProntos: vi.fn((..._a: unknown[]): unknown => of({ atualizados: 2, ignorados: 0, avisos: [] })),
  };
  TestBed.configureTestingModule({ providers: [{ provide: ConfigApiService, useValue: api }] });
  const fixture = TestBed.createComponent(AtualizarItensProntosComponent);
  const comp = fixture.componentInstance as any;
  const no = comp.jogoId[SIGNAL];
  no.applyValueToInputSignal(no, 10);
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

describe('AtualizarItensProntosComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('abre com todos marcados e mostra o que entra, o que sai, o efeito e os avisos', async () => {
    const t = await montar();

    expect([...t.comp.marcados()]).toEqual(['Espada', 'Tocha']);
    expect(botao('Atualizar 2 itens').disabled).toBe(false);
    expect(texto()).toContain('Nada muda até você confirmar.');
    expect(texto()).toContain('Entra: +1 Vigor · +20 kg de carga máxima');
    expect(texto().split('Sai:').length).toBe(2);
    expect(texto()).toContain('Sai: +1 Força');
    expect(texto()).toContain('Fio faminto: ataque de novo.');
    expect(texto()).toContain('Sem efeito: não há o bônus no jogo.');
    expect([...document.querySelectorAll('h3')].map((h) => h.textContent!.trim())).toEqual(['Raro', 'Comum']);
  });

  it('desmarcado não vai no envio, e os alterados nunca vão', async () => {
    const t = await montar();
    t.comp.marcar('Espada', false);
    await t.atualizar();

    botao('Atualizar 1 item').click();

    expect(t.api.atualizarItensProntos).toHaveBeenCalledExactlyOnceWith(10, ['Tocha'], expect.anything());
  });

  it('alterados ficam recolhidos, com os nomes ao abrir', async () => {
    const t = await montar();
    expect(texto()).toContain('1 item diferente do original não muda');
    expect(texto()).not.toContain('Anel meu');

    botao('diferente do original').click();
    await t.atualizar();

    expect(texto()).toContain('Anel meu');
  });

  it('zero marcados desliga o botão', async () => {
    const t = await montar();
    t.comp.marcar('Espada', false);
    t.comp.marcar('Tocha', false);
    await t.atualizar();

    expect(botao('Atualizar itens').disabled).toBe(true);
  });

  it('erro mostra a mensagem do servidor e mantém as marcas', async () => {
    const t = await montar();
    t.api.atualizarItensProntos.mockReturnValue(throwError(() => ({ error: { message: 'Jogo ocupado' } })));
    const atualizados = vi.fn();
    t.comp.atualizados.subscribe(atualizados);
    t.comp.marcar('Tocha', false);
    t.comp.atualizarItens();
    await t.atualizar();

    expect(texto()).toContain('Jogo ocupado');
    expect([...t.comp.marcados()]).toEqual(['Espada']);
    expect(atualizados).not.toHaveBeenCalled();
  });

  it('o resultado diz quantos mudaram, os que não mudaram e os avisos, e pede a releitura', async () => {
    const t = await montar();
    t.api.atualizarItensProntos.mockReturnValue(of({ atualizados: 2, ignorados: 1, avisos: ['Espada: sem efeito.'] }));
    const atualizados = vi.fn();
    t.comp.atualizados.subscribe(atualizados);
    t.comp.atualizarItens();
    await t.atualizar();

    expect(texto()).toContain('2 itens atualizados.');
    expect(texto()).toContain('1 não mudou.');
    expect(texto()).toContain('Espada: sem efeito.');
    expect(atualizados).toHaveBeenCalledTimes(1);
  });

  it('nada a atualizar, ainda com os alterados', async () => {
    await montar({ itens: [PREVIA.itens[2]], novos: 0 });

    expect(texto()).toContain('Seus itens prontos já estão atualizados.');
    expect(texto()).toContain('1 item diferente do original não muda');
    expect(botao('Atualizar')).toBeUndefined();
    expect(texto()).not.toContain('Nada muda até você confirmar.');
  });

  it('itens novos: fecha esta janela e pede a de trazer', async () => {
    const t = await montar({ itens: [], novos: 3 });
    const trazer = vi.fn();
    t.comp.trazerNovos.subscribe(trazer);
    expect(texto()).toContain('Há 3 itens novos no padrão.');

    botao('Trazer itens do padrão').click();

    expect(trazer).toHaveBeenCalledTimes(1);
    expect(t.comp.visivel()).toBe(false);
  });

  it('falha na prévia oferece tentar de novo', async () => {
    const t = await montar();
    t.api.previaAtualizacaoItens.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    t.comp.carregar();
    await t.atualizar();
    expect(texto()).toContain('Não foi possível carregar os itens prontos.');

    botao('Tentar de novo').click();
    await t.atualizar();

    expect(botao('Atualizar 2 itens')).toBeDefined();
  });
});
