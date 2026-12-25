import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PainelLeituraService } from './painel-leitura.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';

describe('PainelLeituraService', () => {
  function montar() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    return { servico: TestBed.inject(PainelLeituraService), http: TestBed.inject(HttpTestingController) };
  }

  it('toda leitura sai sem o aviso global de erro', () => {
    const { servico, http } = montar();
    const api = environment.apiUrl;

    servico.listFichas(10).subscribe();
    servico.listNpcs(10).subscribe();
    servico.getFichaResumo(1).subscribe();
    servico.getEstadoCombate(1).subscribe();
    servico.listParticipantes(10).subscribe();
    servico.listarPendentesJogo(10).subscribe();

    for (const url of [
      `${api}/jogos/10/fichas`,
      `${api}/jogos/10/npcs`,
      `${api}/fichas/1/resumo`,
      `${api}/fichas/1/estado-combate`,
      `${api}/jogos/10/participantes`,
      `${api}/jogos/10/prospeccao/pendentes`,
    ]) {
      const pedido = http.expectOne(url);
      expect(pedido.request.method).toBe('GET');
      expect(pedido.request.context.get(SKIP_ERROR_INTERCEPTOR)).toBe(true);
    }
  });

  it('sessão vencida repete o pedido pelo caminho normal, que leva ao login', () => {
    const { servico, http } = montar();
    const url = `${environment.apiUrl}/jogos/10/fichas`;

    servico.listFichas(10).subscribe({ error: () => undefined });
    http.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(http.expectOne(url).request.context.get(SKIP_ERROR_INTERCEPTOR)).toBe(false);
  });
});
