/** Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não liga input() pelo template. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { render } from '@testing-library/angular';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { digitarPorCima } from '@shared/digitar-numero.testing';
import { CamposDadivaComponent } from '@shared/components/campos-dadiva/campos-dadiva.component';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { FichaItemEfeitoDialogComponent } from './ficha-item-efeito-dialog.component';

registrarInputs(CamposDadivaComponent, ['tipo', 'valor', 'vantagens', 'condicoes', 'habilidades', 'carregado', 'erro']);
// `model()` publica "valorChange" pela propriedade `valor`
const definicao = (CamposDadivaComponent as unknown as { ɵcmp: { outputs: Record<string, string> } }).ɵcmp;
definicao.outputs = { ...definicao.outputs, valor: 'valorChange' };

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const no = (component as Record<string, Record<symbol, any>>)[nome][SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

describe('FichaItemEfeitoDialogComponent', () => {
  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const view = await render(FichaItemEfeitoDialogComponent, {
      detectChangesOnRender: false,
      providers: [provideNoopAnimations(), provideHttpClient()],
    });
    const comp = view.fixture.componentInstance as any;
    setSignalInput(comp, 'fichaId', 7);
    setSignalInput(comp, 'alvos', { atributos: [], aptidoes: [], bonus: [], essencia: true, ameaca: false });
    const assentar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    comp.abrir(1, { id: 2, alvo: 'VIDA', alvoConfigId: null, valor: -100, nome: 'Peso' });
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('#efeito-valor')!;

    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect(comp.form().valor).toBe(-50);
  });
});

describe('FichaItemEfeitoDialogComponent: dar vantagem, condição ou habilidade', () => {
  const URL = '/api/v1/fichas/7/itens/3/dadivas';

  async function montar(desligadas: string[] = []) {
    const view = await render(FichaItemEfeitoDialogComponent, {
      detectChangesOnRender: false,
      providers: [
        provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(),
        { provide: PartesJogoService, useValue: { ligada: (p: string) => !desligadas.includes(p) } },
        {
          provide: ConfigApiService,
          useValue: {
            listVantagens: () => of([{ id: 12, nome: 'Força Bruta', nivelMaximo: 5 }]),
            listCondicoes: () => of([{ id: 7, nome: 'Enfurecido', cor: '#C8102E' }]),
            listHabilidades: () => of([]),
          },
        },
      ],
    });
    const comp = view.fixture.componentInstance as any;
    setSignalInput(comp, 'fichaId', 7);
    setSignalInput(comp, 'jogoId', 1);
    setSignalInput(comp, 'alvos', { atributos: [], aptidoes: [], bonus: [], essencia: true, ameaca: false });
    const assentar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    return { comp, assentar, http: TestBed.inject(HttpTestingController), opcoes: () => comp.opcoesDeDar().map((o: any) => o.rotulo) };
  }

  it('abre em "Bônus"; escolhendo "Vantagem", grava pela rota das dádivas', async () => {
    const t = await montar();
    t.comp.abrir(3, null);
    await t.assentar();
    expect(t.comp.dar()).toBe('BONUS');
    expect(t.opcoes()).toEqual(['Bônus', 'Vantagem', 'Condição', 'Habilidade']);

    t.comp.escolherDar('DA_VANTAGEM');
    t.comp.salvar();
    await t.assentar();
    expect(document.body.textContent).toContain('Escolha a vantagem que o item dá.');
    t.http.expectNone(URL);

    t.comp.mudarDadiva({ ...t.comp.dadiva(), vantagemId: 12, nivel: 2 });
    t.comp.salvar();
    const pedido = t.http.expectOne(URL);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ tipo: 'DA_VANTAGEM', vantagemAlvoId: 12, vantagemNivel: 2 });
  });

  it('editar abre com o que foi dado, sem "Bônus", e troca pelo PUT', async () => {
    const t = await montar();
    t.comp.abrir(3, null, { id: 5, tipo: 'DA_CONDICAO', texto: 'Dá a condição Enfurecido', condicaoAlvoId: 7 });
    await t.assentar();
    expect(t.opcoes()).not.toContain('Bônus');
    expect(document.body.textContent).toContain('Enfurecido');

    t.comp.salvar();
    const pedido = t.http.expectOne(`${URL}/5`);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({ tipo: 'DA_CONDICAO', condicaoAlvoId: 7 });
    pedido.flush({ message: 'Este item já dá isso.' }, { status: 400, statusText: 'x' });
    await t.assentar();
    expect(document.body.textContent).toContain('Este item já dá isso.');
  });

  it('partes desligadas não são oferecidas', async () => {
    const sem = await montar(['ITENS_QUE_DAO']);
    sem.comp.abrir(3, null);
    await sem.assentar();
    expect(sem.opcoes()).toEqual(['Bônus']);

    TestBed.resetTestingModule();
    const t = await montar(['CONDICOES', 'HABILIDADES']);
    t.comp.abrir(3, null);
    expect(t.opcoes()).toEqual(['Bônus', 'Vantagem']);
  });
});
