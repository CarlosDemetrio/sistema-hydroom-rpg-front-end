import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { describe, expect, it } from 'vitest';
import { IaApiService } from '@core/services/api/ia-api.service';
import { AdminIaComponent } from './admin-ia.component';

const estado = (ligada: boolean) => ({ ligada, enderecoMcp: 'https://exemplo.test/mcp' });

describe('Interruptor das IAs', () => {
  async function abrir(ligada: boolean) {
    const { fixture } = await render(AdminIaComponent, {
      providers: [provideHttpClient(), provideHttpClientTesting(), MessageService],
    });
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/admin/ia')).flush(estado(ligada));
    const assentar = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    await assentar();
    const chave = () => screen.getByRole('switch', { name: 'Conexões de IA' }) as HTMLInputElement;
    return { http, assentar, chave };
  }

  it('avisa o que desligar faz, grava e atualiza o menu da conta', async () => {
    const { http, assentar, chave } = await abrir(true);
    expect(screen.getByText('Desligar bloqueia todas as IAs na hora.')).toBeTruthy();
    expect(chave().checked).toBe(true);

    fireEvent.click(chave());
    const pedido = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/admin/ia'));
    expect(pedido.request.body).toEqual({ ligada: false });
    pedido.flush(estado(false));
    await assentar();

    expect(screen.getByText('Desligadas')).toBeTruthy();
    expect(TestBed.inject(IaApiService).ligada()).toBe(false);
  });

  it('se o servidor recusa, a chave volta ao que está valendo', async () => {
    const { http, assentar, chave } = await abrir(true);
    fireEvent.click(chave());
    http.expectOne((r) => r.method === 'PUT').flush(null, { status: 500, statusText: 'Erro' });
    await assentar();

    expect(screen.getByText('Ligadas')).toBeTruthy();
    expect(chave().checked).toBe(true);
  });
});
