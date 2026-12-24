import { of } from 'rxjs';
import { vi } from 'vitest';

import { BonusConfigComponent } from './bonus-config.component';
import { BonusConfigService } from '@core/services/business/config';
import { montarTela, texto, principal } from '@shared/components/config-dialogo/tela.spec-helper';

const bba = {
  id: 6, jogoId: 10, nome: 'Ataque', sigla: 'BBA', formulaBase: 'FOR / 3',
  descricao: '', ordemExibicao: 1,
};
const atributos = [{ id: 1, nome: 'Força', abreviacao: 'FOR' }];

const montar = (lista: unknown[] = atributos) =>
  montarTela(BonusConfigComponent, BonusConfigService, {
    itens: [bba],
    api: {
      listAtributos: vi.fn(() => of(lista)),
      createBonus: vi.fn(() => of(bba)),
      updateBonus: vi.fn(() => of(bba)),
      reordenarBonus: vi.fn(() => of(void 0)),
    },
  });

describe('Tela de Bônus', () => {
  it('usa o editor de fórmulas com as siglas do jogo, sem total nem base (QA-29)', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    expect(document.querySelector('app-formula-editor')).toBeTruthy();
    expect(comp.variaveis()).toEqual([{ sigla: 'FOR', label: 'Força' }]);
  });

  it('fórmula com sigla que não existe diz por que não salva', async () => {
    const { abrir, escreverFormula } = await montar();
    await abrir(bba);

    await escreverFormula('DES / 2');

    expect(principal()!.disabled).toBe(false);
    expect(texto()).toContain('Corrija a fórmula para salvar.');
  });

  it('a sigla digitada em minúsculas é convertida (FM-56)', async () => {
    const { abrir, comp } = await montar();
    await abrir();
    const campo = document.getElementById('sigla') as HTMLInputElement;

    campo.value = 'blq';
    campo.dispatchEvent(new Event('input'));

    expect(comp.form.get('sigla').value).toBe('BLQ');
  });

  it('sem atributos, avisa o que falta e leva até lá', async () => {
    await montar([]);

    const link = [...document.querySelectorAll('a')].find(
      (a) => a.textContent?.trim() === 'Cadastrar atributos',
    );
    expect(link?.getAttribute('href')).toBe('/mestre/config/atributos');
  });

  it('a linha diz quando falta fórmula ou quando a sigla sumiu', async () => {
    const { comp } = await montar();

    expect(comp.problemaDaFormula({ formulaBase: '' })).toBe('Sem fórmula');
    expect(comp.problemaDaFormula({ formulaBase: 'DES / 2' })).toBe('Revisar fórmula');
    expect(comp.problemaDaFormula(bba)).toBeNull();
  });
});
