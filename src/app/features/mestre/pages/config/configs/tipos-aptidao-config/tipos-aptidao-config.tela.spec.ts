import { of } from 'rxjs';
import { vi } from 'vitest';

import { TiposAptidaoConfigComponent } from './tipos-aptidao-config.component';
import { TipoAptidaoConfigService } from '@core/services/business/config';
import { montarTela } from '@shared/components/config-dialogo/tela.spec-helper';

const fisica = { id: 2, jogoId: 10, nome: 'Física', descricao: '', ordemExibicao: 1 };

const montar = () =>
  montarTela(TiposAptidaoConfigComponent, TipoAptidaoConfigService, {
    itens: [fisica],
    api: { listAptidoes: vi.fn(() => of([{ id: 1, tipoAptidaoId: 2 }])) },
  });

describe('Tela de Tipos de aptidão', () => {
  it('a linha diz quantas aptidões o tipo agrupa', async () => {
    const { comp } = await montar();

    expect(comp.filteredItems()[0].resumo).toBe('1 aptidão');
  });

  it('a confirmação não promete deixar aptidões sem tipo (QA-74)', async () => {
    const { comp, confirmacao } = await montar();
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    comp.confirmDelete(2);

    const mensagem = pergunta.mock.calls[0][0].message!;
    expect(mensagem).not.toContain('sem tipo');
    expect(mensagem).toContain('1 aptidão');
  });
});
