/**
 * Tela de Classes com o template real (sem a tabela e os filhos, que têm spec próprio).
 */
import { render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from 'primeng/api';

import { ClassesConfigComponent } from './classes-config.component';
import { ClasseEquipInicialComponent } from './classe-equipamento-inicial/classe-equip-inicial.component';
import { PontosNivelComponent } from './pontos-nivel/pontos-nivel.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { ClasseConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

const classe = {
  id: 1, jogoId: 10, nome: 'Guerreiro', descricao: '', ordemExibicao: 1,
  bonusConfig: [{ id: 10, bonusId: 2, bonusNome: 'B.B.A', valorPorNivel: 1.5 }],
  aptidaoBonus: [{ id: 20, aptidaoId: 5, aptidaoNome: 'Furtividade', bonus: 2 }],
  pontosConfig: [], vantagensPreDefinidas: [], dataCriacao: '', dataUltimaAtualizacao: '',
};

// O p-tabs observa o próprio tamanho, e o jsdom não tem ResizeObserver
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

async function montar(apoio: { bonus?: unknown[] } = {}) {
  const service = {
    loadItems: vi.fn().mockReturnValue(of([classe])),
    currentGameId: () => 10,
    hasCurrentGame: () => true,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
  };
  const api = {
    listBonus: vi.fn().mockReturnValue(of(apoio.bonus ?? [])),
    listAptidoes: vi.fn().mockReturnValue(of([])),
    listVantagens: vi.fn().mockReturnValue(of([])),
    listClassePontosConfig: vi.fn().mockReturnValue(of([])),
    listClasseVantagensPreDefinidas: vi.fn().mockReturnValue(of([])),
    removeClasseBonus: vi.fn().mockReturnValue(of(void 0)),
    removeClasseAptidaoBonus: vi.fn().mockReturnValue(of(void 0)),
    addClassePontosConfig: vi.fn().mockReturnValue(of({})),
    updateClassePontosConfig: vi.fn().mockReturnValue(of({})),
    getClasse: vi.fn().mockReturnValue(of(classe)),
    addClasseAptidaoBonus: vi.fn().mockReturnValue(of({})),
  };

  const result = await render(ClassesConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(ClassesConfigComponent, {
        remove: { imports: [BaseConfigTableComponent, ClasseEquipInicialComponent, PontosNivelComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: ClasseConfigService, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } },
    ],
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = result.fixture.componentInstance as any;
  const confirmacao = result.fixture.componentRef.injector.get(ConfirmationService);
  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
  };
  const abrir = async (aba: string, item: unknown = classe) => {
    comp.openDrawer(item);
    comp.onTabChange(aba);
    await atualizar();
  };
  return { ...result, comp, api, confirmacao, abrir, atualizar };
}

const texto = () => document.body.textContent ?? '';

describe('Tela de Classes', () => {
  it('não tem cabeçalho de página repetido nem o campo Ativo, que o back ignora', async () => {
    const { abrir, container, comp } = await montar();
    await abrir('dados');

    expect(container.querySelector('app-page-header')).toBeNull();
    expect(screen.queryByLabelText('Ativo')).toBeNull();
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('deixa Salvar no rodapé do diálogo', async () => {
    const { abrir } = await montar();
    await abrir('dados');

    expect(document.querySelector('.p-dialog-footer')?.textContent).toContain('Salvar');
  });

  it('diz o que falta cadastrar e leva até lá', async () => {
    const { abrir } = await montar();
    await abrir('bonus', { ...classe, bonusConfig: [] });

    expect(texto()).toContain('Este jogo ainda não tem bônus');
    expect(screen.getByRole('link', { name: 'Cadastrar bônus' }).getAttribute('href')).toBe(
      '/mestre/config/bonus',
    );
  });

  it('diz quando tudo já foi adicionado', async () => {
    const { abrir } = await montar({ bonus: [{ id: 2, nome: 'B.B.A' }] });
    await abrir('bonus');

    expect(texto()).toContain('Todos os bônus do jogo já estão nesta classe');
  });

  it.each([
    ['removeClasseBonus', 10],
    ['removeClasseAptidaoBonus', 20],
  ])('%s pergunta antes de remover', async (metodo, id) => {
    const { abrir, comp, api, confirmacao } = await montar();
    await abrir('bonus');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    comp[metodo](id);

    expect(api[metodo as 'removeClasseBonus']).not.toHaveBeenCalled();
    pergunta.mock.calls[0][0].accept!();
    expect(api[metodo as 'removeClasseBonus']).toHaveBeenCalledWith(1, id);
  });

  it('falha ao carregar vantagens da classe oferece tentar de novo', async () => {
    const { abrir, api } = await montar();
    api.listClasseVantagensPreDefinidas.mockReturnValue(throwError(() => ({ status: 500 })));
    await abrir('vantagens-predefinidas');

    expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeTruthy();
    expect(texto()).not.toContain('Nenhuma vantagem pré-definida');
  });

  it('edita os pontos de um nível, como na raça', async () => {
    const { comp, api, abrir } = await montar();
    await abrir('pontos-nivel');
    const dto = { nivel: 1, pontosAtributo: 2, pontosVantagem: 1 };

    comp.salvarPontos({ id: 7, dto });

    expect(api.updateClassePontosConfig).toHaveBeenCalledWith(1, 7, dto);
  });

  it('vantagens carregando não parecem lista vazia', async () => {
    const { abrir, api } = await montar();
    api.listClasseVantagensPreDefinidas.mockReturnValue(new Subject());
    await abrir('vantagens-predefinidas');

    expect(texto()).not.toContain('Nenhuma vantagem pré-definida');
  });

  it('bônus de aptidão apagado não pode ser adicionado', async () => {
    const { abrir, comp, api, atualizar } = await montar();
    await abrir('aptidoes');
    comp.selectedAptidaoId.set(6);
    comp.bonusAptidaoInput.set(null);
    await atualizar();

    const painel = document.getElementById('aptidao-bonus')!.closest('.grid')!;
    expect(painel.querySelector<HTMLButtonElement>('p-button button')!.disabled).toBe(true);
    comp.addClasseAptidaoBonus();
    expect(api.addClasseAptidaoBonus).not.toHaveBeenCalled();
  });
});
