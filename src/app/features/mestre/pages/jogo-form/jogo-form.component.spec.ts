import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogoFormComponent } from './jogo-form.component';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { ToastService } from '@services/toast.service';

const jogo = {
  id: 5, nome: 'Klayrah', descricao: 'Campanha', dataInicio: '2026-01-10', dataFim: '2026-12-01',
  ativo: true, totalParticipantes: 0, meuRole: 'MESTRE' as const,
};

function criar(id: string | null = null) {
  const facade = {
    loading: () => false,
    getJogo: vi.fn().mockReturnValue(of(jogo)),
    createJogo: vi.fn().mockReturnValue(of(jogo)),
    updateJogo: vi.fn().mockReturnValue(of(jogo)),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const router = { navigate: vi.fn() };
  TestBed.configureTestingModule({
    imports: [JogoFormComponent],
    providers: [
      { provide: JogoManagementFacadeService, useValue: facade },
      { provide: ToastService, useValue: toast },
      { provide: Router, useValue: router },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => id } } } },
    ],
  });
  TestBed.overrideTemplate(JogoFormComponent, '');
  const fixture = TestBed.createComponent(JogoFormComponent);
  fixture.detectChanges();
  return { component: fixture.componentInstance, facade, toast, router };
}

describe('JogoFormComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('depois de criar abre o jogo (FX-05)', () => {
    const { component, router } = criar();
    component.jogoForm.patchValue({ nome: 'Nova mesa' });

    component.onSubmit();

    expect(router.navigate).toHaveBeenCalledWith(['/mestre/jogos', 5]);
  });

  it('editar reenvia as datas que o jogo já tinha (FM-79)', () => {
    const { component, facade } = criar('5');

    component.onSubmit();

    expect(facade.updateJogo).toHaveBeenCalledWith(5, expect.objectContaining({
      dataInicio: '2026-01-10', dataFim: '2026-12-01',
    }));
  });

  it('erro ao salvar não gera segundo aviso e libera o botão', () => {
    const { component, facade, toast } = criar();
    facade.createJogo.mockReturnValue(throwError(() => new Error('400')));
    component.jogoForm.patchValue({ nome: 'Nova mesa' });

    component.onSubmit();

    expect(toast.error).not.toHaveBeenCalled();
    expect(component.isSaving()).toBe(false);
  });

  it('erro ao carregar não mostra um formulário vazio que apagaria o jogo', () => {
    const { component, facade } = criar('5');
    facade.getJogo.mockReturnValue(throwError(() => new Error('500')));

    component.loadJogo(5);

    expect(component.erroCarga()).toBe(true);
  });

  it('jogo em que sou só jogador não abre para edição', () => {
    const { component, facade } = criar('5');
    facade.getJogo.mockReturnValue(of({ ...jogo, meuRole: 'JOGADOR' }));

    component.loadJogo(5);

    expect(component.souSoJogador()).toBe(true);
  });

  it('nome só com espaços não passa', () => {
    const { component, facade } = criar();
    component.jogoForm.patchValue({ nome: '     ' });

    component.onSubmit();

    expect(facade.createJogo).not.toHaveBeenCalled();
  });
});
