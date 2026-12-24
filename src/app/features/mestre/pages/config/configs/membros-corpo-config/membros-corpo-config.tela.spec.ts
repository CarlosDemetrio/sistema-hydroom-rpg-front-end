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
});
