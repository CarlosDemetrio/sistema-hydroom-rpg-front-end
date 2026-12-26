import { of } from 'rxjs';
import { vi } from 'vitest';

import { MembrosCorpoConfigComponent } from './membros-corpo-config.component';
import { MembroCorpoConfigService } from '@core/services/business/config';
import { montarTela } from '@shared/components/config-dialogo/tela.spec-helper';

const braco = { id: 1, jogoId: 10, nome: 'Braço', porcentagemVida: 0.25, ordemExibicao: 1 };

const montar = () =>
  montarTela(MembrosCorpoConfigComponent, MembroCorpoConfigService, {
    itens: [braco],
    api: { reordenarMembrosCorpo: vi.fn(() => of(void 0)) },
  });

describe('Tela de Membros do corpo', () => {
  it('não tem o campo Ativo', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('editar depois de reordenar usa a ordem que está na tela', async () => {
    const { comp } = await montar();

    comp.openDrawerByFormatted({ ...braco, ordemExibicao: 3 });

    expect(comp.form.get('ordemExibicao').value).toBe(3);
    expect(comp.form.get('porcentagemVida').value).toBe(25);
  });

  it('envia a porcentagem de 0 a 1', async () => {
    const { abrir, comp, service } = await montar();
    await abrir(braco);

    comp.save();

    expect(service.updateItem).toHaveBeenCalledWith(1, expect.objectContaining({ porcentagemVida: 0.25 }));
  });

  it('(FE-192) criando começa em "Descobrir pelo nome" e envia nulo', async () => {
    const { abrir, comp, service } = await montar();
    await abrir();

    expect(document.body.textContent).toContain('Descobrir pelo nome');
    comp.form.patchValue({ nome: 'Cabeça' });
    comp.save();

    expect(service.createItem).toHaveBeenCalledWith(expect.objectContaining({ posicao: null }));
  });

  it('(FE-192) editando vem o que vale e a lista mostra onde fica', async () => {
    const { abrir, comp, service } = await montar();
    await abrir({ ...braco, posicao: 'BRACO_ESQUERDO' } as never);
    expect(comp.form.get('posicao').value).toBe('BRACO_ESQUERDO');
    expect(comp.columns.map((c: { header: string }) => c.header)).toContain('Onde fica');

    comp.save();

    expect(service.updateItem).toHaveBeenCalledWith(1, expect.objectContaining({ posicao: 'BRACO_ESQUERDO' }));
  });
});
