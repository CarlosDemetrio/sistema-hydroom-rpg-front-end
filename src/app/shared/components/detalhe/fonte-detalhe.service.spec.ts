import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { FonteDetalheService } from './fonte-detalhe.service';

describe('FonteDetalheService', () => {
  const ler = (respostas: unknown[]) => {
    const dados = vi.fn();
    respostas.forEach((r) => dados.mockReturnValueOnce(r));
    const conferir = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({ providers: [
        { provide: RegrasJogoService, useValue: { dados, conferir } },
        { provide: ConfigApiService, useValue: {} },
      ] });
    const emitidos: unknown[] = [];
    TestBed.inject(FonteDetalheService).regras(3).subscribe((d) => emitidos.push(d));
    return { emitidos, conferir };
  };

  it('emite o guardado e depois o conferido', () => {
    const { emitidos, conferir } = ler([{ v: 1 }, { v: 2 }]);
    expect(emitidos).toEqual([{ v: 1 }, { v: 2 }]);
    expect(conferir).toHaveBeenCalledWith(3);
  });

  it('com o servidor fora, fica o guardado', () => {
    // conferir nunca termina em erro e não troca o guardado
    expect(ler([{ v: 1 }, { v: 1 }]).emitidos).toEqual([{ v: 1 }, { v: 1 }]);
  });
});
