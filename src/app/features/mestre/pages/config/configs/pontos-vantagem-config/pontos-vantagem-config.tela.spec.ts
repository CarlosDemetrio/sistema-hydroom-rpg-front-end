import { PontosVantagemConfigComponent } from './pontos-vantagem-config.component';
import { PontosVantagemConfigService } from '@core/services/business/config';
import { montarTela, texto } from '@shared/components/config-dialogo/tela.spec-helper';

const ponto = { id: 1, jogoId: 10, nivel: 1, pontosGanhos: 2 };

const montar = () =>
  montarTela(PontosVantagemConfigComponent, PontosVantagemConfigService, { itens: [ponto] });

describe('Tela de Pontos de vantagem', () => {
  it('aceita o nível 36: não há máximo (CT-47)', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    comp.form.get('nivel').setValue(36);

    expect(comp.form.get('nivel').valid).toBe(true);
    expect(texto()).not.toContain('35');
  });

  it('os botões ficam no rodapé do diálogo', async () => {
    const { abrir } = await montar();
    await abrir();

    expect(document.querySelector('.p-dialog-footer')?.textContent).toContain('Salvar');
  });
});
