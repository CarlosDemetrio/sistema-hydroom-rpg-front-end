import { signal } from '@angular/core';
import { render } from '@testing-library/angular';
import { vi } from 'vitest';

import { AcaoBarra } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TEMPO_DO_AVISO, WizardRodapeComponent } from './wizard-rodape.component';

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
  return { el, botao, componente: r.fixture.componentInstance, detectar: () => r.fixture.detectChanges() };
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

  it.each([true, false])('celular %s: "Rascunho salvo" some depois de alguns segundos; o erro fica', async (celular) => {
    vi.useFakeTimers();
    try {
      const t = await montar(celular, { principal: acao('Próximo'), estado: 'salvo' });
      const passar = (estado?: string) => {
        if (estado) setInput(t.componente, 'estado', estado);
        t.detectar();
        vi.advanceTimersByTime(TEMPO_DO_AVISO);
        t.detectar();
      };
      expect(t.el.textContent).toContain('Rascunho salvo');

      passar();
      expect(t.el.textContent).not.toContain('Rascunho salvo');

      passar('erro');
      expect(t.el.textContent).toContain('Não foi salvo');

      // Gravou de novo: o aviso volta
      setInput(t.componente, 'estado', 'salvo');
      t.detectar();
      expect(t.el.textContent).toContain('Rascunho salvo');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a descrição vai no nome do botão, quando o texto é curto', async () => {
    const t = await montar(true, { principal: acao('Próximo', { descricao: 'Próximo: Vantagens' }) });

    expect(t.botao('Próximo')!.getAttribute('aria-label')).toBe('Próximo: Vantagens');
  });

  it.each([true, false])('celular %s: desabilitado mostra o motivo escrito', async (celular) => {
    const t = await montar(celular, {
      principal: acao('Próximo', { desabilitada: 'Falta cadastrar: raças.' }),
    });

    expect(t.el.textContent).toContain('Falta cadastrar: raças.');
    expect(t.botao('Próximo')!.disabled).toBe(true);
  });
});
