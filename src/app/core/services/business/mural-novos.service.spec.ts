import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MuralNovosService } from './mural-novos.service';
import { MuralApiService } from '@core/services/api/mural.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';

function montar() {
  const contar = vi.fn(() => of(2));
  const eventos = new Subject<void>();
  const mural = vi.fn(() => eventos);
  const usuario = signal<{ id: number } | null>({ id: 1 });
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: { currentUser: usuario } },
      { provide: MuralApiService, useValue: { contar } },
      { provide: TempoRealService, useValue: { mural } },
    ],
  });
  return { servico: TestBed.inject(MuralNovosService), contar, eventos, mural, usuario };
}

describe('MuralNovosService', () => {
  it('conta por jogo, relê no aviso ao vivo (uma assinatura só) e zera', () => {
    const { servico, contar, eventos, mural } = montar();
    expect(servico.novos(7)).toBe(0);

    servico.carregar(7);
    servico.carregar(7);
    expect(servico.novos(7)).toBe(2);
    expect(mural).toHaveBeenCalledTimes(1);

    contar.mockReturnValue(of(3));
    eventos.next();
    expect(servico.novos(7)).toBe(3);

    servico.zerar(7);
    expect(servico.novos(7)).toBe(0);
  });

  it('falha na contagem não estoura e resposta antiga não desfaz o zero', () => {
    const { servico, contar } = montar();
    contar.mockReturnValue(throwError(() => new Error('rede')));
    expect(() => servico.carregar(7)).not.toThrow();

    const atrasada = new Subject<number>();
    contar.mockReturnValue(atrasada);
    servico.carregar(7);
    servico.zerar(7);
    atrasada.next(5);
    expect(servico.novos(7)).toBe(0);
  });

  it('sair da conta limpa o número, solta o ao vivo e descarta a resposta em curso', () => {
    const { servico, contar, eventos, mural, usuario } = montar();
    servico.carregar(7);
    const atrasada = new Subject<number>();
    contar.mockReturnValue(atrasada);
    servico.carregar(7);

    usuario.set(null);
    TestBed.tick();
    expect(servico.novos(7)).toBe(0);
    atrasada.next(5);
    expect(servico.novos(7)).toBe(0);
    expect(eventos.observed).toBe(false);

    usuario.set({ id: 2 });
    TestBed.tick();
    contar.mockReturnValue(of(4));
    servico.carregar(7);
    expect(servico.novos(7)).toBe(4);
    expect(mural).toHaveBeenCalledTimes(2);
  });
});
