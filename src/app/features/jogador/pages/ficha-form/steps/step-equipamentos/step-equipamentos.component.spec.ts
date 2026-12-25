import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { vi } from 'vitest';

import { KitInicial } from '@core/models/kit-inicial.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { itemDoKit, kitDeGuerreiro } from '../../kit-inicial.testing';
import { StepEquipamentosComponent } from './step-equipamentos.component';
import { FichaPreview } from '@core/models/ficha.model';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(ParcelasComponent, ['parcelas', 'total']);

const calculo = (defesa: number): FichaPreview =>
  ({
    fichaId: 1, nivel: 1, xp: 0, atributos: [],
    bonus: [{
      fichaBonusId: 1, bonusConfigId: 1, nome: 'Defesa', sigla: 'DEF', base: 0, vantagens: 0, classe: 0,
      itens: defesa, gloria: 0, outros: 0, total: defesa,
    }],
  }) as unknown as FichaPreview;

async function montar(kit: KitInicial, inputs: Record<string, unknown> = {}, celular = false) {
  const r = await render(StepEquipamentosComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: TelaCelular, useValue: { celular: () => celular, deitado: () => false } }],
  });
  const comp = r.fixture.componentInstance;
  const emitido = { escolher: vi.fn(), equipar: vi.fn(), pular: vi.fn() };
  comp.escolher.subscribe(emitido.escolher);
  comp.equipar.subscribe(emitido.equipar);
  comp.pular.subscribe(emitido.pular);
  for (const [nome, valor] of Object.entries({ kit, ...inputs })) setInput(comp, nome, valor);
  r.fixture.detectChanges();
  await r.fixture.whenStable();
  return { ...r, emitido };
}

describe('StepEquipamentosComponent', () => {
  it('mostra o que vem, a escolha, os efeitos e o peso em pt-BR', async () => {
    await montar(kitDeGuerreiro());

    expect(screen.getByText('Vem com a classe Guerreiro')).toBeTruthy();
    expect(screen.getByText('Escolha 1 · Arma do Guerreiro')).toBeTruthy();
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

  it('item que pede nível diz quando dá para equipar, sem cara de erro (FE-145)', async () => {
    const fixos = [itemDoKit(1, 'Anel', { podeEquipar: false, motivos: ['Precisa do nível 5'] })];
    await montar(kitDeGuerreiro({ fixos }));

    const aviso = screen.getByText('Fica na mochila. Dá para equipar no nível 5.');
    expect(aviso.getAttribute('style') ?? '').not.toContain('perda');
    expect(screen.queryByText('Precisa do nível 5')).toBeNull();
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

  it.each([false, true])('o bônus muda na hora ao equipar (celular: %s)', async (celular) => {
    const r = await montar(kitDeGuerreiro(), { calculo: calculo(0) }, celular);

    setInput(r.fixture.componentInstance, 'calculo', calculo(2));
    r.fixture.detectChanges();
    await r.fixture.whenStable();

    expect(r.fixture.nativeElement.textContent.replace(/\s+/g, ' ')).toContain('0 → 2');
  });

  it('sem bônus no jogo não há painel', async () => {
    const r = await montar(kitDeGuerreiro(), { calculo: { ...calculo(0), bonus: [] } });

    expect(r.fixture.nativeElement.textContent).not.toContain('Seus bônus');
  });

  it('texto longo é cortado e "Ler tudo" abre e fecha', async () => {
    const descricao = 'Uma lâmina antiga, passada de mão em mão por gerações de guardas do passo norte, ainda afiada.';
    const r = await montar(kitDeGuerreiro({ fixos: [itemDoKit(1, 'Lâmina', { descricao })] }));
    const texto = () => screen.getByText(descricao);
    expect(texto().classList).toContain('cortado');

    fireEvent.click(screen.getByRole('button', { name: 'Ler tudo sobre Lâmina' }));
    r.fixture.detectChanges();
    expect(texto().classList).not.toContain('cortado');

    fireEvent.click(screen.getByRole('button', { name: 'Ler menos sobre Lâmina' }));
    r.fixture.detectChanges();
    expect(texto().classList).toContain('cortado');
  });
});
