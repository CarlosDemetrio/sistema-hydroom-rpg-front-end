import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { vi } from 'vitest';

import { KitInicial } from '@core/models/kit-inicial.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { itemDoKit, kitDeGuerreiro } from '../../kit-inicial.testing';
import { StepEquipamentosComponent } from './step-equipamentos.component';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);

async function montar(kit: KitInicial) {
  const r = await render(StepEquipamentosComponent, { detectChangesOnRender: false });
  const comp = r.fixture.componentInstance;
  const emitido = { escolher: vi.fn(), equipar: vi.fn(), pular: vi.fn() };
  comp.escolher.subscribe(emitido.escolher);
  comp.equipar.subscribe(emitido.equipar);
  comp.pular.subscribe(emitido.pular);
  setInput(comp, 'kit', kit);
  r.fixture.detectChanges();
  await r.fixture.whenStable();
  return { ...r, emitido };
}

describe('StepEquipamentosComponent', () => {
  it('mostra o que vem, a escolha, os efeitos e o peso em pt-BR', async () => {
    await montar(kitDeGuerreiro());

    expect(screen.getByText('Vem com a classe Guerreiro')).toBeTruthy();
    expect(screen.getByText('Escolha 1')).toBeTruthy();
    expect(screen.getByText('+2 Defesa')).toBeTruthy();
    expect(screen.getAllByText(/1,36 kg/).length).toBe(3);
  });

  it('tocar na linha da opção escolhe', async () => {
    const { emitido } = await montar(kitDeGuerreiro());

    fireEvent.click(screen.getByText('Machado'));

    expect(emitido.escolher).toHaveBeenCalledWith({ origem: 'CLASSE', grupo: 1, equipamentoId: 3 });
  });

  it('requisito não atendido desliga a chave e escreve o motivo', async () => {
    const fixos = [itemDoKit(1, 'Armadura Pesada', { podeEquipar: false, motivos: ['Força 3'] })];
    await montar(kitDeGuerreiro({ fixos }));

    expect((screen.getByRole('switch') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Força 3')).toBeTruthy();
  });

  it('consumível não tem chave', async () => {
    const fixos = [itemDoKit(1, 'Poção', { equipavel: false, categoria: 'CONSUMIVEL' })];
    await montar(kitDeGuerreiro({ fixos }));

    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Fica na mochila')).toBeTruthy();
  });

  it('pular só existe para quem pode, e pergunta antes', async () => {
    expect((await montar(kitDeGuerreiro())).emitido.pular).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Pular equipamentos' })).toBeNull();
  });

  it('confirmado, pular emite; pulado oferece voltar a escolher', async () => {
    const r = await montar(kitDeGuerreiro({ podePular: true }));
    const confirmacao = r.fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmacao, 'confirm').mockImplementation((c: Confirmation) => {
      c.accept?.();
      return confirmacao;
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pular equipamentos' }));
    expect(r.emitido.pular).toHaveBeenCalledWith(true);

    setInput(r.fixture.componentInstance, 'kit', kitDeGuerreiro({ pulado: true, podePular: true }));
    r.fixture.detectChanges();
    expect(screen.getByText('Este NPC começa sem equipamento.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar a escolher' }));
    expect(r.emitido.pular).toHaveBeenLastCalledWith(false);
  });
});
