import { fireEvent, render, screen } from '@testing-library/angular';
import { vi } from 'vitest';

import { FichaTravadaComponent } from './ficha-travada.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { setInput, registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
registrarOutputs(EmptyStateComponent, ['action']);
registrarInputs(EmblemaComponent, ['chave', 'nome', 'foto', 'tamanho']);

describe('FichaTravadaComponent', () => {
  it('mostra nome, imagem e o aviso; voltar sai pelos dois botões', async () => {
    const { fixture, container } = await render(FichaTravadaComponent, { detectChangesOnRender: false });
    const voltar = vi.fn();
    fixture.componentInstance.voltar.subscribe(voltar);
    setInput(fixture.componentInstance, 'ficha', { id: 3, nome: 'Vilão', avatarImagemId: 9 });
    fixture.detectChanges();

    expect(screen.getByRole('heading', { level: 1 }).textContent!.trim()).toBe('Vilão');
    expect(container.querySelector('image')!.getAttribute('href')).toBe(
      '/api/v1/fichas/3/imagens/9/arquivo?tamanho=miniatura',
    );
    expect(screen.getByText('O Mestre ainda não liberou esta ficha')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar para as fichas' }));
    expect(voltar).toHaveBeenCalledTimes(2);
  });
});

describe('FichaTravadaComponent com título', () => {
  it('o NPC travado mostra o título exibido', async () => {
    const { fixture } = await render(FichaTravadaComponent, { detectChangesOnRender: false });
    setInput(fixture.componentInstance, 'ficha', { id: 3, nome: 'Vilão', titulo: 'o Cruel' });
    fixture.detectChanges();
    expect(screen.getByRole('heading', { level: 1 }).textContent!.replace(/\s+/g, ' ').trim()).toBe('Vilão, o Cruel');
  });
});
