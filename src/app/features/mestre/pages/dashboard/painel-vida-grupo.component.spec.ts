import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AcaoSessao } from '@core/models/ficha.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { PainelVidaGrupoComponent } from './painel-vida-grupo.component';

const alvos = [{ id: 1, nome: 'Orc' }, { id: 2, nome: 'Lobo' }, { id: 3, nome: 'Guarda' }];

function montar() {
  let caiu = true;
  const agir = vi.fn((ficha: number, _acao: AcaoSessao) => {
    if (ficha === 2 && caiu) {
      caiu = false;
      return throwError(() => ({ status: 0 }));
    }
    return of({ resultados: [ficha === 3 ? { motivo: 'Só em personagem em jogo.' } : {}] });
  });
  const mensagens = { add: vi.fn(), clear: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      { provide: FichaItemService, useValue: { agir } },
      { provide: MessageService, useValue: mensagens },
      { provide: TelaCelular, useValue: { celular: signal(false) } },
    ],
  });
  TestBed.overrideComponent(PainelVidaGrupoComponent, { set: { template: '' } });
  const comp = TestBed.createComponent(PainelVidaGrupoComponent).componentInstance;
  const resultado = vi.fn();
  comp.resultado.subscribe(resultado);
  comp.abrir(alvos);
  comp.texto.set('5');
  return { comp, agir, mensagens, resultado };
}

describe('PainelVidaGrupoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('falha no meio não para a fila; recusa vem com nome e motivo', async () => {
    const t = montar();
    await t.comp.aplicar(-1);
    expect(t.agir.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
    expect(t.agir.mock.calls[0][1]).toMatchObject({ tipo: 'VIDA', valor: -5 });
    expect(t.comp.falhas().map((f) => [f.alvo.nome, f.motivo])).toEqual([
      ['Lobo', 'Sem resposta do servidor. Tentar de novo não conta duas vezes.'],
      ['Guarda', 'Só em personagem em jogo.'],
    ]);
    expect(t.resultado).toHaveBeenCalledWith({ entregues: [1], falharam: [2, 3] });
  });

  it('tentar de novo repete só quem falhou, com o mesmo id', async () => {
    const t = montar();
    await t.comp.aplicar(-1);
    const primeira = t.agir.mock.calls[1][1].id;
    await t.comp.repetir();
    expect(t.agir.mock.calls.slice(3).map(([id]) => id)).toEqual([2, 3]);
    expect(t.agir.mock.calls[3][1].id).toBe(primeira);
    expect(t.mensagens.add).toHaveBeenLastCalledWith(expect.objectContaining({ summary: '5 de dano em 2', life: 10_000 }));
  });

  it('desfazer vai só a quem entrou', async () => {
    const t = montar();
    await t.comp.aplicar(1);
    const feito = t.agir.mock.calls[0][1].id;
    t.agir.mockClear();
    await t.comp.desfazer();
    expect(t.agir.mock.calls).toHaveLength(1);
    expect(t.agir.mock.calls[0]).toEqual([1, expect.objectContaining({ tipo: 'DESFAZER', alvo: feito })]);
  });

  it('desfeito, o aviso sai e o "mouse saiu" do p-toast não o traz de volta', async () => {
    const t = montar();
    await t.comp.aplicar(-1);
    const aviso = t.mensagens.add.mock.calls[0][0];
    expect(aviso.sticky).toBeFalsy();
    expect(aviso.life).toBe(10_000);
    let fixoAoTirar: boolean | undefined;
    t.mensagens.clear.mockImplementation(() => (fixoAoTirar = aviso.sticky));

    await t.comp.desfazer();

    expect(fixoAoTirar).toBe(true);
  });

  it('fora de 1 a 100000 não envia', async () => {
    const t = montar();
    t.comp.texto.set('100001');
    await t.comp.aplicar(-1);
    expect(t.agir).not.toHaveBeenCalled();
  });
});
