import { describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AvisoVersaoComponent } from './aviso-versao.component';
import { ErroDeVersao, VersaoNovaService } from '@core/services/versao-nova.service';

describe('AvisoVersaoComponent', () => {
  async function abrir(erro: ErroDeVersao | null) {
    const servico = {
      erro: signal(erro), atualizar: vi.fn(), recarregarPerdendo: vi.fn(), agoraNao: vi.fn(),
    };
    TestBed.configureTestingModule({ providers: [{ provide: VersaoNovaService, useValue: servico }] });
    const fixture = TestBed.createComponent(AvisoVersaoComponent);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = (rotulo: string) =>
      Array.from(elemento.querySelectorAll('button')).find((b) => b.textContent?.trim() === rotulo)!.click();
    return { elemento, servico, tocar };
  }

  it.each([
    ['digitado', 'Há uma versão nova. Salve o que está fazendo e atualize.', 'Atualizar', 'atualizar'],
    ['sem-conexao', 'Sem conexão. Tente de novo.', 'Tentar novamente', 'atualizar'],
    ['pedaco', 'Não foi possível abrir a tela.', 'Tentar novamente', 'atualizar'],
    ['perder', 'apaga o que você digitou', 'Recarregar e perder o que digitei', 'recarregarPerdendo'],
    ['recusada', 'O servidor recusou uma mudança da Sessão.', 'Recarregar e perder o que digitei', 'recarregarPerdendo'],
  ] as const)('%s: diz o que houve e o botão faz o que diz', async (erro, texto, rotulo, acao) => {
    const { elemento, servico, tocar } = await abrir(erro);

    expect(elemento.textContent).toContain(texto);
    tocar(rotulo);
    tocar('Agora não');

    expect(servico[acao]).toHaveBeenCalledTimes(1);
    expect(servico.agoraNao).toHaveBeenCalledTimes(1);
  });

  it('sem erro, não mostra nada', async () => {
    const { elemento } = await abrir(null);

    expect(elemento.textContent?.trim()).toBe('');
  });
});
