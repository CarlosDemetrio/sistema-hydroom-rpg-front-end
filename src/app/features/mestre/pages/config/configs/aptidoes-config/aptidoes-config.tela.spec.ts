import { of } from 'rxjs';
import { vi } from 'vitest';

import { AptidoesConfigComponent } from './aptidoes-config.component';
import { AptidaoConfigService } from '@core/services/business/config';
import { montarTela, texto, principal } from '@shared/components/config-dialogo/tela.spec-helper';

const furtividade = {
  id: 1, jogoId: 10, nome: 'Furtividade', tipoAptidaoId: 2, tipoAptidaoNome: 'Física',
  descricao: '', ordemExibicao: 1,
};

const montar = (tipos: unknown[] = [{ id: 2, nome: 'Física' }]) =>
  montarTela(AptidoesConfigComponent, AptidaoConfigService, {
    itens: [furtividade],
    api: {
      listTiposAptidao: vi.fn(() => of(tipos)),
      listAtributos: () => of([]), listVantagens: () => of([]), listRacas: () => of([]), listClasses: () => of([]), listNiveis: () => of([]),
    },
  });

describe('Tela de Aptidões', () => {
  it('a coluna Tipo lê o nome que a API manda (FM-75)', async () => {
    const { comp } = await montar();

    expect(comp.columns.map((c: { field: string }) => c.field)).toContain('tipoAptidaoNome');
  });

  it('não tem sigla (FM-74) nem Ativo (FM-73)', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    expect(comp.form.contains('sigla')).toBe(false);
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('carrega os tipos como dados de apoio', async () => {
    const { comp } = await montar();

    expect(comp.tiposAptidao()).toHaveLength(1);
  });

  it('sem tipos, explica no diálogo, leva até lá e não deixa salvar', async () => {
    const { abrir, service, comp } = await montar([]);
    await abrir();

    const links = [...document.querySelectorAll('a')].filter(
      (a) => a.textContent?.trim() === 'Cadastrar tipos de aptidão',
    );
    expect(links[0]?.getAttribute('href')).toBe('/mestre/config/tipos-aptidao');
    expect(texto()).toContain('Cadastre um tipo de aptidão para salvar.');
    expect(principal()!.disabled).toBe(false);
    principal()!.click();
    comp.form.patchValue({ nome: 'Escalar', tipoAptidaoId: 2 });
    comp.save();
    expect(service.createItem).not.toHaveBeenCalled();
  });
});
