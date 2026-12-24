import { signal } from '@angular/core';
import { render } from '@testing-library/angular';
import { vi } from 'vitest';

import { AcaoBarra } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { WizardRodapeComponent } from './wizard-rodape.component';

registrarInputs(BarraAcoesComponent, ['principal', 'secundaria', 'mais', 'rotulo']);
registrarInputs(WizardRodapeComponent, ['principal', 'secundaria', 'mais', 'estado']);

const acao = (rotulo: string, extra: Partial<AcaoBarra> = {}): AcaoBarra => ({
  id: rotulo,
  rotulo,
  icone: 'pi pi-check',
  executar: vi.fn(),
  ...extra,
});

async function montar(celular: boolean, inputs: Record<string, unknown>) {
  const r = await render(WizardRodapeComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: TelaCelular, useValue: { celular: signal(celular), deitado: signal(false) } }],
  });
  for (const [nome, valor] of Object.entries(inputs)) setInput(r.fixture.componentInstance, nome, valor);
  r.fixture.detectChanges();
  const el = r.fixture.nativeElement as HTMLElement;
  const botao = (rotulo: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(rotulo));
  return { el, botao };
}

describe('WizardRodapeComponent', () => {
  it.each([true, false])('celular %s: ações com texto, estado e clique', async (celular) => {
    const principal = acao('Próximo: Atributos');
    const voltar = acao('Voltar');
    const t = await montar(celular, { principal, secundaria: voltar, estado: 'salvo' });

    t.botao('Próximo: Atributos')!.click();
    t.botao('Voltar')!.click();

    expect(principal.executar).toHaveBeenCalledOnce();
    expect(voltar.executar).toHaveBeenCalledOnce();
    expect(t.el.textContent).toContain('Rascunho salvo');
    expect(!!t.el.querySelector('app-barra-acoes')).toBe(celular);
  });

  it.each([true, false])('celular %s: desabilitado mostra o motivo escrito', async (celular) => {
    const t = await montar(celular, {
      principal: acao('Próximo', { desabilitada: 'Falta cadastrar: raças.' }),
    });

    expect(t.el.textContent).toContain('Falta cadastrar: raças.');
    expect(t.botao('Próximo')!.disabled).toBe(true);
  });
});
