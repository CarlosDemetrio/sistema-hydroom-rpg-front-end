/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { Input } from '@angular/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { Select } from 'primeng/select';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ClasseEquipInicialComponent } from './classe-equip-inicial.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

// Em JIT o input() não recebe binding do teste sem este registro
for (const nome of ['dono', 'donoId', 'jogoId']) {
  Input({ isSignal: true, alias: nome } as Input)(ClasseEquipInicialComponent.prototype, nome);
}

async function abrir(listItens = vi.fn().mockReturnValue(of({ content: [], totalPages: 1 })), dono = 'classe', iniciais: object[] = []) {
  return render(ClasseEquipInicialComponent, {
    componentInputs: { dono, donoId: 1, jogoId: 10 },
    providers: [
      provideRouter([]),
      {
        provide: ConfigApiService,
        useValue: { listEquipamentosIniciais: vi.fn().mockReturnValue(of(iniciais)), listItens },
      },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
}

describe('Equipamentos iniciais — tela', () => {
  it('jogo sem itens leva ao cadastro já na seção', async () => {
    await abrir();

    expect(screen.getByRole('link', { name: 'Cadastrar itens' }).getAttribute('href')).toBe(
      '/mestre/config/itens',
    );
  });

  it('falha ao carregar o catálogo não afirma que o jogo não tem itens', async () => {
    await abrir(vi.fn().mockReturnValue(throwError(() => new Error('x'))));

    expect(screen.queryByRole('link', { name: 'Cadastrar itens' })).toBeNull();
  });

  it.each([
    ['classe', 'Todo personagem desta classe', 'itens para entregar à classe'],
    ['raca', 'Todo personagem desta raça', 'itens para entregar à raça'],
  ])('os textos falam da %s', async (dono, fixos, semItens) => {
    await abrir(undefined, dono);
    expect(document.body.textContent).toContain(fixos);

    fireEvent.click(screen.getByRole('button', { name: 'Item obrigatório' }));
    await waitFor(() => expect(document.body.textContent).toContain(semItens));
  });

  it('a lista de itens não passa da largura da tela', async () => {
    const { fixture } = await abrir();

    fireEvent.click(screen.getByRole('button', { name: 'Item obrigatório' }));
    await waitFor(() => expect(fixture.debugElement.query(By.directive(Select))).not.toBeNull());

    const select = fixture.debugElement.query(By.directive(Select)).componentInstance as Select;
    expect(select.panelStyle).toEqual({ maxWidth: 'calc(100vw - 1rem)' });
  });

  it('item que exige nível avisa que quem começa no nível 1 não usa (FE-111)', async () => {
    const equip = { id: 1, itemConfigId: 9, itemConfigNome: 'Anel da Força +1', itemRaridade: 'Comum',
      itemRaridadeCor: '#999', itemCategoria: 'ACESSORIO', obrigatorio: true, quantidade: 1, dataCriacao: '' };
    const listItens = vi.fn().mockReturnValue(of({ content: [{ id: 9, nome: 'Anel da Força +1', nivelMinimo: 5 }], totalPages: 1 }));
    await abrir(listItens, 'raca', [equip]);

    await waitFor(() => expect(document.body.textContent).toContain('Exige nível 5: quem começa no nível 1 não consegue usar'));
  });

  it('fechar o "Adicionar" com algo preenchido pergunta antes de apagar (T3)', async () => {
    const { fixture } = await abrir();
    const tela = fixture.componentInstance as any;
    const confirmar = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');

    tela.openAddDialog(true);
    tela.closeAddDialog();
    expect(confirmar).not.toHaveBeenCalled();
    expect(tela.addDialogVisible()).toBe(false);

    tela.openAddDialog(true);
    tela.novaQuantidade.set(3);
    tela.onAddDialogChange(false);
    expect(tela.addDialogVisible()).toBe(true);
    expect(confirmar.mock.calls[0][0].header).toBe('Descartar as alterações?');
    confirmar.mock.calls[0][0].accept!();
    expect(tela.addDialogVisible()).toBe(false);
  });
});
