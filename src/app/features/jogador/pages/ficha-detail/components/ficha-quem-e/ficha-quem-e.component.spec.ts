import { fireEvent, render, screen } from '@testing-library/angular';
import { vi } from 'vitest';

import { AparenciaResposta } from '@core/models/aparencia.model';
import {
  registrarInputs,
  registrarOutputs,
  setInput,
} from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { FichaQuemEComponent } from './ficha-quem-e.component';

registrarInputs(FichaQuemEComponent, ['aparencia', 'podeEditar']);
registrarOutputs(FichaQuemEComponent, ['editar']);

const vazia: AparenciaResposta = {
  altura: null, peso: null, idade: null, olhos: null, cabelo: null, pele: null, origem: null,
  foraDaRacaLiberado: false, foraDaRaca: [],
};

async function montar(aparencia: Partial<AparenciaResposta> = {}, podeEditar = false) {
  const r = await render(FichaQuemEComponent, { detectChangesOnRender: false });
  const comp = r.fixture.componentInstance;
  setInput(comp, 'aparencia', { ...vazia, ...aparencia });
  setInput(comp, 'podeEditar', podeEditar);
  r.fixture.detectChanges();
  const texto = () => r.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  return { ...r, comp, texto };
}

describe('FichaQuemEComponent', () => {
  it('mostra rótulo e valor, omitindo o vazio', async () => {
    const t = await montar({ altura: 172, olhos: 'verdes', origem: 'Montanhas' });

    expect(t.texto()).toMatch(/Altura\s*1,72 m/);
    expect(t.texto()).toMatch(/Olhos\s*verdes/);
    expect(t.texto()).toMatch(/Origem\s*Montanhas/);
    expect(t.texto()).not.toContain('Peso');
    expect(t.texto()).not.toContain('Sem descrição ainda.');
  });

  it('sem nada: diz que não há descrição', async () => {
    expect((await montar()).texto()).toContain('Sem descrição ainda.');
  });

  it('valor fora da raça aparece com o aviso, e com a liberação quando há', async () => {
    const foraDaRaca = [{ campo: 'altura' as const, mensagem: 'Altura 1,90 m fora da faixa' }];
    const sem = await montar({ altura: 190, foraDaRaca });
    expect(sem.texto()).toContain('Altura 1,90 m fora da faixa');
    expect(sem.texto()).not.toContain('liberado pelo Mestre');

    setInput(sem.comp, 'aparencia', { ...vazia, altura: 190, foraDaRaca, foraDaRacaLiberado: true });
    sem.fixture.detectChanges();
    expect(sem.texto()).toContain('liberado pelo Mestre');
  });

  it('"Editar aparência" só para quem pode', async () => {
    expect((await montar()).texto()).not.toContain('Editar aparência');
  });

  it('"Editar aparência" avisa quem está em volta', async () => {
    const t = await montar({}, true);
    const editar = vi.fn();
    t.comp.editar.subscribe(editar);

    fireEvent.click(screen.getByRole('button', { name: 'Editar aparência' }));

    expect(editar).toHaveBeenCalled();
  });
});
